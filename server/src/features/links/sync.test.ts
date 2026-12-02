import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LINK_SYNC_INTERVAL_MS } from "@almanac/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { databasePath, openDb, type Db } from "../../db/open.js";
import {
  CHOIR,
  DENTIST,
  OTHER_PRIVATE_ADDRESS,
  PRIVATE_ADDRESS,
  PUBLIC_ADDRESS,
  googleFeed,
} from "../../testing/link-fixtures.js";
import { createCalendarStore } from "../calendars/index.js";
import { createEventStore, type EventStore } from "../events/index.js";
import { createSettingsStore } from "../settings/index.js";
import { LinkError } from "./errors.js";
import type { CalendarFetcher } from "./fetch.js";
import { linkCalendar, syncLink, type LinkContext } from "./service.js";
import { createLinkStore, type LinkRecord } from "./store.js";
import { startTestApp } from "../../testing/testApp.js";
import { createLinkSync } from "./tick.js";

const NOW = Date.parse("2026-12-02T10:00:00Z");
const LATER = NOW + LINK_SYNC_INTERVAL_MS + 60_000;

let dir: string;
const opened: Db[] = [];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "almanac-links-"));
});

afterEach(() => {
  for (const db of opened.splice(0)) db.close();
  rmSync(dir, { recursive: true, force: true });
});

function open(): Db {
  const db = openDb(databasePath(dir));
  opened.push(db);
  return db;
}

function contextOf(db: Db, fetchCalendar: CalendarFetcher, now = NOW, events: EventStore = createEventStore(db)) {
  const ctx: LinkContext = {
    db,
    calendars: createCalendarStore(db),
    events,
    settings: createSettingsStore(db),
    links: createLinkStore(db),
    fetchCalendar,
    log: { info: () => undefined, warn: () => undefined },
    now: () => now,
  };
  return ctx;
}

function withUser(db: Db): Db {
  db.prepare(
    `INSERT INTO auth_users (id, username, username_folded, password_hash, role, created_at, updated_at)
     VALUES ('u1', 'ana', 'ana', NULL, 'user', 0, 0)`,
  ).run();
  return db;
}

interface Row {
  id: number;
  sourceUid: string;
  recurrenceId: string | null;
  title: string;
  startAt: number;
  updatedAt: string;
}

function rows(db: Db): Row[] {
  return db
    .prepare<[], Row>(
      `SELECT id, source_uid AS sourceUid, source_recurrence_id AS recurrenceId, title, start_at AS startAt,
              updated_at AS updatedAt
       FROM events ORDER BY source_uid, source_recurrence_id`,
    )
    .all();
}

function serving(...files: string[]): CalendarFetcher & ReturnType<typeof vi.fn> {
  let next = 0;
  return vi.fn(async () => files[Math.min(next++, files.length - 1)] ?? "");
}

const FIRST = googleFeed({ name: "Choir and home" }, CHOIR, DENTIST);

async function linked(db: Db, fetchCalendar: CalendarFetcher, url = PRIVATE_ADDRESS): Promise<LinkRecord> {
  const ctx = contextOf(db, fetchCalendar);
  const link = await linkCalendar(ctx, "u1", { url });
  const record = ctx.links.get("u1", link.calendarId);
  if (!record) throw new Error("the link wasn't stored");
  return record;
}

