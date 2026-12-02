import {
  IMPORT_MAX_BYTES,
  IMPORT_MAX_EVENTS,
  calendarListSchema,
  importResultSchema,
  occurrenceListSchema,
  type ImportResult,
} from "@almanac/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { databasePath, openDb } from "../../db/open.js";
import { featureApp } from "../../testing/featureApp.js";
import { GOOGLE_EXPORT, OUTLOOK_EXPORT, calendarFile } from "../../testing/ics-fixtures.js";
import { startSignedInApp, type SignedInTestApp } from "../../testing/testApp.js";
import { createCalendarStore } from "../calendars/index.js";
import { createEventStore } from "../events/index.js";
import { createSettingsStore } from "../settings/index.js";
import { FILE_TOO_LARGE } from "./limits.js";
import { IMPORT_BODY_LIMIT, importRoutes } from "./routes.js";

let t: SignedInTestApp;

beforeEach(async () => {
  t = await startSignedInApp({ REMINDER_TIMER: "off" });
});

afterEach(async () => {
  await t.close();
});

const send = (payload: object, inject = t.inject) => inject({ method: "POST", url: "/api/import/ics", payload });

async function importFile(payload: object): Promise<ImportResult> {
  const res = await send(payload);
  expect(res.statusCode, res.body).toBe(200);
  return importResultSchema.parse(res.json());
}

async function calendars() {
  const res = await t.inject({ method: "GET", url: "/api/calendars" });
  return calendarListSchema.parse(res.json()).calendars;
}

async function occurrences(from: string, to: string) {
  const res = await t.inject({ method: "GET", url: `/api/occurrences?from=${from}&to=${to}` });
  expect(res.statusCode, res.body).toBe(200);
  return occurrenceListSchema.parse(res.json()).occurrences;
}

function rowCount(): number {
  const db = openDb(databasePath(t.dataDir));
  try {
    return (db.prepare("SELECT COUNT(*) AS n FROM events").get() as { n: number }).n;
  } finally {
    db.close();
  }
}

function expectError(res: Awaited<ReturnType<typeof send>>, status: number, message: string | RegExp): void {
  expect(res.statusCode, res.body).toBe(status);
  const body = res.json<{ error: { code: string; message: string } }>();
  expect(Object.keys(body)).toEqual(["error"]);
  expect(body.error.message).toMatch(message);
}

