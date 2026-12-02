import {
  IMPORT_MAX_BYTES,
  LINKED_READ_ONLY,
  isSkip,
  repeatToRRule,
  type Calendar,
  type ImportNote,
  type ImportRequest,
  type ImportResult,
} from "@almanac/shared";
import type { Db } from "../../db/open.js";
import { ApiError } from "../../lib/api-error.js";
import type { CalendarStore } from "../calendars/index.js";
import { snapToFirst, type EventSource, type EventStore } from "../events/index.js";
import { attempt } from "./fields.js";
import { fileTooLarge } from "./limits.js";
import { parseIcs, sourceKey, type FileNote, type ImportedEvent, type ParsedFile } from "./parse.js";

export interface ImportContext {
  db: Db;
  calendars: CalendarStore;
  events: EventStore;
}

interface PlannedSeries {
  event: ImportedEvent;
  start: string;
  end: string;
  rrule: string;
}

interface Plan {
  series: PlannedSeries[];
  oneOffs: ImportedEvent[];
  exceptions: ImportedEvent[];
  alreadyImported: number;
  notes: FileNote[];
}

function planNote(event: ImportedEvent, key: string | null, reason: ImportNote["reason"], detail: string): FileNote {
  return { index: event.index, key, note: { title: event.content.title, start: event.content.start, reason, detail } };
}

function plan(parsed: ParsedFile, existing: ReadonlySet<string>): Plan {
  const result: Plan = { series: [], oneOffs: [], exceptions: [], alreadyImported: 0, notes: [] };
  const before = new Set<string>();
  const unrepeated = new Set<string>();

  for (const event of parsed.events) {
    if (event.recurrenceId !== null) continue;
    if (existing.has(sourceKey(event.uid, null))) {
      result.alreadyImported++;
      before.add(event.uid);
      continue;
    }
    if (event.repeat === null) {
      result.oneOffs.push(event);
      continue;
    }
    const { allDay, start, end } = event.content;
    const repeat = event.repeat;
    const rrule = attempt(() => repeatToRRule(repeat, start, event.tzid));
    const timing =
      rrule === undefined ? undefined : attempt(() => snapToFirst({ allDay, start, end, tzid: event.tzid, rrule }));
    if (rrule !== undefined && timing !== undefined) {
      result.series.push({ event, start: timing.start, end: timing.end, rrule });
      continue;
    }
    unrepeated.add(event.uid);
    result.oneOffs.push({ ...event, repeat: null, exdates: [] });
    const why = rrule === undefined ? "can't be worked out" : "ends before it first happens";
    result.notes.push(
      planNote(
        event,
        sourceKey(event.uid, null),
        "repeat_dropped",
        `Its repeat ${why}, so only its start is imported.`,
      ),
    );
  }

  for (const event of parsed.events) {
    if (event.recurrenceId === null) continue;
    if (existing.has(sourceKey(event.uid, event.recurrenceId))) result.alreadyImported++;
    else if (before.has(event.uid)) {
      const why = "The event it changes was imported before, and an import doesn't change what is already there.";
      result.notes.push(planNote(event, null, "no_series", why));
    } else if (unrepeated.has(event.uid)) {
      const why = "The event it changes is imported without its repeat, so this change has nowhere to go.";
      result.notes.push(planNote(event, null, "no_series", why));
    } else result.exceptions.push(event);
  }
  return result;
}

function notesOf(parsed: ParsedFile, planned: Plan): ImportNote[] {
  const written = new Set([
    ...planned.series.map(({ event }) => sourceKey(event.uid, null)),
    ...planned.oneOffs.map((event) => sourceKey(event.uid, null)),
    ...planned.exceptions.map((event) => sourceKey(event.uid, event.recurrenceId)),
  ]);
  return [...parsed.notes, ...planned.notes]
    .filter((each) => each.key === null || written.has(each.key))
    .sort((a, b) => a.index - b.index)
    .map((each) => each.note);
}

function write(ctx: ImportContext, userId: string, calendarId: number, planned: Plan): void {
  const seriesIds = new Map<string, number>();
  for (const { event, start, end, rrule } of planned.series) {
    const source: EventSource = { uid: event.uid, recurrenceId: null };
    const row = ctx.events.create(userId, {
      calendarId,
      ...event.content,
      start,
      end,
      tzid: event.tzid,
      rrule,
      source,
    });
    if (event.exdates.length > 0) ctx.events.setExdates(userId, row.id, event.exdates);
    seriesIds.set(event.uid, row.id);
  }
  for (const event of planned.oneOffs) {
    const source: EventSource = { uid: event.uid, recurrenceId: null };
    ctx.events.create(userId, { calendarId, ...event.content, tzid: event.tzid, source });
  }
  for (const event of planned.exceptions) {
    const seriesId = seriesIds.get(event.uid);
    if (seriesId === undefined || event.recurrenceId === null) {
      throw new Error(`The exception of ${event.uid} lost its series inside its own import.`);
    }
    const source: EventSource = { uid: event.uid, recurrenceId: event.recurrenceId };
    const row = ctx.events.insertException(
      userId,
      seriesId,
      event.recurrenceId,
      { calendarId, ...event.content },
      source,
    );
    if (!row) throw new Error(`Series ${seriesId} vanished inside its own import.`);
  }
}

export function importIcs(ctx: ImportContext, userId: string, request: ImportRequest, timeZone: string): ImportResult {
  if (Buffer.byteLength(request.ics, "utf8") > IMPORT_MAX_BYTES) throw fileTooLarge();
  const parsed = parseIcs(request.ics, { timeZone });

  return ctx.db.transaction((): ImportResult => {
    let calendar: Pick<Calendar, "name"> & { id: number | null };
    if (request.calendarId !== undefined) {
      const found = ctx.calendars.get(userId, request.calendarId);
      if (!found) throw new ApiError("not_found", "There is no such calendar.");
      if (found.linked) throw new ApiError("conflict", LINKED_READ_ONLY);
      calendar = found;
    } else {
      calendar = { id: null, name: request.newCalendarName ?? "" };
    }

    const existing =
      calendar.id === null
        ? new Set<string>()
        : new Set(ctx.events.listSources(userId, calendar.id).map((each) => sourceKey(each.uid, each.recurrenceId)));
    const planned = plan(parsed, existing);
    const notes = notesOf(parsed, planned);

    if (!request.dryRun) {
      if (calendar.id === null) calendar = ctx.calendars.create(userId, { name: calendar.name });
      if (calendar.id !== null) write(ctx, userId, calendar.id, planned);
    }

    return {
      dryRun: request.dryRun,
      calendar,
      events: {
        oneOffs: planned.oneOffs.length,
        series: planned.series.length,
        exceptions: planned.exceptions.length,
      },
      alreadyImported: planned.alreadyImported,
      skipped: notes.filter((note) => isSkip(note.reason)).length,
      notes,
    };
  })();
}
