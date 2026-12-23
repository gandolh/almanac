import {
  DEFAULT_TIME_ZONE,
  LINKED_ALREADY,
  LINKED_READ_ONLY,
  LINK_ERROR_MESSAGES,
  NOT_A_GOOGLE_ADDRESS,
  SYNCED_JUST_NOW,
  TOO_MANY_LINKS,
  calendarListSchema,
  feedLinkSchema,
  linkListSchema,
  linkSchema,
  occurrenceListSchema,
  searchResponseSchema,
  type Calendar,
  type Link,
} from "@almanac/shared";
import { Temporal } from "temporal-polyfill";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { databasePath, openDb } from "../../db/open.js";
import { featureApp } from "../../testing/featureApp.js";
import { calendarFile } from "../../testing/ics-fixtures.js";
import { OTHER_PRIVATE_ADDRESS, PRIVATE_ADDRESS, PUBLIC_ADDRESS, googleFeed } from "../../testing/link-fixtures.js";
import { startSignedInApp, type SignedInTestApp } from "../../testing/testApp.js";
import { createCalendarFetcher, type FetchLike } from "./fetch.js";
import { linkRoutes } from "./routes.js";
import type { LinkView } from "./store.js";

type Inject = SignedInTestApp["inject"];
type Reply = Awaited<ReturnType<Inject>>;

const today = Temporal.Now.plainDateISO("UTC");
const stamp = (days: number, time: string) => `${today.add({ days }).toString().replaceAll("-", "")}T${time}Z`;

const CHOIR = [
  "DTSTART;TZID=Europe/Bucharest:20261102T183000",
  "DTEND;TZID=Europe/Bucharest:20261102T200000",
  "RRULE:FREQ=WEEKLY;BYDAY=MO,WE",
  "UID:choir-7d1e@google.com",
  "SUMMARY:Choir rehearsal",
];
const DENTIST = [
  `DTSTART:${stamp(3, "080000")}`,
  `DTEND:${stamp(3, "090000")}`,
  "UID:dentist-4a2b@google.com",
  "SUMMARY:Dentist",
];
const HOME = googleFeed({ name: "Choir and home" }, CHOIR, DENTIST);

let t: SignedInTestApp;
let files: Map<string, string>;
let fetch: ReturnType<typeof vi.fn<FetchLike>>;
let logs: string[];
let replies: Reply[];
let inject: Inject;

beforeEach(async () => {
  files = new Map([[PRIVATE_ADDRESS, HOME]]);
  fetch = vi.fn<FetchLike>(async (url) => {
    const file = files.get(url);
    return file === undefined ? new Response("Not Found", { status: 404 }) : new Response(file, { status: 200 });
  });
  logs = [];
  replies = [];
  t = await startSignedInApp(
    { REMINDER_TIMER: "off", LINK_SYNC: "off" },
    {
      fetchCalendar: createCalendarFetcher({ fetch }),
      server: { logger: { level: "trace", stream: { write: (line: string) => logs.push(line) } } },
    },
  );
  inject = async (request) => {
    const reply = await t.inject(request);
    replies.push(reply);
    return reply;
  };
});

afterEach(async () => {
  await t.close();
});

function expectError(res: Reply, status: number, code: string, message?: string): void {
  expect(res.statusCode, res.body).toBe(status);
  const body = res.json<{ error: { code: string; message: string } }>();
  expect(body.error.code).toBe(code);
  if (message !== undefined) expect(body.error.message).toBe(message);
}

async function calendars(send: Inject = inject): Promise<Calendar[]> {
  const res = await send({ method: "GET", url: "/api/calendars" });
  expect(res.statusCode, res.body).toBe(200);
  return calendarListSchema.parse(res.json()).calendars;
}

async function link(url = PRIVATE_ADDRESS, send: Inject = inject): Promise<Link> {
  const res = await send({ method: "POST", url: "/api/links", payload: { url } });
  expect(res.statusCode, res.body).toBe(201);
  return linkSchema.parse(res.json());
}

function withDb<T>(use: (db: ReturnType<typeof openDb>) => T): T {
  const db = openDb(databasePath(t.dataDir));
  try {
    return use(db);
  } finally {
    db.close();
  }
}

const rewind = (calendarId: number) =>
  withDb((db) =>
    db.prepare("UPDATE calendar_links SET next_sync_at = next_sync_at - 120000 WHERE calendar_id = ?").run(calendarId),
  );

