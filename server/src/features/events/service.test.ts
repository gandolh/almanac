import { calendarListSchema, occurrenceListSchema, occurrenceSchema, type Occurrence } from "@almanac/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { databasePath, openDb } from "../../db/open.js";
import { startSignedInApp, type SignedInTestApp } from "../../testing/testApp.js";

let t: SignedInTestApp;
let calendarId: number;

beforeEach(async () => {
  t = await startSignedInApp();
  const res = await t.inject({ method: "GET", url: "/api/calendars" });
  calendarId = calendarListSchema.parse(res.json()).calendars[0]?.id ?? 0;
});

afterEach(async () => {
  await t.close();
});

type Response = Awaited<ReturnType<SignedInTestApp["inject"]>>;

function expectError(res: Response, status: number, code: string): string {
  expect(res.statusCode, res.body).toBe(status);
  const body = res.json<{ error: { code: string; message: string } }>();
  expect(body.error.code).toBe(code);
  return body.error.message;
}

const never = { type: "never" } as const;

const MONDAYS = {
  title: "Standup",
  allDay: false,
  start: "2026-10-05T10:00:00+03:00",
  end: "2026-10-05T11:00:00+03:00",
  repeat: { freq: "weekly", end: never },
};

const OCT = {
  5: "2026-10-05T07:00:00Z",
  12: "2026-10-12T07:00:00Z",
  19: "2026-10-19T07:00:00Z",
  26: "2026-10-26T08:00:00Z",
};
const NOV = { 2: "2026-11-02T08:00:00Z", 9: "2026-11-09T08:00:00Z", 16: "2026-11-16T08:00:00Z" };

async function create(payload: object): Promise<Occurrence> {
  const res = await t.inject({ method: "POST", url: "/api/events", payload: { calendarId, ...payload } });
  expect(res.statusCode, res.body).toBe(201);
  return occurrenceSchema.parse(res.json());
}

async function patch(id: number, body: object, inject = t.inject): Promise<Response> {
  return inject({ method: "PATCH", url: `/api/events/${id}`, payload: body });
}

async function edit(id: number, body: object): Promise<Occurrence> {
  const res = await patch(id, body);
  expect(res.statusCode, res.body).toBe(200);
  return occurrenceSchema.parse(res.json());
}

async function remove(id: number, query: Record<string, string>, inject = t.inject): Promise<Response> {
  return inject({ method: "DELETE", url: `/api/events/${id}?${new URLSearchParams(query).toString()}` });
}

async function autumn(): Promise<Occurrence[]> {
  const from = encodeURIComponent("2026-10-01T00:00:00+03:00");
  const to = encodeURIComponent("2026-12-01T00:00:00+02:00");
  const res = await t.inject({ method: "GET", url: `/api/occurrences?from=${from}&to=${to}` });
  expect(res.statusCode).toBe(200);
  return occurrenceListSchema.parse(res.json()).occurrences;
}

const shown = (list: Occurrence[]) => list.map((o) => `${o.start} ${o.title}`);

interface Row {
  id: number;
  title: string;
  rrule: string | null;
  exdates: string;
  series_id: number | null;
  original_start: string | null;
  start_at: number | null;
}

function rows(): (Omit<Row, "exdates" | "start_at"> & { exdates: string[]; start: string | null })[] {
  const db = openDb(databasePath(t.dataDir));
  try {
    return db
      .prepare<[], Row>("SELECT id, title, rrule, exdates, series_id, original_start, start_at FROM events ORDER BY id")
      .all()
      .map(({ exdates, start_at, ...row }) => ({
        ...row,
        exdates: JSON.parse(exdates) as string[],
        start: start_at === null ? null : new Date(start_at).toISOString().replace(".000Z", "Z"),
      }));
  } finally {
    db.close();
  }
}

async function at(start: string): Promise<Occurrence> {
  const found = (await autumn()).find((o) => o.start === start);
  if (!found) throw new Error(`No occurrence starts at ${start}`);
  return found;
}

describe("this event", () => {
  it("writes an exception for a generated occurrence and leaves the rest", async () => {
    const series = await create(MONDAYS);
    const moved = await edit(series.eventId, {
      scope: "this",
      occurrence: OCT[19],
      changes: { title: "Planning", start: "2026-10-20T14:00:00+03:00", end: "2026-10-20T15:00:00+03:00" },
    });
    expect(moved).toMatchObject({
      id: `e${moved.eventId}`,
      seriesId: series.eventId,
      originalStart: OCT[19],
      title: "Planning",
      start: "2026-10-20T11:00:00Z",
      end: "2026-10-20T12:00:00Z",
      repeat: { freq: "weekly", byDay: ["MO"], end: never },
    });
    expect(moved.eventId).not.toBe(series.eventId);
    expect(shown(await autumn()).slice(0, 5)).toEqual([
      `${OCT[5]} Standup`,
      `${OCT[12]} Standup`,
      "2026-10-20T11:00:00Z Planning",
      `${OCT[26]} Standup`,
      `${NOV[2]} Standup`,
    ]);
  });

  it("updates an exception in place, by its own id or the series' and its key", async () => {
    const series = await create(MONDAYS);
    const first = await edit(series.eventId, { scope: "this", occurrence: OCT[19], changes: { title: "Planning" } });
    const again = await edit(first.eventId, { scope: "this", occurrence: OCT[19], changes: { location: "Room 2" } });
    expect(again).toMatchObject({ id: first.id, title: "Planning", location: "Room 2", start: OCT[19] });
    const viaSeries = await edit(series.eventId, { scope: "this", occurrence: OCT[19], changes: { notes: "Agenda" } });
    expect(viaSeries).toMatchObject({ id: first.id, title: "Planning", location: "Room 2", notes: "Agenda" });
    expect(rows().filter((row) => row.series_id !== null)).toHaveLength(1);
  });

  it("writes nothing for an edit that changes nothing", async () => {
    const series = await create(MONDAYS);
    const same = await edit(series.eventId, { scope: "this", occurrence: OCT[19], changes: { title: "Standup" } });
    expect(same.id).toBe(`s${series.eventId}:${OCT[19]}`);
    expect(rows()).toHaveLength(1);
  });

  it("refuses a change to the repeat", async () => {
    const series = await create(MONDAYS);
    const res = await patch(series.eventId, {
      scope: "this",
      occurrence: OCT[19],
      changes: { repeat: { freq: "daily", end: never } },
    });
    expect(expectError(res, 400, "validation")).toMatch(/^repeat:/);
    const same = await patch(series.eventId, {
      scope: "this",
      occurrence: OCT[19],
      changes: { title: "Planning", repeat: { freq: "weekly", end: never } },
    });
    expect(same.statusCode).toBe(200);
  });

  it("deletes a generated occurrence as an excluded date", async () => {
    const series = await create(MONDAYS);
    expect((await remove(series.eventId, { scope: "this", occurrence: OCT[19] })).statusCode).toBe(204);
    expect(shown(await autumn()).slice(0, 3)).toEqual([
      `${OCT[5]} Standup`,
      `${OCT[12]} Standup`,
      `${OCT[26]} Standup`,
    ]);
    expect(rows()).toMatchObject([{ id: series.eventId, exdates: [OCT[19]] }]);
    expectError(
      await patch(series.eventId, { scope: "this", occurrence: OCT[19], changes: { title: "X" } }),
      404,
      "not_found",
    );
  });

  it("deletes an exception, and its slot stays empty", async () => {
    const series = await create(MONDAYS);
    const moved = await edit(series.eventId, {
      scope: "this",
      occurrence: OCT[19],
      changes: { start: "2026-10-21T10:00:00+03:00", end: "2026-10-21T11:00:00+03:00" },
    });
    expect((await remove(moved.eventId, { scope: "this", occurrence: OCT[19] })).statusCode).toBe(204);
    const list = await autumn();
    expect(list.map((o) => o.start)).not.toContain(OCT[19]);
    expect(list.map((o) => o.start)).not.toContain("2026-10-21T07:00:00Z");
    expect(rows()).toMatchObject([{ id: series.eventId, exdates: [OCT[19]] }]);
  });

  it("removes the series when its last occurrence goes", async () => {
    const twice = await create({ ...MONDAYS, repeat: { freq: "weekly", end: { type: "count", count: 2 } } });
    await remove(twice.eventId, { scope: "this", occurrence: OCT[12] });
    expect(rows()).toHaveLength(1);
    await remove(twice.eventId, { scope: "this", occurrence: OCT[5] });
    expect(rows()).toEqual([]);
  });
});