describe("syncLink", () => {
  it("writes nothing for the same file with new DTSTAMPs, and only notes the time", async () => {
    const db = withUser(open());
    const later = googleFeed({ name: "Choir and home", stamp: "20261202T104500Z" }, CHOIR, DENTIST);
    const link = await linked(db, serving(FIRST));
    const before = rows(db);
    expect(before).toHaveLength(14);

    const ctx = contextOf(db, serving(later), LATER);
    expect(await syncLink(ctx, link, LATER)).toBe("unchanged");
    expect(rows(db)).toEqual(before);
    expect(ctx.links.get("u1", link.calendarId)).toMatchObject({ lastSyncedAt: LATER, contentHash: link.contentHash });
  });

  it("keeps an unchanged occurrence's id, changes a moved one in place, and drops a deleted event's rows", async () => {
    const db = withUser(open());
    const link = await linked(db, serving(FIRST));
    const before = rows(db);
    const moved = [
      "RECURRENCE-ID;TZID=Europe/Bucharest:20261118T183000",
      "DTSTART;TZID=Europe/Bucharest:20261119T190000",
      "DTEND;TZID=Europe/Bucharest:20261119T203000",
      "UID:choir-7d1e@google.com",
      "SUMMARY:Choir rehearsal",
    ];
    const ctx = contextOf(db, serving(googleFeed({ name: "Choir and home" }, CHOIR, moved)), LATER);
    expect(await syncLink(ctx, link, LATER)).toBe("written");

    const after = rows(db);
    expect(after.some((row) => row.sourceUid === "dentist-4a2b@google.com")).toBe(false);
    const key = "2026-11-18T16:30:00Z";
    const changed = after.find((row) => row.recurrenceId === key);
    expect(changed?.id).toBe(before.find((row) => row.recurrenceId === key)?.id);
    expect(changed?.startAt).toBe(Date.parse("2026-11-19T17:00:00Z"));
    const untouched = (list: Row[]) =>
      list.filter((row) => row.sourceUid === "choir-7d1e@google.com" && row.recurrenceId !== key);
    expect(untouched(after)).toEqual(untouched(before));
  });

  it("writes in one transaction: a failure part way leaves the rows and the link as they were", async () => {
    const db = withUser(open());
    const link = await linked(db, serving(FIRST));
    const before = rows(db);
    const events = createEventStore(db);
    const breaking: EventStore = {
      ...events,
      remove: () => {
        throw new Error("disk full");
      },
    };
    const ctx = contextOf(db, serving(googleFeed({ name: "Choir and home" }, CHOIR)), LATER, breaking);
    await expect(syncLink(ctx, link, LATER)).rejects.toThrow("disk full");
    expect(rows(db)).toEqual(before);
    expect(ctx.links.get("u1", link.calendarId)).toMatchObject({ contentHash: link.contentHash, lastSyncedAt: NOW });
  });

  it("keeps the rows after a failed fetch and records the error, which a success clears", async () => {
    const db = withUser(open());
    const link = await linked(db, serving(FIRST));
    const before = rows(db);
    const refused: CalendarFetcher = async () => {
      throw new LinkError("not_found");
    };
    const ctx = contextOf(db, refused, LATER);
    expect(await syncLink(ctx, link, LATER)).toBe("not_found");
    expect(rows(db)).toEqual(before);
    expect(ctx.links.get("u1", link.calendarId)).toMatchObject({ lastError: "not_found", lastErrorAt: LATER });

    const again = contextOf(db, serving(FIRST), LATER + 1000);
    expect(await syncLink(again, link, LATER + 1000)).toBe("unchanged");
    expect(again.links.get("u1", link.calendarId)).toMatchObject({ lastError: null, lastErrorAt: null });
  });

  it("says too_many and keeps the rows past 10,000 events in the window", async () => {
    const db = withUser(open());
    const link = await linked(db, serving(FIRST));
    const daily = (n: number) => [
      "DTSTART:20200101T070000Z",
      "DTEND:20200101T080000Z",
      "RRULE:FREQ=DAILY",
      `UID:daily-${n}@google.com`,
      `SUMMARY:Daily ${n}`,
    ];
    const crowded = googleFeed({}, ...Array.from({ length: 10 }, (_, n) => daily(n)));
    const ctx = contextOf(db, serving(crowded), LATER);
    expect(await syncLink(ctx, link, LATER)).toBe("too_many");
    expect(rows(db)).toHaveLength(14);
  });

  it("builds the rows again when the window moves, even for the same file", async () => {
    const db = withUser(open());
    const link = await linked(db, serving(FIRST));
    const tomorrow = NOW + 86_400_000;
    const ctx = contextOf(db, serving(FIRST), tomorrow);
    expect(await syncLink(ctx, link, tomorrow)).toBe("written");
    expect(ctx.links.get("u1", link.calendarId)?.windowFrom).toBe("2025-12-03");
  });

  it("leaves alone a link removed, or given a new address, while it was fetched", async () => {
    const db = withUser(open());
    const link = await linked(db, serving(FIRST));
    const removing: CalendarFetcher = async () => {
      db.prepare("DELETE FROM calendars WHERE id = ?").run(link.calendarId);
      return FIRST;
    };
    expect(await syncLink(contextOf(db, removing, LATER), link, LATER)).toBe("gone");
    expect(rows(db)).toEqual([]);

    const other = await linked(db, serving(FIRST), PUBLIC_ADDRESS);
    const readdressing: CalendarFetcher = async () => {
      db.prepare("UPDATE calendar_links SET url = ? WHERE calendar_id = ?").run(
        OTHER_PRIVATE_ADDRESS,
        other.calendarId,
      );
      return googleFeed({}, CHOIR);
    };
    expect(await syncLink(contextOf(db, readdressing, LATER), other, LATER)).toBe("gone");
    expect(rows(db)).toHaveLength(14);
  });
});

