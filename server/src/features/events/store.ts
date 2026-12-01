import { formatInstant, parseInstant, type DateRange } from "@almanac/shared";
import type { Db } from "../../db/open.js";
import { ApiError } from "../../lib/api-error.js";
import { eventSearchText, foldSearchText } from "./search-text.js";

export interface EventStore {
  get(userId: string, id: number): EventRecord | undefined;
  create(userId: string, event: NewEvent): EventRecord;
  update(userId: string, id: number, changes: Partial<EventContent>): EventRecord | undefined;
  remove(userId: string, id: number): boolean;
  listInRange(userId: string, range: EventRange): EventRecord[];
  listSeries(userId: string, range: EventRange): EventRecord[];
  listExceptions(userId: string, seriesId: number): EventRecord[];
  search(userId: string, query: string): EventRecord[];
  listAll(userId: string): EventRecord[];

  setExdates(userId: string, id: number, exdates: readonly string[]): EventRecord | undefined;
  setRrule(userId: string, id: number, rrule: string | null, tzid?: string): EventRecord | undefined;
  insertException(
    userId: string,
    seriesId: number,
    originalStart: string,
    content: EventContent,
  ): EventRecord | undefined;
  moveException(userId: string, id: number, seriesId: number, originalStart: string): EventRecord | undefined;
  releaseCalendar(userId: string, calendarId: number): number[];
}

export interface EventContent {
  calendarId: number;
  title: string;
  location: string;
  notes: string;
  allDay: boolean;
  start: string;
  end: string;
  reminderMinutes: number | null;
}

export interface NewEvent extends EventContent {
  tzid: string;
  rrule?: string | null;
}