describe("this and following events", () => {
  it("ends the old series the day before and starts a new one with the changes", async () => {
    const series = await create(MONDAYS);
    const next = await edit(series.eventId, { scope: "following", occurrence: OCT[19], changes: { title: "Sync" } });
    const [old, created] = rows();
    expect(old).toMatchObject({
      id: series.eventId,
      title: "Standup",
      rrule: "FREQ=WEEKLY;BYDAY=MO;UNTIL=20261018T205959Z",
    });
    expect(created).toMatchObject({ title: "Sync", rrule: "FREQ=WEEKLY;BYDAY=MO", start: OCT[19], series_id: null });
    expect(next).toMatchObject({
      id: `s${created?.id}:${OCT[19]}`,
      eventId: created?.id,
      seriesId: created?.id,
      originalStart: OCT[19],
      title: "Sync",
      repeat: { freq: "weekly", byDay: ["MO"], end: never },
    });
    expect(shown(await autumn()).slice(0, 5)).toEqual([
      `${OCT[5]} Standup`,
      `${OCT[12]} Standup`,
      `${OCT[19]} Sync`,
      `${OCT[26]} Sync`,
      `${NOV[2]} Sync`,
    ]);
    const before = await at(OCT[12]);
    expect(before.repeat).toEqual({ freq: "weekly", byDay: ["MO"], end: { type: "until", date: "2026-10-18" } });
  });

  it("moves the exceptions and deleted dates after the split, re-keyed when the time moves", async () => {
    const series = await create(MONDAYS);
    await remove(series.eventId, { scope: "this", occurrence: OCT[12] });
    const tuesday = await edit(series.eventId, {
      scope: "this",
      occurrence: OCT[26],
      changes: { start: "2026-10-27T10:00:00+02:00", end: "2026-10-27T11:00:00+02:00" },
    });
    const renamed = await edit(series.eventId, { scope: "this", occurrence: NOV[9], changes: { title: "Retro" } });
    await remove(series.eventId, { scope: "this", occurrence: NOV[2] });

    const next = await edit(series.eventId, {
      scope: "following",
      occurrence: OCT[19],
      changes: { start: "2026-10-19T11:30:00+03:00", end: "2026-10-19T12:30:00+03:00" },
    });
    expect(next.start).toBe("2026-10-19T08:30:00Z");
    const all = rows();
    const created = all.find((row) => row.rrule === "FREQ=WEEKLY;BYDAY=MO" && row.id !== series.eventId);
    expect(all.find((row) => row.id === series.eventId)).toMatchObject({ exdates: [OCT[12]] });
    expect(created).toMatchObject({ start: "2026-10-19T08:30:00Z", exdates: ["2026-11-02T09:30:00Z"] });
    expect(all.find((row) => row.id === tuesday.eventId)).toMatchObject({
      series_id: created?.id,
      original_start: "2026-10-26T09:30:00Z",
    });
    expect(all.find((row) => row.id === renamed.eventId)).toMatchObject({
      series_id: created?.id,
      original_start: "2026-11-09T09:30:00Z",
    });

    expect(shown(await autumn()).slice(0, 6)).toEqual([
      `${OCT[5]} Standup`,
      "2026-10-19T08:30:00Z Standup",
      "2026-10-27T08:00:00Z Standup",
      "2026-11-09T09:30:00Z Retro",
      "2026-11-16T09:30:00Z Standup",
      "2026-11-23T09:30:00Z Standup",
    ]);
  });

  it("drops the exceptions that no longer fall on the new repeat", async () => {
    const series = await create(MONDAYS);
    await edit(series.eventId, { scope: "this", occurrence: NOV[2], changes: { title: "Retro" } });
    const next = await edit(series.eventId, {
      scope: "following",
      occurrence: OCT[19],
      changes: { repeat: { freq: "weekly", byDay: ["TU"], end: never } },
    });
    expect(next).toMatchObject({
      start: "2026-10-20T07:00:00Z",
      repeat: { freq: "weekly", byDay: ["TU"], end: never },
    });
    expect(rows().filter((row) => row.title === "Retro")).toEqual([]);
    expect(shown(await autumn()).slice(0, 4)).toEqual([
      `${OCT[5]} Standup`,
      `${OCT[12]} Standup`,
      "2026-10-20T07:00:00Z Standup",
      "2026-10-27T08:00:00Z Standup",
    ]);
  });

  it("carries a change of title to the moved exceptions that had the old one", async () => {
    const series = await create(MONDAYS);
    const moved = await edit(series.eventId, {
      scope: "this",
      occurrence: OCT[26],
      changes: { start: "2026-10-27T10:00:00+02:00", end: "2026-10-27T11:00:00+02:00" },
    });
    const renamed = await edit(series.eventId, { scope: "this", occurrence: NOV[2], changes: { title: "Retro" } });
    await edit(series.eventId, { scope: "following", occurrence: OCT[19], changes: { title: "Sync" } });
    const all = rows();
    expect(all.find((row) => row.id === moved.eventId)).toMatchObject({ title: "Sync", original_start: OCT[26] });
    expect(all.find((row) => row.id === renamed.eventId)).toMatchObject({ title: "Retro", original_start: NOV[2] });
  });

  it("edits an exception and the ones after it from the exception's own id", async () => {
    const series = await create(MONDAYS);
    const moved = await edit(series.eventId, {
      scope: "this",
      occurrence: OCT[19],
      changes: { start: "2026-10-20T10:00:00+03:00", end: "2026-10-20T11:00:00+03:00" },
    });
    await edit(moved.eventId, { scope: "following", changes: { title: "Sync" } });
    expect(shown(await autumn()).slice(0, 4)).toEqual([
      `${OCT[5]} Standup`,
      `${OCT[12]} Standup`,
      "2026-10-20T07:00:00Z Sync",
      `${OCT[26]} Sync`,
    ]);
  });

  async function tuesdayException(seriesId: number): Promise<Occurrence> {
    return edit(seriesId, {
      scope: "this",
      occurrence: OCT[19],
      changes: { start: "2026-10-20T10:00:00+03:00", end: "2026-10-20T11:00:00+03:00" },
    });
  }

  const createdSeries = (oldId: number) => rows().find((row) => row.rrule !== null && row.id !== oldId);

  it("keeps the new series on the slot when only the end of a moved exception changes", async () => {
    const series = await create(MONDAYS);
    const tuesday = await tuesdayException(series.eventId);
    await edit(tuesday.eventId, { scope: "following", changes: { end: "2026-10-20T11:30:00+03:00" } });
    const created = createdSeries(series.eventId);
    expect(created).toMatchObject({ rrule: "FREQ=WEEKLY;BYDAY=MO", start: OCT[19] });
    expect(rows().find((row) => row.id === tuesday.eventId)).toMatchObject({
      series_id: created?.id,
      original_start: OCT[19],
    });
    expect((await autumn()).slice(0, 4).map((o) => [o.start, o.end])).toEqual([
      [OCT[5], "2026-10-05T08:00:00Z"],
      [OCT[12], "2026-10-12T08:00:00Z"],
      ["2026-10-20T07:00:00Z", "2026-10-20T08:30:00Z"],
      [OCT[26], "2026-10-26T09:30:00Z"],
    ]);
  });

  it("shifts the new series by as far as a moved exception is dragged", async () => {
    const series = await create(MONDAYS);
    const tuesday = await tuesdayException(series.eventId);
    await edit(tuesday.eventId, {
      scope: "following",
      changes: { start: "2026-10-20T11:00:00+03:00", end: "2026-10-20T12:00:00+03:00" },
    });
    const created = createdSeries(series.eventId);
    expect(created).toMatchObject({ rrule: "FREQ=WEEKLY;BYDAY=MO", start: "2026-10-19T08:00:00Z" });
    expect(rows().find((row) => row.id === tuesday.eventId)).toMatchObject({
      series_id: created?.id,
      original_start: "2026-10-19T08:00:00Z",
    });
    expect((await autumn()).slice(2, 4).map((o) => o.start)).toEqual(["2026-10-20T08:00:00Z", "2026-10-26T09:00:00Z"]);
  });

  it("follows a moved exception's own date for a new repeat from there", async () => {
    const series = await create(MONDAYS);
    const tuesday = await tuesdayException(series.eventId);
    const first = await edit(tuesday.eventId, {
      scope: "following",
      changes: { repeat: { freq: "monthly", end: never } },
    });
    expect(first).toMatchObject({ start: "2026-10-20T07:00:00Z", repeat: { freq: "monthly", end: never } });
    expect(createdSeries(series.eventId)).toMatchObject({ rrule: "FREQ=MONTHLY;BYMONTHDAY=20" });
  });

  it("moves the chosen weekdays with a drag to another day", async () => {
    const series = await create({ ...MONDAYS, repeat: { freq: "weekly", byDay: ["MO", "WE"], end: never } });
    const next = await edit(series.eventId, {
      scope: "following",
      occurrence: "2026-10-14T07:00:00Z",
      changes: { start: "2026-10-15T10:00:00+03:00", end: "2026-10-15T11:00:00+03:00" },
    });
    expect(next).toMatchObject({
      start: "2026-10-15T07:00:00Z",
      repeat: { freq: "weekly", byDay: ["TU", "TH"], end: never },
    });
    expect((await autumn()).slice(0, 6).map((o) => o.start.slice(0, 10))).toEqual([
      "2026-10-05",
      "2026-10-07",
      "2026-10-12",
      "2026-10-15",
      "2026-10-20",
      "2026-10-22",
    ]);
  });

  it("splits a counted series so each part keeps its share of the count", async () => {
    const six = await create({ ...MONDAYS, repeat: { freq: "weekly", end: { type: "count", count: 6 } } });
    await remove(six.eventId, { scope: "this", occurrence: OCT[12] });
    const next = await edit(six.eventId, { scope: "following", occurrence: OCT[26], changes: { title: "Sync" } });
    const [old, created] = rows();
    expect(old).toMatchObject({ rrule: "FREQ=WEEKLY;BYDAY=MO;COUNT=3", exdates: [OCT[12]] });
    expect(created).toMatchObject({ rrule: "FREQ=WEEKLY;BYDAY=MO;COUNT=3", start: OCT[26] });
    expect(next.repeat).toEqual({ freq: "weekly", byDay: ["MO"], end: { type: "count", count: 3 } });
    expect(shown(await autumn())).toEqual([
      `${OCT[5]} Standup`,
      `${OCT[19]} Standup`,
      `${OCT[26]} Sync`,
      `${NOV[2]} Sync`,
      `${NOV[9]} Sync`,
    ]);
  });

  it("is all events on the first occurrence", async () => {
    const series = await create(MONDAYS);
    const next = await edit(series.eventId, { scope: "following", occurrence: OCT[5], changes: { title: "Sync" } });
    expect(next.id).toBe(`s${series.eventId}:${OCT[5]}`);
    expect(rows()).toMatchObject([{ id: series.eventId, title: "Sync", rrule: "FREQ=WEEKLY;BYDAY=MO" }]);
    await remove(series.eventId, { scope: "this", occurrence: OCT[5] });
    await edit(series.eventId, { scope: "following", occurrence: OCT[12], changes: { title: "Daily" } });
    expect(rows()).toMatchObject([{ id: series.eventId, title: "Daily" }]);
  });

  it("leaves a one-off when the repeat is turned off from here", async () => {
    const series = await create(MONDAYS);
    const renamed = await edit(series.eventId, { scope: "this", occurrence: NOV[2], changes: { title: "Retro" } });
    const single = await edit(series.eventId, { scope: "following", occurrence: OCT[19], changes: { repeat: null } });
    expect(single).toMatchObject({ seriesId: null, originalStart: null, repeat: null, start: OCT[19] });
    expect(rows().filter((row) => row.title === renamed.title || row.series_id !== null)).toEqual([]);
    expect(shown(await autumn())).toEqual([`${OCT[5]} Standup`, `${OCT[12]} Standup`, `${OCT[19]} Standup`]);
  });

  it("deletes this occurrence and the ones after it", async () => {
    const series = await create(MONDAYS);
    await edit(series.eventId, { scope: "this", occurrence: NOV[2], changes: { title: "Retro" } });
    const early = await edit(series.eventId, { scope: "this", occurrence: OCT[5], changes: { title: "Kickoff" } });
    expect((await remove(series.eventId, { scope: "following", occurrence: OCT[19] })).statusCode).toBe(204);
    expect(shown(await autumn())).toEqual([`${OCT[5]} Kickoff`, `${OCT[12]} Standup`]);
    expect(rows().map((row) => row.id)).toEqual([series.eventId, early.eventId]);
    expect(rows().filter((row) => row.title === "Retro")).toEqual([]);
  });

  it("deletes the whole series from the first occurrence", async () => {
    const series = await create(MONDAYS);
    await edit(series.eventId, { scope: "this", occurrence: NOV[2], changes: { title: "Retro" } });
    expect((await remove(series.eventId, { scope: "following", occurrence: OCT[5] })).statusCode).toBe(204);
    expect(rows()).toEqual([]);
  });
});