const rowsOf = (calendarId: number) =>
  withDb((db) =>
    db
      .prepare<[number], { id: number; title: string; updatedAt: string }>(
        "SELECT id, title, updated_at AS updatedAt FROM events WHERE calendar_id = ? ORDER BY id",
      )
      .all(calendarId),
  );

async function occurrencesAround(send: Inject = inject) {
  const from = today.subtract({ days: 30 }).toString();
  const to = today.add({ days: 30 }).toString();
  const res = await send({ method: "GET", url: `/api/occurrences?from=${from}T00:00:00Z&to=${to}T00:00:00Z` });
  expect(res.statusCode, res.body).toBe(200);
  return occurrenceListSchema.parse(res.json()).occurrences;
}

describe("POST /api/links", () => {
  it("links a calendar: its name, the next free colour, placed last, linked, and its events read back", async () => {
    await calendars();
    const made = await link();
    const rows = rowsOf(made.calendarId);
    expect(made).toMatchObject({
      name: "Choir and home",
      color: "teal",
      kind: "private",
      eventCount: rows.length,
      lastError: null,
      lastErrorAt: null,
    });
    expect(rows.length).toBeGreaterThan(200);
    expect(Date.parse(made.lastSyncedAt ?? "")).toBeGreaterThan(Date.now() - 60_000);
    const syncedOn = Temporal.Instant.from(made.lastSyncedAt ?? "")
      .toZonedDateTimeISO(DEFAULT_TIME_ZONE)
      .toPlainDate();
    expect(made.window.from).toBe(syncedOn.subtract({ months: 12 }).toString());

    const list = await calendars();
    expect(list.map(({ name, linked }) => [name, linked])).toEqual([
      ["Personal", false],
      ["Choir and home", true],
    ]);
    const shown = await occurrencesAround();
    expect(shown.some((each) => each.title === "Dentist" && each.calendarId === made.calendarId)).toBe(true);
    expect(shown.filter((each) => each.title === "Choir rehearsal").length).toBeGreaterThan(10);
    expect(shown.every((each) => each.repeat === null && each.reminderMinutes === null)).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);

    const listed = await inject({ method: "GET", url: "/api/links" });
    expect(linkListSchema.parse(listed.json()).links).toEqual([made]);
  });

  it("takes the colour given, and names a calendar without X-WR-CALNAME Google Calendar", async () => {
    files.set(PUBLIC_ADDRESS, googleFeed({}, DENTIST));
    const res = await inject({ method: "POST", url: "/api/links", payload: { url: PUBLIC_ADDRESS, color: "purple" } });
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json()).toMatchObject({ name: "Google Calendar", color: "purple", kind: "public", eventCount: 1 });
  });

  it("refuses an address off Google's host with 422 before any request, and stores nothing", async () => {
    const res = await inject({
      method: "POST",
      url: "/api/links",
      payload: { url: "https://127.0.0.1:8809/calendar/ical/x/public/basic.ics" },
    });
    expectError(res, 422, "validation", NOT_A_GOOGLE_ADDRESS);
    expect(fetch).not.toHaveBeenCalled();
    expect(await calendars()).toEqual([expect.objectContaining({ name: "Personal" })]);
  });

  it("answers 422 with the error's words when Google doesn't serve it, and stores nothing", async () => {
    expectError(
      await inject({ method: "POST", url: "/api/links", payload: { url: PUBLIC_ADDRESS } }),
      422,
      "validation",
      LINK_ERROR_MESSAGES.not_found,
    );
    files.set(PUBLIC_ADDRESS, "<!doctype html>");
    expectError(
      await inject({ method: "POST", url: "/api/links", payload: { url: PUBLIC_ADDRESS } }),
      422,
      "validation",
      LINK_ERROR_MESSAGES.not_calendar,
    );
    expect((await calendars()).map((calendar) => calendar.name)).toEqual(["Personal"]);
    expect(withDb((db) => db.prepare("SELECT COUNT(*) AS n FROM calendar_links").get())).toEqual({ n: 0 });
  });

  it("refuses the same address twice, however it is written, and an eleventh link", async () => {
    await link();
    const again = PRIVATE_ADDRESS.replace("calendar.google.com", "Calendar.Google.com");
    expectError(
      await inject({ method: "POST", url: "/api/links", payload: { url: again } }),
      409,
      "conflict",
      LINKED_ALREADY,
    );

    const more = Array.from({ length: 10 }, (_, n) => PRIVATE_ADDRESS.replace("private-8f3c", `private-a${n}c`));
    for (const url of more) files.set(url, googleFeed({ name: url.slice(-20) }, DENTIST));
    for (const url of more.slice(0, 9)) await link(url);
    expectError(
      await inject({ method: "POST", url: "/api/links", payload: { url: more[9] } }),
      409,
      "conflict",
      TOO_MANY_LINKS,
    );
    expect(fetch).toHaveBeenCalledTimes(10);
  });

  it("answers 401 without a session, and 400 for a body it doesn't take", async () => {
    expect(
      (await t.app.inject({ method: "POST", url: "/api/links", payload: { url: PRIVATE_ADDRESS } })).statusCode,
    ).toBe(401);
    expectError(await inject({ method: "POST", url: "/api/links", payload: { url: 7 } }), 400, "validation");
    expectError(
      await inject({ method: "POST", url: "/api/links", payload: { url: PRIVATE_ADDRESS, colour: "red" } }),
      400,
      "validation",
    );
  });
});