export interface EventRecord extends EventContent {
  id: number;
  tzid: string;
  rrule: string | null;
  exdates: string[];
  seriesId: number | null;
  originalStart: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EventRange {
  from: number;
  to: number;
  dates: DateRange;
}

interface EventRow {
  id: number;
  calendarId: number;
  title: string;
  location: string;
  notes: string;
  allDay: number;
  startAt: number | null;
  endAt: number | null;
  startDate: string | null;
  endDate: string | null;
  reminderMinutes: number | null;
  tzid: string;
  rrule: string | null;
  exdates: string;
  seriesId: number | null;
  originalStart: string | null;
  createdAt: string;
  updatedAt: string;
}

const SELECT = `
  SELECT id, calendar_id AS calendarId, title, location, notes, all_day AS allDay,
         start_at AS startAt, end_at AS endAt, start_date AS startDate, end_date AS endDate,
         reminder_minutes AS reminderMinutes, tzid, rrule, exdates, series_id AS seriesId, original_start AS originalStart,
         created_at AS createdAt, updated_at AS updatedAt
  FROM events`;

function toRecord(row: EventRow): EventRecord {
  const allDay = row.allDay === 1;
  return {
    id: row.id,
    calendarId: row.calendarId,
    title: row.title,
    location: row.location,
    notes: row.notes,
    allDay,
    start: allDay ? (row.startDate ?? "") : formatInstant(row.startAt ?? 0),
    end: allDay ? (row.endDate ?? "") : formatInstant(row.endAt ?? 0),
    reminderMinutes: row.reminderMinutes,
    tzid: row.tzid,
    rrule: row.rrule,
    exdates: JSON.parse(row.exdates) as string[],
    seriesId: row.seriesId,
    originalStart: row.originalStart,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function contentParams(content: EventContent): Record<string, unknown> {
  return {
    calendarId: content.calendarId,
    title: content.title,
    location: content.location,
    notes: content.notes,
    allDay: content.allDay ? 1 : 0,
    startAt: content.allDay ? null : parseInstant(content.start),
    endAt: content.allDay ? null : parseInstant(content.end),
    startDate: content.allDay ? content.start : null,
    endDate: content.allDay ? content.end : null,
    reminderMinutes: content.reminderMinutes,
    searchText: eventSearchText(content),
  };
}

const CONTENT_KEYS = ["calendarId", "title", "location", "notes", "allDay", "start", "end", "reminderMinutes"] as const;

export function createEventStore(db: Db, now: () => Date = () => new Date()): EventStore {
  const getRow = db.prepare<[string, number], EventRow>(`${SELECT} WHERE user_id = ? AND id = ?`);
  const ownsCalendar = db.prepare<[string, number], { id: number }>(
    "SELECT id FROM calendars WHERE user_id = ? AND id = ?",
  );

  const insertRow = db.prepare<[Record<string, unknown>]>(`
    INSERT INTO events (user_id, calendar_id, title, location, notes, all_day, start_at, end_at, start_date, end_date,
                        reminder_minutes, tzid, rrule, series_id, original_start, search_text, created_at, updated_at)
    VALUES (@userId, @calendarId, @title, @location, @notes, @allDay, @startAt, @endAt, @startDate, @endDate,
            @reminderMinutes, @tzid, @rrule, @seriesId, @originalStart, @searchText, @at, @at)`);
  const updateRow = db.prepare<[Record<string, unknown>]>(`
    UPDATE events SET calendar_id = @calendarId, title = @title, location = @location, notes = @notes,
                      all_day = @allDay, start_at = @startAt, end_at = @endAt, start_date = @startDate,
                      end_date = @endDate, reminder_minutes = @reminderMinutes, search_text = @searchText,
                      updated_at = @updatedAt
    WHERE user_id = @userId AND id = @id`);
  const deleteRow = db.prepare<[string, number]>("DELETE FROM events WHERE user_id = ? AND id = ?");
  const updateExdates = db.prepare<[string, string, string, number]>(
    "UPDATE events SET exdates = ?, updated_at = ? WHERE user_id = ? AND id = ?",
  );
  const updateRrule = db.prepare<[string | null, string | null, string, string, number]>(
    "UPDATE events SET rrule = ?, tzid = COALESCE(?, tzid), updated_at = ? WHERE user_id = ? AND id = ?",
  );
  const updateSeriesLink = db.prepare<[number, string, string, string, number]>(
    "UPDATE events SET series_id = ?, original_start = ?, updated_at = ? WHERE user_id = ? AND id = ? AND series_id IS NOT NULL",
  );

  const detachFromCalendar = db.prepare<[string, string, number, string, number]>(`
    UPDATE events SET series_id = NULL, original_start = NULL, updated_at = ?
    WHERE user_id = ? AND calendar_id <> ?
      AND series_id IN (SELECT id FROM events WHERE user_id = ? AND calendar_id = ?)`);
  const strandedKeys = db.prepare<[string, number, number], { seriesId: number; originalStart: string }>(`
    SELECT exception.series_id AS seriesId, exception.original_start AS originalStart
    FROM events AS exception JOIN events AS series ON series.id = exception.series_id AND series.user_id = exception.user_id
    WHERE exception.user_id = ? AND exception.calendar_id = ? AND series.calendar_id <> ?
    ORDER BY exception.series_id, exception.original_start`);

  const timedInRange = db.prepare<[string, number, number], EventRow>(
    `${SELECT} WHERE user_id = ? AND rrule IS NULL AND all_day = 0 AND start_at < ? AND end_at > ? ORDER BY id`,
  );
  const allDayInRange = db.prepare<[string, string, string], EventRow>(
    `${SELECT} WHERE user_id = ? AND rrule IS NULL AND all_day = 1 AND start_date < ? AND end_date > ? ORDER BY id`,
  );
  const seriesBefore = db.prepare<[string, number, string], EventRow>(
    `${SELECT} WHERE user_id = ? AND rrule IS NOT NULL
       AND ((all_day = 0 AND start_at < ?) OR (all_day = 1 AND start_date < ?))
     ORDER BY id`,
  );
  const exceptionsOf = db.prepare<[string, number], EventRow>(
    `${SELECT} WHERE user_id = ? AND series_id = ? ORDER BY original_start`,
  );
  const allRows = db.prepare<[string], EventRow>(`${SELECT} WHERE user_id = ? ORDER BY id`);
  const searchRows = db.prepare<[string, string], EventRow>(
    `${SELECT} WHERE user_id = ? AND instr(search_text, ?) > 0 ORDER BY id`,
  );

  function get(userId: string, id: number): EventRecord | undefined {
    const row = getRow.get(userId, id);
    return row && toRecord(row);
  }

  function reread(userId: string, id: number): EventRecord {
    const event = get(userId, id);
    if (!event) throw new Error(`Event ${id} vanished inside its own transaction.`);
    return event;
  }

  function checkCalendar(userId: string, calendarId: number): void {
    if (!ownsCalendar.get(userId, calendarId)) throw new ApiError("not_found", "There is no such calendar.");
  }

  function insert(userId: string, content: EventContent, extra: Record<string, unknown>): EventRecord {
    checkCalendar(userId, content.calendarId);
    const params = { ...contentParams(content), userId, at: now().toISOString(), ...extra };
    return reread(userId, Number(insertRow.run(params).lastInsertRowid));
  }

  const create = db.transaction((userId: string, event: NewEvent): EventRecord =>
    insert(userId, event, { tzid: event.tzid, rrule: event.rrule ?? null, seriesId: null, originalStart: null }),
  );

  const update = db.transaction(
    (userId: string, id: number, changes: Partial<EventContent>): EventRecord | undefined => {
      const current = get(userId, id);
      if (!current) return undefined;
      const next: EventContent = { ...current };
      for (const key of CONTENT_KEYS) {
        if (changes[key] !== undefined) Object.assign(next, { [key]: changes[key] });
      }
      if (CONTENT_KEYS.every((key) => next[key] === current[key])) return current;
      if (next.calendarId !== current.calendarId) checkCalendar(userId, next.calendarId);
      updateRow.run({ ...contentParams(next), userId, id, updatedAt: now().toISOString() });
      return reread(userId, id);
    },
  );

  const insertException = db.transaction(
    (userId: string, seriesId: number, originalStart: string, content: EventContent): EventRecord | undefined => {
      const series = get(userId, seriesId);
      if (!series || series.rrule === null) return undefined;
      return insert(userId, content, { tzid: series.tzid, rrule: null, seriesId, originalStart });
    },
  );

  function setExdates(userId: string, id: number, exdates: readonly string[]): EventRecord | undefined {
    const stored = JSON.stringify([...new Set(exdates)].sort());
    if (updateExdates.run(stored, now().toISOString(), userId, id).changes === 0) return undefined;
    return reread(userId, id);
  }

  function setRrule(userId: string, id: number, rrule: string | null, tzid?: string): EventRecord | undefined {
    if (updateRrule.run(rrule, tzid ?? null, now().toISOString(), userId, id).changes === 0) return undefined;
    return reread(userId, id);
  }

  const moveException = db.transaction(
    (userId: string, id: number, seriesId: number, originalStart: string): EventRecord | undefined => {
      const series = get(userId, seriesId);
      if (!series || series.rrule === null) return undefined;
      if (updateSeriesLink.run(seriesId, originalStart, now().toISOString(), userId, id).changes === 0)
        return undefined;
      return reread(userId, id);
    },
  );

  const releaseCalendar = db.transaction((userId: string, calendarId: number): number[] => {
    const keys = new Map<number, string[]>();
    for (const { seriesId, originalStart } of strandedKeys.all(userId, calendarId, calendarId)) {
      keys.set(seriesId, [...(keys.get(seriesId) ?? []), originalStart]);
    }
    for (const [seriesId, more] of keys) {
      const series = get(userId, seriesId);
      if (series) setExdates(userId, seriesId, [...series.exdates, ...more]);
    }
    detachFromCalendar.run(now().toISOString(), userId, calendarId, userId, calendarId);
    return [...keys.keys()];
  });

  function search(userId: string, query: string): EventRecord[] {
    const needle = foldSearchText(query);
    if (needle === "") return [];
    return searchRows.all(userId, needle).map(toRecord);
  }

  return {
    get,
    create: (userId, event) => create(userId, event),
    update: (userId, id, changes) => update(userId, id, changes),
    remove: (userId, id) => deleteRow.run(userId, id).changes > 0,
    listInRange: (userId, { from, to, dates }) =>
      [...timedInRange.all(userId, to, from), ...allDayInRange.all(userId, dates.end, dates.start)].map(toRecord),
    listSeries: (userId, { to, dates }) => seriesBefore.all(userId, to, dates.end).map(toRecord),
    listExceptions: (userId, seriesId) => exceptionsOf.all(userId, seriesId).map(toRecord),
    search,
    listAll: (userId) => allRows.all(userId).map(toRecord),
    setExdates,
    setRrule,
    insertException: (userId, seriesId, originalStart, content) =>
      insertException(userId, seriesId, originalStart, content),
    moveException: (userId, id, seriesId, originalStart) => moveException(userId, id, seriesId, originalStart),
    releaseCalendar: (userId, calendarId) => releaseCalendar(userId, calendarId),
  };
}