describe("all events", () => {
  it("changes the title of the series and of the exceptions that kept it", async () => {
    const series = await create(MONDAYS);
    await remove(series.eventId, { scope: "this", occurrence: OCT[12] });
    const moved = await edit(series.eventId, {
      scope: "this",
      occurrence: OCT[19],
      changes: { start: "2026-10-20T10:00:00+03:00", end: "2026-10-20T11:00:00+03:00" },
    });
    const renamed = await edit(series.eventId, { scope: "this", occurrence: OCT[26], changes: { title: "Retro" } });
    const first = await edit(series.eventId, { scope: "all", occurrence: NOV[2], changes: { title: "Sync" } });
    expect(first.id).toBe(`s${series.eventId}:${OCT[5]}`);
    expect(shown(await autumn()).slice(0, 4)).toEqual([
      `${OCT[5]} Sync`,
      "2026-10-20T07:00:00Z Sync",
      `${OCT[26]} Retro`,
      `${NOV[2]} Sync`,
    ]);
    expect(rows().find((row) => row.id === series.eventId)).toMatchObject({ exdates: [OCT[12]] });
    expect(rows().map((row) => row.id)).toEqual(expect.arrayContaining([moved.eventId, renamed.eventId]));
  });

  it("changing an exception's title for all events changes it too", async () => {
    const series = await create(MONDAYS);
    const renamed = await edit(series.eventId, { scope: "this", occurrence: OCT[26], changes: { title: "Retro" } });
    await edit(renamed.eventId, { scope: "all", changes: { title: "Sync" } });
    expect(new Set((await autumn()).map((o) => o.title))).toEqual(new Set(["Sync"]));
  });

  it("shifts the whole series by a drag, keeping local time across the change of time, and drops its exceptions", async () => {
    const series = await create(MONDAYS);
    await remove(series.eventId, { scope: "this", occurrence: OCT[12] });
    await edit(series.eventId, { scope: "this", occurrence: NOV[2], changes: { title: "Retro" } });
    const first = await edit(series.eventId, {
      scope: "all",
      occurrence: OCT[26],
      changes: { start: "2026-10-26T11:30:00+02:00", end: "2026-10-26T12:30:00+02:00" },
    });
    expect(first).toMatchObject({ start: "2026-10-05T08:30:00Z", end: "2026-10-05T09:30:00Z" });
    expect(shown(await autumn()).slice(0, 6)).toEqual([
      "2026-10-05T08:30:00Z Standup",
      "2026-10-12T08:30:00Z Standup",
      "2026-10-19T08:30:00Z Standup",
      "2026-10-26T09:30:00Z Standup",
      "2026-11-02T09:30:00Z Standup",
      "2026-11-09T09:30:00Z Standup",
    ]);
    expect(rows()).toMatchObject([{ id: series.eventId, exdates: [] }]);
    expect(rows().filter((row) => row.title === "Retro")).toEqual([]);
  });

  it("moves a weekly series' day with a drag to another day", async () => {
    const series = await create(MONDAYS);
    const first = await edit(series.eventId, {
      scope: "all",
      occurrence: OCT[19],
      changes: { start: "2026-10-20T10:00:00+03:00", end: "2026-10-20T11:00:00+03:00" },
    });
    expect(first).toMatchObject({
      start: "2026-10-06T07:00:00Z",
      repeat: { freq: "weekly", byDay: ["TU"], end: never },
    });
    expect(rows()).toMatchObject([{ rrule: "FREQ=WEEKLY;BYDAY=TU" }]);
  });

  it("changes the length when only the end moves", async () => {
    const series = await create(MONDAYS);
    await edit(series.eventId, { scope: "all", occurrence: OCT[26], changes: { end: "2026-10-26T11:30:00+02:00" } });
    expect((await autumn()).slice(2, 4).map((o) => [o.start, o.end])).toEqual([
      [OCT[19], "2026-10-19T08:30:00Z"],
      [OCT[26], "2026-10-26T09:30:00Z"],
    ]);
  });

  it("moves the series only as far as a moved exception moves, not by where it was moved to", async () => {
    const series = await create(MONDAYS);
    const tuesday = await edit(series.eventId, {
      scope: "this",
      occurrence: OCT[19],
      changes: { start: "2026-10-20T10:00:00+03:00", end: "2026-10-20T11:00:00+03:00" },
    });
    const longer = await edit(tuesday.eventId, { scope: "all", changes: { end: "2026-10-20T11:30:00+03:00" } });
    expect(longer).toMatchObject({
      start: OCT[5],
      end: "2026-10-05T08:30:00Z",
      repeat: { freq: "weekly", byDay: ["MO"] },
    });
    expect(rows()).toMatchObject([{ id: series.eventId, rrule: "FREQ=WEEKLY;BYDAY=MO" }]);
    expect((await autumn()).slice(2, 4).map((o) => [o.start, o.end])).toEqual([
      [OCT[19], "2026-10-19T08:30:00Z"],
      [OCT[26], "2026-10-26T09:30:00Z"],
    ]);
  });

  it("shifts the series by as far as a moved exception is dragged", async () => {
    const series = await create(MONDAYS);
    const tuesday = await edit(series.eventId, {
      scope: "this",
      occurrence: OCT[19],
      changes: { start: "2026-10-20T10:00:00+03:00", end: "2026-10-20T11:00:00+03:00" },
    });
    const first = await edit(tuesday.eventId, {
      scope: "all",
      changes: { start: "2026-10-20T11:00:00+03:00", end: "2026-10-20T12:00:00+03:00" },
    });
    expect(first).toMatchObject({
      start: "2026-10-05T08:00:00Z",
      end: "2026-10-05T09:00:00Z",
      repeat: { byDay: ["MO"] },
    });
    expect(rows()).toMatchObject([{ id: series.eventId, rrule: "FREQ=WEEKLY;BYDAY=MO" }]);
  });

  it("follows a moved exception's own date for a new repeat, as the form words it", async () => {
    const series = await create(MONDAYS);
    const tuesday = await edit(series.eventId, {
      scope: "this",
      occurrence: OCT[19],
      changes: { start: "2026-10-20T10:00:00+03:00", end: "2026-10-20T11:00:00+03:00" },
    });
    const first = await edit(tuesday.eventId, { scope: "all", changes: { repeat: { freq: "monthly", end: never } } });
    expect(first).toMatchObject({ start: "2026-10-20T07:00:00Z", repeat: { freq: "monthly", end: never } });
    expect(rows()).toMatchObject([{ id: series.eventId, rrule: "FREQ=MONTHLY;BYMONTHDAY=20" }]);
  });

  it("changes the repeat and drops the exceptions and deleted dates", async () => {
    const series = await create(MONDAYS);
    await remove(series.eventId, { scope: "this", occurrence: OCT[12] });
    await edit(series.eventId, { scope: "this", occurrence: OCT[19], changes: { title: "Retro" } });
    const first = await edit(series.eventId, {
      scope: "all",
      occurrence: OCT[19],
      changes: { repeat: { freq: "weekly", byDay: ["MO", "WE"], end: { type: "until", date: "2026-10-14" } } },
    });
    expect(first.repeat).toEqual({ freq: "weekly", byDay: ["MO", "WE"], end: { type: "until", date: "2026-10-14" } });
    expect(shown(await autumn())).toEqual([
      `${OCT[5]} Standup`,
      "2026-10-07T07:00:00Z Standup",
      `${OCT[12]} Standup`,
      "2026-10-14T07:00:00Z Standup",
    ]);
    expect(rows()).toMatchObject([
      { id: series.eventId, rrule: "FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261014T205959Z", exdates: [] },
    ]);
  });

  it("follows the edited occurrence for a new monthly repeat", async () => {
    const series = await create(MONDAYS);
    const first = await edit(series.eventId, {
      scope: "all",
      occurrence: OCT[19],
      changes: { repeat: { freq: "monthly", end: never } },
    });
    expect(first).toMatchObject({ start: OCT[19], repeat: { freq: "monthly", end: never } });
    expect(rows()).toMatchObject([{ rrule: "FREQ=MONTHLY;BYMONTHDAY=19", start: OCT[19] }]);
    expect(shown(await autumn())).toEqual([`${OCT[19]} Standup`, `${"2026-11-19T08:00:00Z"} Standup`]);
  });

  it("leaves the edited occurrence as a one-off when the repeat is turned off", async () => {
    const series = await create(MONDAYS);
    await edit(series.eventId, { scope: "this", occurrence: NOV[2], changes: { title: "Retro" } });
    const single = await edit(series.eventId, { scope: "all", occurrence: OCT[19], changes: { repeat: null } });
    expect(single).toMatchObject({ id: `e${series.eventId}`, seriesId: null, repeat: null, start: OCT[19] });
    expect(rows()).toMatchObject([{ id: series.eventId, rrule: null, exdates: [] }]);
    expect(shown(await autumn())).toEqual([`${OCT[19]} Standup`]);
  });

  it("deletes the series and its exceptions", async () => {
    const series = await create(MONDAYS);
    const renamed = await edit(series.eventId, { scope: "this", occurrence: NOV[2], changes: { title: "Retro" } });
    expect((await remove(renamed.eventId, { scope: "all" })).statusCode).toBe(204);
    expect(rows()).toEqual([]);
    expect(await autumn()).toEqual([]);
  });

  it("turns a timed series all-day, on the same days", async () => {
    const series = await create({ ...MONDAYS, repeat: { freq: "weekly", end: { type: "until", date: "2026-10-26" } } });
    const first = await edit(series.eventId, {
      scope: "all",
      occurrence: OCT[19],
      changes: { allDay: true, start: "2026-10-19", end: "2026-10-20" },
    });
    expect(first).toMatchObject({
      id: `s${series.eventId}:2026-10-05`,
      allDay: true,
      start: "2026-10-05",
      end: "2026-10-06",
    });
    expect(rows()).toMatchObject([{ rrule: "FREQ=WEEKLY;BYDAY=MO;UNTIL=20261026", start: null }]);
    expect((await autumn()).map((o) => o.start)).toEqual(["2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26"]);
  });

  it("takes the series' own start when no occurrence is named", async () => {
    const series = await create(MONDAYS);
    const first = await edit(series.eventId, { scope: "all", changes: { title: "Sync" } });
    expect(first).toMatchObject({ start: OCT[5], title: "Sync" });
  });
});