describe("a linked calendar is read-only", () => {
  it("answers 409 to every write to its events, and to an import into it", async () => {
    const [personal] = await calendars();
    const made = await link();
    const before = rowsOf(made.calendarId);
    const theirs = (await occurrencesAround()).find((each) => each.calendarId === made.calendarId);
    if (!theirs || !personal) throw new Error("no linked occurrence");
    const at = (hour: string) => `${today.add({ days: 2 }).toString()}T${hour}:00:00Z`;
    const event = { title: "Mine", allDay: false, start: at("10"), end: at("11") };

    const refused = [
      await inject({ method: "POST", url: "/api/events", payload: { ...event, calendarId: made.calendarId } }),
      await inject({ method: "PATCH", url: `/api/events/${theirs.eventId}`, payload: { changes: { title: "Mine" } } }),
      await inject({
        method: "PATCH",
        url: `/api/events/${theirs.eventId}`,
        payload: { changes: { calendarId: personal.id } },
      }),
      await inject({ method: "DELETE", url: `/api/events/${theirs.eventId}` }),
      await inject({ method: "DELETE", url: `/api/events/${theirs.eventId}?scope=all` }),
    ];
    const own = await inject({ method: "POST", url: "/api/events", payload: { ...event, calendarId: personal.id } });
    expect(own.statusCode, own.body).toBe(201);
    refused.push(
      await inject({
        method: "PATCH",
        url: `/api/events/${own.json<{ eventId: number }>().eventId}`,
        payload: { changes: { calendarId: made.calendarId } },
      }),
    );
    const ics = calendarFile([
      "UID:x@example",
      `DTSTART:${stamp(2, "100000")}`,
      `DTEND:${stamp(2, "110000")}`,
      "SUMMARY:X",
    ]);
    for (const dryRun of [true, false]) {
      refused.push(
        await inject({ method: "POST", url: "/api/import/ics", payload: { calendarId: made.calendarId, ics, dryRun } }),
      );
    }
    for (const res of refused) expectError(res, 409, "conflict", LINKED_READ_ONLY);
    expect(rowsOf(made.calendarId)).toEqual(before);
  });

  it("still renames, recolours and hides it, and deletes it with its events", async () => {
    await calendars();
    const made = await link();
    const patched = await inject({
      method: "PATCH",
      url: `/api/calendars/${made.calendarId}`,
      payload: { name: "Choir", color: "red", visible: false },
    });
    expect(patched.json()).toMatchObject({ name: "Choir", color: "red", visible: false, linked: true });
    expect((await inject({ method: "DELETE", url: `/api/calendars/${made.calendarId}` })).statusCode).toBe(204);
    expect(rowsOf(made.calendarId)).toEqual([]);
    expect(linkListSchema.parse((await inject({ method: "GET", url: "/api/links" })).json()).links).toEqual([]);
  });

  it("keeps the last unlinked calendar, and makes Personal when only linked ones are left", async () => {
    const [personal] = await calendars();
    const made = await link();
    expectError(await inject({ method: "DELETE", url: `/api/calendars/${personal?.id ?? 0}` }), 409, "conflict");

    const other = await t.signInAs("bea");
    files.set(PUBLIC_ADDRESS, googleFeed({ name: "Holidays" }, DENTIST));
    const theirs = await link(PUBLIC_ADDRESS, other.inject);
    expect((await calendars(other.inject)).map(({ name, linked }) => [name, linked])).toEqual([
      ["Holidays", true],
      ["Personal", false],
    ]);
    expectError(await other.inject({ method: "DELETE", url: `/api/calendars/${made.calendarId}` }), 404, "not_found");
    expect((await other.inject({ method: "DELETE", url: `/api/calendars/${theirs.calendarId}` })).statusCode).toBe(204);
  });
});