describe("the tick", () => {
  it("claims a due link once across two processes on one database, then not until its next slot", async () => {
    const first = withUser(open());
    await linked(first, serving(FIRST));
    const second = open();
    const fetchedByFirst = serving(FIRST);
    const fetchedBySecond = serving(FIRST);
    const a = createLinkSync(contextOf(first, fetchedByFirst, LATER));
    const b = createLinkSync(contextOf(second, fetchedBySecond, LATER));

    await Promise.all([a.tick(), b.tick()]);
    expect(fetchedByFirst.mock.calls.length + fetchedBySecond.mock.calls.length).toBe(1);

    await Promise.all([a.tick(), b.tick()]);
    expect(fetchedByFirst.mock.calls.length + fetchedBySecond.mock.calls.length).toBe(1);

    const next = createLinkSync(contextOf(second, fetchedBySecond, LATER + LINK_SYNC_INTERVAL_MS));
    await next.tick();
    expect(fetchedByFirst.mock.calls.length + fetchedBySecond.mock.calls.length).toBe(2);
  });

  it("takes at most three links a tick", async () => {
    const db = withUser(open());
    const addresses = [
      PRIVATE_ADDRESS,
      PUBLIC_ADDRESS,
      OTHER_PRIVATE_ADDRESS,
      PUBLIC_ADDRESS.replace("en.romanian", "en.french"),
    ];
    for (const url of addresses) await linked(db, serving(FIRST), url);
    const fetched = serving(FIRST);
    const sync = createLinkSync(contextOf(db, fetched, LATER));
    expect(await sync.tick()).toEqual(["unchanged", "unchanged", "unchanged"]);
    expect(await sync.tick()).toEqual(["unchanged"]);
    expect(await sync.tick()).toEqual([]);
    expect(fetched).toHaveBeenCalledTimes(4);
  });
});

describe("the timer", () => {
  const ticksOf = (intervals: { mock: { calls: unknown[][] } }) =>
    intervals.mock.calls.filter(([, ms]) => ms === 60_000).length;

  it("starts with the app unless LINK_SYNC=off, and stops with it", async () => {
    const intervals = vi.spyOn(globalThis, "setInterval");
    const on = await startTestApp({ REMINDER_TIMER: "off", LINK_SYNC: "on" });
    expect(ticksOf(intervals)).toBe(1);
    await expect(on.close()).resolves.toBeUndefined();
    intervals.mockClear();
    const off = await startTestApp({ REMINDER_TIMER: "off", LINK_SYNC: "off" });
    expect(ticksOf(intervals)).toBe(0);
    await off.close();
    intervals.mockRestore();
  });
});