describe("a new end for all events", () => {
  const until = (date: string) => ({ freq: "weekly", byDay: ["MO"], end: { type: "until", date } });
  const times = (count: number) => ({ freq: "weekly", byDay: ["MO"], end: { type: "count", count } });

  // A weekly Monday with 12 October deleted and 19 October renamed, edited from its first day.
  async function marked(repeat: object = MONDAYS.repeat): Promise<number> {
    const series = await create({ ...MONDAYS, repeat });
    await remove(series.eventId, { scope: "this", occurrence: OCT[12] });
    await edit(series.eventId, { scope: "this", occurrence: OCT[19], changes: { title: "Retro" } });
    return series.eventId;
  }

  const repeatTo = (id: number, repeat: object, more: object = {}) =>
    edit(id, { scope: "all", occurrence: OCT[5], changes: { repeat, ...more } });

  const kept = [`${OCT[5]} Standup`, `${OCT[19]} Retro`, `${OCT[26]} Standup`];

  it("keeps the deleted and the changed day when an end date is added, moved later and removed", async () => {
    const id = await marked();
    await repeatTo(id, until("2026-10-26"));
    expect(shown(await autumn())).toEqual(kept);
    await repeatTo(id, until("2026-11-02"));
    expect(shown(await autumn())).toEqual([...kept, `${NOV[2]} Standup`]);
    const first = await repeatTo(id, MONDAYS.repeat);
    expect(first.repeat).toEqual({ freq: "weekly", byDay: ["MO"], end: never });
    expect(shown(await autumn()).slice(0, 5)).toEqual([...kept, `${NOV[2]} Standup`, `${NOV[9]} Standup`]);
  });

  it("counts the deleted day among the times", async () => {
    const id = await marked();
    await remove(id, { scope: "this", occurrence: OCT[5] });
    await edit(id, { scope: "all", occurrence: OCT[19], changes: { repeat: times(5) } });
    expect(shown(await autumn())).toEqual([`${OCT[19]} Retro`, `${OCT[26]} Standup`, `${NOV[2]} Standup`]);
  });

  it("goes from one count to another", async () => {
    const id = await marked(times(3));
    await repeatTo(id, times(5));
    expect(shown(await autumn())).toEqual([...kept, `${NOV[2]} Standup`]);
  });

  it("removes a changed day past the new end and keeps a deleted day past it", async () => {
    const id = await marked();
    await repeatTo(id, until("2026-10-05"));
    expect(shown(await autumn())).toEqual([`${OCT[5]} Standup`]);
    expect(rows()).toMatchObject([{ id, exdates: [OCT[12]] }]);
    await repeatTo(id, until("2026-10-26"));
    expect(shown(await autumn())).toEqual([`${OCT[5]} Standup`, `${OCT[19]} Standup`, `${OCT[26]} Standup`]);
  });

  it("removes a changed day past a new count", async () => {
    const id = await marked();
    await repeatTo(id, times(2));
    expect(shown(await autumn())).toEqual([`${OCT[5]} Standup`]);
    expect(rows()).toHaveLength(1);
  });

  it("takes a new title with the new end", async () => {
    const id = await marked();
    await repeatTo(id, until("2026-10-26"), { title: "Sync" });
    expect(shown(await autumn())).toEqual([`${OCT[5]} Sync`, `${OCT[19]} Retro`, `${OCT[26]} Sync`]);
  });

  it("refuses an end that leaves only deleted days", async () => {
    const id = await marked();
    await remove(id, { scope: "this", occurrence: OCT[5] });
    const before = rows();
    const res = await patch(id, { scope: "all", occurrence: OCT[19], changes: { repeat: until("2026-10-12") } });
    expect(expectError(res, 400, "validation")).toBe("repeat: ends before it first happens");
    expect(rows()).toEqual(before);
  });

  it("keeps them with this and following too", async () => {
    const id = await marked();
    await edit(id, { scope: "following", occurrence: OCT[19], changes: { repeat: until("2026-11-02") } });
    expect(shown(await autumn())).toEqual([...kept, `${NOV[2]} Standup`]);
  });

  async function between(from: string, to: string): Promise<string[]> {
    const query = `from=${encodeURIComponent(`${from}T00:00:00Z`)}&to=${encodeURIComponent(`${to}T00:00:00Z`)}`;
    const res = await t.inject({ method: "GET", url: `/api/occurrences?${query}` });
    expect(res.statusCode, res.body).toBe(200);
    return shown(occurrenceListSchema.parse(res.json()).occurrences);
  }

  // 03:30 on a Sunday is inside the hour that Bucharest repeats in October and skips in March.
  const sundays = (day: string, offset: string) => ({
    title: "Night",
    allDay: false,
    start: `${day}T03:30:00${offset}`,
    end: `${day}T03:45:00${offset}`,
    repeat: { freq: "weekly", byDay: ["SU"], end: never },
  });

  it.each([
    {
      change: "October",
      first: ["2026-10-11", "+03:00"],
      deleted: "2026-10-25T00:30:00Z",
      renamed: "2026-11-01T01:30:00Z",
      end: "2026-11-01",
      left: ["2026-10-11T00:30:00Z Night", "2026-10-18T00:30:00Z Night", "2026-11-01T01:30:00Z Kept"],
      range: ["2026-10-01", "2026-12-01"],
    },
    {
      change: "March",
      first: ["2027-03-14", "+02:00"],
      deleted: "2027-03-21T01:30:00Z",
      renamed: "2027-04-04T00:30:00Z",
      end: "2027-04-04",
      left: ["2027-03-14T01:30:00Z Night", "2027-04-04T00:30:00Z Kept"],
      range: ["2027-03-01", "2027-05-01"],
    },
  ])("keeps them in a series on the $change clock change", async ({ first, deleted, renamed, end, left, range }) => {
    const series = await create(sundays(first[0] ?? "", first[1] ?? ""));
    await remove(series.eventId, { scope: "this", occurrence: deleted });
    await edit(series.eventId, { scope: "this", occurrence: renamed, changes: { title: "Kept" } });
    await edit(series.eventId, {
      scope: "all",
      occurrence: series.start,
      changes: { repeat: { freq: "weekly", byDay: ["SU"], end: { type: "until", date: end } } },
    });
    expect(await between(range[0] ?? "", range[1] ?? "")).toEqual(left);
  });
});