describe("sync now and a new address", () => {
  it("answers 429 within a minute of the last attempt, then syncs, writing nothing for the same file", async () => {
    const made = await link();
    const url = `/api/links/${made.calendarId}/sync`;
    expectError(await inject({ method: "POST", url }), 429, "rate_limited", SYNCED_JUST_NOW);

    const before = rowsOf(made.calendarId);
    rewind(made.calendarId);
    const synced = await inject({ method: "POST", url });
    expect(synced.statusCode, synced.body).toBe(200);
    expect(linkSchema.parse(synced.json())).toMatchObject({ eventCount: before.length, lastError: null });
    expect(rowsOf(made.calendarId)).toEqual(before);
    expectError(await inject({ method: "POST", url }), 429, "rate_limited");

    files.set(PRIVATE_ADDRESS, googleFeed({ name: "Choir and home" }, CHOIR));
    rewind(made.calendarId);
    expect((await inject({ method: "POST", url })).json()).toMatchObject({ eventCount: before.length - 1 });

    files.delete(PRIVATE_ADDRESS);
    rewind(made.calendarId);
    const failed = linkSchema.parse((await inject({ method: "POST", url })).json());
    expect(failed).toMatchObject({ lastError: "not_found", eventCount: before.length - 1 });
    expect(failed.lastErrorAt).not.toBeNull();
  });

  it("takes a new address for a linked calendar, keeping its name", async () => {
    const made = await link();
    await inject({ method: "PATCH", url: `/api/calendars/${made.calendarId}`, payload: { name: "Choir" } });
    files.set(OTHER_PRIVATE_ADDRESS, googleFeed({ name: "Something else" }, DENTIST));
    const url = `/api/links/${made.calendarId}`;

    expectError(await inject({ method: "PUT", url, payload: { url: "https://example.com/x.ics" } }), 422, "validation");
    expectError(await inject({ method: "PUT", url, payload: { url: PUBLIC_ADDRESS } }), 422, "validation");
    const replaced = await inject({ method: "PUT", url, payload: { url: OTHER_PRIVATE_ADDRESS } });
    expect(replaced.statusCode, replaced.body).toBe(200);
    expect(replaced.json()).toMatchObject({ name: "Choir", eventCount: 1, lastError: null });
    expect(withDb((db) => db.prepare("SELECT url FROM calendar_links").get())).toEqual({ url: OTHER_PRIVATE_ADDRESS });
    expect(rowsOf(made.calendarId).map((row) => row.title)).toEqual(["Dentist"]);

    files.set(PUBLIC_ADDRESS, googleFeed({}, DENTIST));
    const second = await link(PUBLIC_ADDRESS);
    expectError(
      await inject({ method: "PUT", url: `/api/links/${second.calendarId}`, payload: { url: OTHER_PRIVATE_ADDRESS } }),
      409,
      "conflict",
      LINKED_ALREADY,
    );
  });

  it("answers 404 for an unlinked calendar, another user's link and an id that isn't one", async () => {
    const [personal] = await calendars();
    const made = await link();
    const other = await t.signInAs("bea");
    const id = personal?.id ?? 0;
    for (const res of [
      await inject({ method: "POST", url: `/api/links/${id}/sync` }),
      await inject({ method: "PUT", url: `/api/links/${id}`, payload: { url: OTHER_PRIVATE_ADDRESS } }),
      await inject({ method: "POST", url: "/api/links/abc/sync" }),
      await other.inject({ method: "POST", url: `/api/links/${made.calendarId}/sync` }),
      await other.inject({
        method: "PUT",
        url: `/api/links/${made.calendarId}`,
        payload: { url: OTHER_PRIVATE_ADDRESS },
      }),
    ]) {
      expectError(res, 404, "not_found");
    }
    expect(linkListSchema.parse((await other.inject({ method: "GET", url: "/api/links" })).json()).links).toEqual([]);
  });
});