describe("POST /api/import/ics", () => {
  it("answers 401 without a session", async () => {
    const res = await t.app.inject({
      method: "POST",
      url: "/api/import/ics",
      payload: { newCalendarName: "X", ics: GOOGLE_EXPORT, dryRun: true },
    });
    expect(res.statusCode).toBe(401);
  });

  it("reviews a file without writing anything", async () => {
    const before = await calendars();
    const result = await importFile({ newCalendarName: "Choir and home", ics: GOOGLE_EXPORT, dryRun: true });
    expect(result).toMatchObject({
      dryRun: true,
      calendar: { id: null, name: "Choir and home" },
      events: { oneOffs: 3, series: 1, exceptions: 1 },
      alreadyImported: 0,
      skipped: 0,
    });
    expect(result.notes.map((note) => [note.title, note.reason])).toEqual([["Book club", "repeat_dropped"]]);
    expect(await calendars()).toEqual(before);
    expect(rowCount()).toBe(0);
  });

  it("imports into a new calendar, and the series shows without its excluded date and with its change", async () => {
    const result = await importFile({ newCalendarName: "Choir and home", ics: GOOGLE_EXPORT, dryRun: false });
    const made = (await calendars()).find((calendar) => calendar.name === "Choir and home");
    expect(made).toBeDefined();
    expect(result).toMatchObject({
      dryRun: false,
      calendar: { id: made?.id, name: "Choir and home" },
      events: { oneOffs: 3, series: 1, exceptions: 1 },
    });
    expect(Object.keys(result.calendar)).toEqual(["id", "name"]);

    const found = await occurrences("2026-11-09T00:00:00Z", "2026-11-23T00:00:00Z");
    expect(found.map((each) => [each.title, each.start, each.id.startsWith("s"), each.calendarId])).toEqual([
      ["Choir practice", "2026-11-09T16:30:00Z", true, made?.id],
      ["Choir practice", "2026-11-16T16:30:00Z", true, made?.id],
      ["Choir practice", "2026-11-18T17:00:00Z", false, made?.id],
    ]);
    expect(found[0]?.repeat).toEqual({ freq: "weekly", byDay: ["MO", "WE"], end: { type: "never" } });
    expect(found[0]?.reminderMinutes).toBe(30);
    const december = await occurrences("2026-12-01T00:00:00Z", "2026-12-28T00:00:00Z");
    expect(december.filter((each) => each.seriesId === null).map((each) => each.title)).toEqual([
      "Dentist",
      "Christmas Eve",
    ]);
  });

  it("skips everything on a second import of the same file into the same calendar", async () => {
    const first = await importFile({ newCalendarName: "Choir and home", ics: GOOGLE_EXPORT, dryRun: false });
    const rows = rowCount();
    const again = { calendarId: first.calendar.id, ics: GOOGLE_EXPORT };
    const review = await importFile({ ...again, dryRun: true });
    const second = await importFile({ ...again, dryRun: false });
    for (const result of [review, second]) {
      expect(result).toMatchObject({
        events: { oneOffs: 0, series: 0, exceptions: 0 },
        alreadyImported: 5,
        skipped: 0,
        notes: [],
      });
    }
    expect(rowCount()).toBe(rows);
  });

  it("imports the same file again into another calendar", async () => {
    const personal = (await calendars()).find((calendar) => calendar.name === "Personal");
    await importFile({ newCalendarName: "One", ics: GOOGLE_EXPORT, dryRun: false });
    const result = await importFile({ calendarId: personal?.id, ics: GOOGLE_EXPORT, dryRun: false });
    expect(result.alreadyImported).toBe(0);
    expect(rowCount()).toBe(10);
  });

  it("adds a changed occurrence the file gained only as a skipped item, keeping what is there", async () => {
    const series = [
      "UID:gym",
      "SUMMARY:Gym",
      "DTSTART:20261202T163000Z",
      "DTEND:20261202T173000Z",
      "RRULE:FREQ=WEEKLY",
    ];
    const first = await importFile({ newCalendarName: "Gym", ics: calendarFile(series), dryRun: false });
    const moved = [
      "UID:gym",
      "SUMMARY:Gym",
      "RECURRENCE-ID:20261209T163000Z",
      "DTSTART:20261209T180000Z",
      "DTEND:20261209T190000Z",
    ];
    const second = await importFile({ calendarId: first.calendar.id, ics: calendarFile(series, moved), dryRun: false });
    expect(second).toMatchObject({ events: { oneOffs: 0, series: 0, exceptions: 0 }, alreadyImported: 1, skipped: 1 });
    expect(second.notes[0]?.reason).toBe("no_series");
    expect(rowCount()).toBe(1);
  });

  it("lists every case it can't map from the Outlook export and imports the rest", async () => {
    const result = await importFile({ newCalendarName: "Work", ics: OUTLOOK_EXPORT, dryRun: false });
    expect(result.events).toEqual({ oneOffs: 2, series: 1, exceptions: 0 });
    expect(result.skipped).toBe(1);
    expect(result.notes.map((note) => note.reason)).toEqual(["time_zone_assumed", "repeat_dropped", "malformed"]);
  });

  it("imports into a calendar of the user's, and answers 404 for another user's", async () => {
    const personal = (await calendars()).find((calendar) => calendar.name === "Personal");
    const result = await importFile({ calendarId: personal?.id, ics: GOOGLE_EXPORT, dryRun: true });
    expect(result.calendar).toEqual({ id: personal?.id, name: "Personal" });
    const other = await t.signInAs("ana");
    const res = await send({ calendarId: personal?.id, ics: GOOGLE_EXPORT, dryRun: false }, other.inject);
    expectError(res, 404, "There is no such calendar.");
  });

  it("answers 400 for a request naming no calendar or two, and for a file that isn't a calendar", async () => {
    expectError(await send({ ics: GOOGLE_EXPORT, dryRun: true }), 400, /calendarId: give either/);
    expectError(
      await send({ calendarId: 1, newCalendarName: "X", ics: GOOGLE_EXPORT, dryRun: true }),
      400,
      /give either/,
    );
    expectError(await send({ newCalendarName: "X", ics: GOOGLE_EXPORT }), 400, /dryRun/);
    expectError(await send({ newCalendarName: "X", ics: "hello", dryRun: true }), 400, /isn't an iCalendar file/);
  });
});

describe("the limits", () => {
  it("answers 413 naming the size limit for a file over 5 MB, and for a body over the route's limit", async () => {
    const big = calendarFile(["UID:a", "DTSTART;VALUE=DATE:20261201", `DESCRIPTION:${"a".repeat(IMPORT_MAX_BYTES)}`]);
    expectError(await send({ newCalendarName: "X", ics: big, dryRun: true }), 413, FILE_TOO_LARGE);
    const huge = "x".repeat(IMPORT_BODY_LIMIT);
    expectError(await send({ newCalendarName: "X", ics: huge, dryRun: true }), 413, FILE_TOO_LARGE);
    expect(FILE_TOO_LARGE).toBe("The file is larger than 5 MB, the most Almanac imports at once.");
  });

  it("answers 422 naming the event limit", async () => {
    const many = Array.from({ length: IMPORT_MAX_EVENTS + 1 }, (_, n) => [`UID:${n}`, "DTSTART;VALUE=DATE:20261201"]);
    const res = await send({ newCalendarName: "X", ics: calendarFile(...many), dryRun: false });
    expectError(res, 422, "The file holds 2001 events, and Almanac imports at most 2000 from one file.");
    expect((await calendars()).map((calendar) => calendar.name)).toEqual(["Personal"]);
  });

  it("takes a file just under the size limit", async () => {
    const notes = "a".repeat(20_000);
    const events = Array.from({ length: 200 }, (_, n) => [
      `UID:${n}`,
      "DTSTART;VALUE=DATE:20261201",
      `DESCRIPTION:${notes}`,
    ]);
    const result = await importFile({ newCalendarName: "Big", ics: calendarFile(...events), dryRun: true });
    expect(result.events.oneOffs).toBe(200);
  });
});

describe("one transaction", () => {
  it("writes nothing, not even the new calendar, when a write fails part way", async () => {
    const db = openDb(databasePath(t.dataDir));
    const userId = (db.prepare("SELECT id FROM auth_users WHERE username = 'owner'").get() as { id: string }).id;
    const events = createEventStore(db);
    const failing = {
      ...events,
      insertException: () => {
        throw new Error("disk full");
      },
    };
    const app = await featureApp(
      importRoutes,
      { db, calendars: createCalendarStore(db), events: failing, settings: createSettingsStore(db) },
      userId,
    );
    const before = await calendars();
    const res = await app.inject({
      method: "POST",
      url: "/api/import/ics",
      payload: { newCalendarName: "Half", ics: GOOGLE_EXPORT, dryRun: false },
    });
    expect(res.statusCode).toBe(500);
    expect(res.body).not.toContain("disk full");
    expect(await calendars()).toEqual(before);
    expect(rowCount()).toBe(0);
    await app.close();
    db.close();
  });
});

describe("the reply schema", () => {
  const payload = { calendarId: 7, ics: GOOGLE_EXPORT, dryRun: true };

  async function reply(calendar: unknown) {
    const db = openDb(":memory:");
    const app = await featureApp(importRoutes, {
      db,
      calendars: { get: () => calendar } as never,
      events: { listSources: () => [] } as never,
      settings: { get: () => ({ timeZone: "Europe/Bucharest" }) } as never,
    });
    const res = await app.inject({ method: "POST", url: "/api/import/ics", payload });
    await app.close();
    db.close();
    return res;
  }

  it("strips a field the schema doesn't name", async () => {
    const res = await reply({ id: 7, name: "Work", color: "green", position: 0, visible: true });
    expect(res.statusCode).toBe(200);
    expect(res.json<ImportResult>().calendar).toEqual({ id: 7, name: "Work" });
  });

  it("answers 500 with the fixed message for a reply that fails its schema", async () => {
    const res = await reply({ id: 7, name: 3 });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: { code: "internal", message: "Something went wrong on the server." } });
  });
});