describe("a monthly or yearly series moved over a month border", () => {
  async function starts(from: string, to: string): Promise<string[]> {
    const query = new URLSearchParams({ from: `${from}T00:00:00Z`, to: `${to}T00:00:00Z` });
    const res = await t.inject({ method: "GET", url: `/api/occurrences?${query.toString()}` });
    expect(res.statusCode, res.body).toBe(200);
    return occurrenceListSchema.parse(res.json()).occurrences.map((o) => o.start);
  }

  const dated = (title: string, start: string, end: string, freq: "monthly" | "yearly") =>
    create({ title, allDay: true, start, end, repeat: { freq, end: never } });

  const moveAll = (series: Occurrence, occurrence: string, start: string, end: string) =>
    edit(series.eventId, { scope: "all", occurrence, changes: { start, end } });

  it("repeats on the day an occurrence was dragged back to, in every month that has it", async () => {
    const rent = await dated("Rent", "2027-01-01", "2027-01-02", "monthly");
    await moveAll(rent, "2027-05-01", "2027-04-30", "2027-05-01");
    expect(await starts("2026-12-01", "2027-08-01")).toEqual([
      "2026-12-30",
      "2027-01-30",
      "2027-03-30",
      "2027-04-30",
      "2027-05-30",
      "2027-06-30",
      "2027-07-30",
    ]);
  });

  it("keeps a timed series' count and time of day", async () => {
    const rent = await create({
      title: "Rent",
      allDay: false,
      start: "2027-01-01T10:00:00+02:00",
      end: "2027-01-01T11:00:00+02:00",
      repeat: { freq: "monthly", end: { type: "count", count: 6 } },
    });
    await moveAll(rent, "2027-05-01T07:00:00Z", "2027-04-30T10:00:00+03:00", "2027-04-30T11:00:00+03:00");
    expect(await starts("2026-12-01", "2028-01-01")).toEqual([
      "2026-12-30T08:00:00Z",
      "2027-01-30T08:00:00Z",
      "2027-03-30T07:00:00Z",
      "2027-04-30T07:00:00Z",
      "2027-05-30T07:00:00Z",
      "2027-06-30T07:00:00Z",
    ]);
  });

  it("repeats on the 28th when March's occurrence is moved to the end of February", async () => {
    const rent = await dated("Rent", "2027-01-01", "2027-01-02", "monthly");
    await moveAll(rent, "2027-03-01", "2027-02-28", "2027-03-01");
    expect(await starts("2026-12-01", "2027-05-01")).toEqual([
      "2026-12-28",
      "2027-01-28",
      "2027-02-28",
      "2027-03-28",
      "2027-04-28",
    ]);
  });

  it("moves a yearly event's day and month, not to 29 February", async () => {
    const birthday = await dated("Birthday", "2024-03-01", "2024-03-02", "yearly");
    await moveAll(birthday, "2027-03-01", "2027-02-28", "2027-03-01");
    const years = await Promise.all([2024, 2025, 2026, 2027, 2028].map((y) => starts(`${y}-01-01`, `${y + 1}-01-01`)));
    expect(years.flat()).toEqual(["2024-02-28", "2025-02-28", "2026-02-28", "2027-02-28", "2028-02-28"]);
  });

  it("starts in the next month that has the day when the first one doesn't", async () => {
    const rent = await dated("Rent", "2027-04-30", "2027-05-01", "monthly");
    await moveAll(rent, "2027-05-30", "2027-05-31", "2027-06-01");
    expect(await starts("2027-04-01", "2027-09-01")).toEqual(["2027-05-31", "2027-07-31", "2027-08-31"]);
  });

  it("repeats on the 1st after a move from the 31st into the next month", async () => {
    const rent = await dated("Rent", "2027-01-31", "2027-02-01", "monthly");
    await moveAll(rent, "2027-03-31", "2027-04-01", "2027-04-02");
    expect(await starts("2027-01-01", "2027-05-02")).toEqual(["2027-02-01", "2027-03-01", "2027-04-01", "2027-05-01"]);
  });

  it.each(["all", "following"])(
    "keeps the day when an occurrence moved later that day is made all-day, for %s",
    async (scope) => {
      const rent = await create({
        title: "Rent",
        allDay: false,
        start: "2027-01-01T10:00:00+02:00",
        end: "2027-01-01T11:00:00+02:00",
        repeat: { freq: "monthly", end: never },
      });
      const later = await edit(rent.eventId, {
        scope: "this",
        occurrence: "2027-05-01T07:00:00Z",
        changes: { start: "2027-05-01T14:00:00+03:00", end: "2027-05-01T15:00:00+03:00" },
      });
      await edit(later.eventId, { scope, changes: { allDay: true, start: "2027-05-01", end: "2027-05-02" } });
      expect(await starts("2027-05-01", "2027-07-15")).toEqual(["2027-05-01", "2027-06-01", "2027-07-01"]);
    },
  );
});