describe("the secret address", () => {
  it("is stored plain, and appears in no response after the POST and in no log line", async () => {
    const made = await link();
    await calendars();
    await inject({ method: "GET", url: "/api/links" });
    rewind(made.calendarId);
    await inject({ method: "POST", url: `/api/links/${made.calendarId}/sync` });
    files.delete(PRIVATE_ADDRESS);
    rewind(made.calendarId);
    await inject({ method: "POST", url: `/api/links/${made.calendarId}/sync` });
    expectError(
      await inject({ method: "POST", url: "/api/links", payload: { url: PRIVATE_ADDRESS } }),
      409,
      "conflict",
    );
    files.set(OTHER_PRIVATE_ADDRESS, HOME);
    await inject({ method: "PUT", url: `/api/links/${made.calendarId}`, payload: { url: OTHER_PRIVATE_ADDRESS } });

    expect(withDb((db) => db.prepare("SELECT url FROM calendar_links").get())).toEqual({ url: OTHER_PRIVATE_ADDRESS });
    expect(replies.length).toBeGreaterThan(5);
    expect(logs.length).toBeGreaterThan(5);
    for (const address of [PRIVATE_ADDRESS, OTHER_PRIVATE_ADDRESS]) {
      const secret = address.slice(address.indexOf("private-"));
      for (const reply of replies) expect(reply.body).not.toContain(secret);
      for (const line of logs) expect(line).not.toContain(secret);
    }
  });
});

describe("elsewhere", () => {
  it("leaves the linked calendar's events out of the feed", async () => {
    const [personal] = await calendars();
    await link();
    const at = (hour: string) => `${today.add({ days: 2 }).toString()}T${hour}:00:00Z`;
    await inject({
      method: "POST",
      url: "/api/events",
      payload: { calendarId: personal?.id, title: "Own walk", allDay: false, start: at("10"), end: at("11") },
    });
    const feed = feedLinkSchema.parse((await inject({ method: "POST", url: "/api/feed" })).json());
    const res = await t.app.inject({ method: "GET", url: new URL(feed.url).pathname.replace(/^\/almanac-api/, "") });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain("SUMMARY:Own walk");
    expect(res.body).not.toContain("Choir rehearsal");
    expect(res.body).not.toContain("Dentist");
  });

  it("shows a linked series once in search, at its next occurrence", async () => {
    const [personal] = await calendars();
    const made = await link();
    const at = (hour: string) => `${today.add({ days: 2 }).toString()}T${hour}:00:00Z`;
    await inject({
      method: "POST",
      url: "/api/events",
      payload: { calendarId: personal?.id, title: "Choir dinner", allDay: false, start: at("18"), end: at("20") },
    });
    const res = await inject({ method: "GET", url: "/api/search?q=choir" });
    const { results } = searchResponseSchema.parse(res.json());
    const linkedOnes = results.filter((each) => each.calendarId === made.calendarId);
    expect(linkedOnes).toHaveLength(1);
    expect(results.some((each) => each.title === "Choir dinner")).toBe(true);
    const upcoming = (await occurrencesAround())
      .filter((each) => each.calendarId === made.calendarId && each.title === "Choir rehearsal")
      .filter((each) => Date.parse(each.end) > Date.now())
      .sort((a, b) => a.start.localeCompare(b.start));
    expect(linkedOnes[0]?.start).toBe(upcoming[0]?.start);
  });
});

describe("the reply schemas", () => {
  const view: LinkView = {
    calendarId: 4,
    userId: "user-1",
    url: PRIVATE_ADDRESS,
    contentHash: "a".repeat(64),
    windowFrom: "2025-12-02",
    nextSyncAt: 0,
    lastSyncedAt: Date.parse("2026-12-02T10:00:00Z"),
    lastError: null,
    lastErrorAt: null,
    createdAt: "2026-12-02T10:00:00.000Z",
    name: "Choir and home",
    color: "teal",
    eventCount: 14,
  };

  const withView = (row: unknown) =>
    featureApp(linkRoutes, {
      db: undefined as never,
      calendars: undefined as never,
      events: undefined as never,
      settings: undefined as never,
      fetchCalendar: undefined as never,
      links: { list: () => [row as LinkView] } as never,
    });

  it("strips every field the schema doesn't name, the address with them", async () => {
    const bare = await withView({ ...view, internal: true });
    const res = await bare.inject({ method: "GET", url: "/api/links" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      links: [
        {
          calendarId: 4,
          name: "Choir and home",
          color: "teal",
          kind: "private",
          eventCount: 14,
          lastSyncedAt: "2026-12-02T10:00:00.000Z",
          lastError: null,
          lastErrorAt: null,
          window: { from: "2025-12-02", to: "2028-12-02" },
        },
      ],
    });
    expect(res.body).not.toContain("private-");
    await bare.close();
  });

  it("answers 500 with the fixed message when a stored value fails the schema", async () => {
    const bare = await withView({ ...view, lastError: "on_fire" });
    const res = await bare.inject({ method: "GET", url: "/api/links" });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: { code: "internal", message: "Something went wrong on the server." } });
    await bare.close();
  });
});