describe("all-day series", () => {
  it("edits and deletes by date keys", async () => {
    const series = await create({
      title: "Gym",
      allDay: true,
      start: "2026-10-05",
      end: "2026-10-06",
      repeat: { freq: "weekly", end: never },
    });
    const moved = await edit(series.eventId, {
      scope: "this",
      occurrence: "2026-10-12",
      changes: { start: "2026-10-13", end: "2026-10-14" },
    });
    expect(moved).toMatchObject({ originalStart: "2026-10-12", start: "2026-10-13", allDay: true });
    await remove(series.eventId, { scope: "this", occurrence: "2026-10-19" });
    await edit(series.eventId, { scope: "following", occurrence: "2026-11-02", changes: { title: "Swim" } });
    expect(rows()[0]).toMatchObject({ rrule: "FREQ=WEEKLY;BYDAY=MO;UNTIL=20261101", exdates: ["2026-10-19"] });
    expect(shown(await autumn()).slice(0, 5)).toEqual([
      "2026-10-05 Gym",
      "2026-10-13 Gym",
      "2026-10-26 Gym",
      "2026-11-02 Swim",
      "2026-11-09 Swim",
    ]);
    expectError(
      await patch(series.eventId, { scope: "this", occurrence: "2026-10-05T00:00:00Z", changes: { title: "X" } }),
      404,
      "not_found",
    );
  });
});

describe("a series' reminder", () => {
  const reminders = (list: Occurrence[]) => list.slice(0, 7).map((o) => `${o.start} ${o.reminderMinutes}`);

  it("is every occurrence's", async () => {
    await create({ ...MONDAYS, reminderMinutes: 10 });
    expect(new Set((await autumn()).map((o) => o.reminderMinutes))).toEqual(new Set([10]));
  });

  it("changes for every occurrence with all, exceptions that had the old one included, and keeps one edited on its own", async () => {
    const series = await create({ ...MONDAYS, reminderMinutes: 10 });
    await edit(series.eventId, { scope: "this", occurrence: OCT[12], changes: { title: "Planning" } });
    await edit(series.eventId, { scope: "this", occurrence: OCT[19], changes: { reminderMinutes: 60 } });
    await edit(series.eventId, { scope: "all", occurrence: OCT[26], changes: { reminderMinutes: 15 } });
    expect(reminders(await autumn())).toEqual([
      `${OCT[5]} 15`,
      `${OCT[12]} 15`,
      `${OCT[19]} 60`,
      `${OCT[26]} 15`,
      `${NOV[2]} 15`,
      `${NOV[9]} 15`,
      `${NOV[16]} 15`,
    ]);
  });

  it("changes for that one occurrence only with this", async () => {
    const series = await create({ ...MONDAYS, reminderMinutes: 10 });
    const one = await edit(series.eventId, { scope: "this", occurrence: OCT[19], changes: { reminderMinutes: null } });
    expect(one).toMatchObject({ seriesId: series.eventId, originalStart: OCT[19], reminderMinutes: null });
    expect(reminders(await autumn())).toEqual([
      `${OCT[5]} 10`,
      `${OCT[12]} 10`,
      `${OCT[19]} null`,
      `${OCT[26]} 10`,
      `${NOV[2]} 10`,
      `${NOV[9]} 10`,
      `${NOV[16]} 10`,
    ]);
  });

  it("changes from that occurrence on with following, the exceptions after it that had the old one included", async () => {
    const series = await create({ ...MONDAYS, reminderMinutes: 10 });
    await edit(series.eventId, { scope: "this", occurrence: NOV[2], changes: { title: "Planning" } });
    await edit(series.eventId, { scope: "following", occurrence: OCT[19], changes: { reminderMinutes: 120 } });
    expect(reminders(await autumn())).toEqual([
      `${OCT[5]} 10`,
      `${OCT[12]} 10`,
      `${OCT[19]} 120`,
      `${OCT[26]} 120`,
      `${NOV[2]} 120`,
      `${NOV[9]} 120`,
      `${NOV[16]} 120`,
    ]);
  });

  it("goes when the series turns all-day, as it would for a one-off", async () => {
    const series = await create({ ...MONDAYS, reminderMinutes: 10 });
    const allDay = await edit(series.eventId, {
      scope: "all",
      occurrence: OCT[5],
      changes: { allDay: true, start: "2026-10-05", end: "2026-10-06" },
    });
    expect(allDay.reminderMinutes).toBeNull();
    expect(new Set((await autumn()).map((o) => o.reminderMinutes))).toEqual(new Set([null]));
  });

  async function retitleAll(series: Occurrence): Promise<void> {
    const [first] = await autumn();
    await edit(series.eventId, { scope: "all", occurrence: first?.originalStart, changes: { title: "Away" } });
    for (const one of await autumn()) {
      await edit(one.eventId, { scope: "this", occurrence: one.originalStart, changes: { title: "Still away" } });
    }
  }

  const MONDAY_LEAVE = {
    title: "Leave",
    allDay: true,
    start: "2026-10-05",
    end: "2026-10-06",
    repeat: { freq: "weekly", end: never },
  };

  const timed = (day: number) => ({
    allDay: false,
    start: `2026-10-${day}T10:00:00+03:00`,
    end: `2026-10-${day}T12:00:00+03:00`,
  });

  it("keeps an all-day reminder for all off the day that has a time", async () => {
    const series = await create(MONDAY_LEAVE);
    await edit(series.eventId, { scope: "this", occurrence: "2026-10-12", changes: timed(12) });
    await edit(series.eventId, { scope: "all", occurrence: "2026-10-05", changes: { reminderMinutes: -540 } });
    const expected = [
      "2026-10-05 -540",
      `${OCT[12]} null`,
      "2026-10-19 -540",
      "2026-10-26 -540",
      "2026-11-02 -540",
      "2026-11-09 -540",
      "2026-11-16 -540",
    ];
    expect(reminders(await autumn())).toEqual(expected);
    await retitleAll(series);
    expect(reminders(await autumn())).toEqual(expected);
  });

  it("gives a timed day's reminder for all to the other timed days, not to the all-day ones", async () => {
    const series = await create({ ...MONDAY_LEAVE, reminderMinutes: -540 });
    await edit(series.eventId, { scope: "this", occurrence: "2026-10-12", changes: timed(12) });
    await edit(series.eventId, { scope: "this", occurrence: "2026-10-19", changes: timed(19) });
    await edit(series.eventId, { scope: "all", occurrence: "2026-10-12", changes: { reminderMinutes: 10 } });
    const expected = [
      "2026-10-05 -540",
      `${OCT[12]} 10`,
      `${OCT[19]} 10`,
      "2026-10-26 -540",
      "2026-11-02 -540",
      "2026-11-09 -540",
      "2026-11-16 -540",
    ];
    expect(reminders(await autumn())).toEqual(expected);
    await retitleAll(series);
    expect(reminders(await autumn())).toEqual(expected);
  });

  it("does the same from a timed day with following", async () => {
    const series = await create({ ...MONDAY_LEAVE, reminderMinutes: -540 });
    await edit(series.eventId, { scope: "this", occurrence: "2026-10-19", changes: timed(19) });
    await edit(series.eventId, { scope: "following", occurrence: "2026-10-19", changes: { reminderMinutes: 10 } });
    expect(reminders(await autumn())).toEqual([
      "2026-10-05 -540",
      "2026-10-12 -540",
      `${OCT[19]} 10`,
      "2026-10-26 -540",
      "2026-11-02 -540",
      "2026-11-09 -540",
      "2026-11-16 -540",
    ]);
  });

  it("goes when the series turns all-day from a day that had none of its own", async () => {
    const series = await create({ ...MONDAYS, reminderMinutes: 10 });
    await edit(series.eventId, { scope: "this", occurrence: OCT[12], changes: { reminderMinutes: null } });
    await edit(series.eventId, {
      scope: "all",
      occurrence: OCT[12],
      changes: { allDay: true, start: "2026-10-12", end: "2026-10-13" },
    });
    expect(new Set((await autumn()).map((o) => `${o.allDay} ${o.reminderMinutes}`))).toEqual(new Set(["true null"]));
    await retitleAll(series);
    expect(new Set((await autumn()).map((o) => o.reminderMinutes))).toEqual(new Set([null]));
  });

  it("goes from a later day with its own when following turns all-day", async () => {
    const series = await create({ ...MONDAYS, reminderMinutes: 10 });
    await edit(series.eventId, { scope: "this", occurrence: NOV[2], changes: { reminderMinutes: 60 } });
    await edit(series.eventId, {
      scope: "following",
      occurrence: OCT[19],
      changes: { allDay: true, start: "2026-10-19", end: "2026-10-20" },
    });
    const expected = [
      `${OCT[5]} 10`,
      `${OCT[12]} 10`,
      "2026-10-19 null",
      "2026-10-26 null",
      "2026-11-02 null",
      "2026-11-09 null",
      "2026-11-16 null",
    ];
    expect(reminders(await autumn())).toEqual(expected);
    const later = (await autumn())[2];
    if (!later) throw new Error("no later series");
    await edit(later.eventId, { scope: "all", occurrence: "2026-10-19", changes: { title: "Away" } });
    for (const one of (await autumn()).slice(2)) {
      await edit(one.eventId, { scope: "this", occurrence: one.originalStart, changes: { title: "Still away" } });
    }
    expect(reminders(await autumn())).toEqual(expected);
  });
});

describe("aiming at an occurrence", () => {
  it("needs a scope for a series or an exception", async () => {
    const series = await create(MONDAYS);
    expect(
      expectError(await patch(series.eventId, { occurrence: OCT[19], changes: { title: "X" } }), 400, "validation"),
    ).toMatch(/^scope:/);
    expectError(await remove(series.eventId, {}), 400, "validation");
    const renamed = await edit(series.eventId, { scope: "this", occurrence: OCT[19], changes: { title: "Retro" } });
    expectError(await remove(renamed.eventId, {}), 400, "validation");
    expect(rows()).toHaveLength(2);
  });

  it("needs the occurrence for this and following, and one the series has", async () => {
    const series = await create(MONDAYS);
    expect(
      expectError(await patch(series.eventId, { scope: "this", changes: { title: "X" } }), 400, "validation"),
    ).toMatch(/^occurrence:/);
    expectError(await remove(series.eventId, { scope: "following" }), 400, "validation");
    for (const occurrence of ["2026-10-20T07:00:00Z", "2026-10-19T08:00:00Z", "2026-10-19"]) {
      expectError(
        await patch(series.eventId, { scope: "this", occurrence, changes: { title: "X" } }),
        404,
        "not_found",
      );
    }
    expectError(await remove(series.eventId, { scope: "this", occurrence: "2026-09-28T07:00:00Z" }), 404, "not_found");
  });

  it("refuses an exception aimed at another occurrence than its own", async () => {
    const series = await create(MONDAYS);
    const renamed = await edit(series.eventId, { scope: "this", occurrence: OCT[19], changes: { title: "Retro" } });
    expectError(
      await patch(renamed.eventId, { scope: "this", occurrence: OCT[26], changes: { title: "X" } }),
      400,
      "validation",
    );
  });

  it("gives another user 404 for the series and its exceptions, and changes nothing", async () => {
    const series = await create(MONDAYS);
    const renamed = await edit(series.eventId, { scope: "this", occurrence: OCT[19], changes: { title: "Retro" } });
    const before = rows();
    const other = await t.signInAs("other");
    for (const scope of ["this", "following", "all"]) {
      for (const id of [series.eventId, renamed.eventId]) {
        expectError(
          await patch(id, { scope, occurrence: OCT[19], changes: { title: "Mine" } }, other.inject),
          404,
          "not_found",
        );
        expectError(await remove(id, { scope, occurrence: OCT[19] }, other.inject), 404, "not_found");
      }
    }
    expect(rows()).toEqual(before);
  });
});
