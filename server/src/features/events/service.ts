import {
  WEEKDAYS,
  addDays,
  eventInputSchema,
  formatInstant,
  isDateKey,
  parseInstant,
  remindersFor,
  repeatToRRule,
  startDate,
  type EditScope,
  type EventChanges,
  type EventDeleteQuery,
  type EventInput,
  type EventPatch,
  type Occurrence,
  type Repeat,
} from "@almanac/shared";
import { Temporal } from "temporal-polyfill";
import type { Db } from "../../db/open.js";
import { ApiError } from "../../lib/api-error.js";
import { refuseLinked, refuseLinkedEvent } from "./read-only.js";
import type { EventContent, EventRecord, EventStore } from "./store.js";
import {
  contentOf,
  countBefore,
  isGenerated,
  isSeries,
  nextKey,
  occurrenceEnd,
  previousKey,
  rowOccurrence,
  seriesOccurrence,
  seriesRepeat,
  snapToFirst,
  type SeriesRecord,
  type SeriesTiming,
} from "./expand.js";

export interface ScopeContext {
  db: Db;
  events: EventStore;
}

const noSuchEvent = () => new ApiError("not_found", "There is no such event.");
const noSuchOccurrence = () => new ApiError("not_found", "That repeating event has no occurrence at that time.");

interface Aim {
  series: SeriesRecord;
  key: string;
  exception: EventRecord | undefined;
  exceptions: EventRecord[];
  scope: EditScope;
  current: EventContent;
  repeat: Repeat;
}

type Target = { kind: "single"; event: EventRecord } | ({ kind: "series" } & Aim);

function needScope(scope: EditScope | undefined): EditScope {
  if (scope === undefined) {
    throw new ApiError("validation", "scope: is needed for a repeating event: this, following or all");
  }
  return scope;
}

function aim(events: EventStore, userId: string, id: number, scope?: EditScope, occurrence?: string): Target {
  const row = events.get(userId, id);
  if (!row) throw noSuchEvent();

  let series: SeriesRecord;
  let key: string;
  if (row.seriesId !== null && row.originalStart !== null) {
    const parent = events.get(userId, row.seriesId);
    if (!parent || !isSeries(parent)) throw noSuchEvent();
    if (occurrence !== undefined && occurrence !== row.originalStart) {
      throw new ApiError("validation", "occurrence: is not the occurrence this event replaces");
    }
    series = parent;
    key = row.originalStart;
  } else if (isSeries(row)) {
    series = row;
    const given = needScope(scope) === "all" ? (occurrence ?? row.start) : occurrence;
    if (given === undefined) {
      throw new ApiError("validation", "occurrence: is needed to change part of a repeating event");
    }
    key = given;
  } else {
    return { kind: "single", event: row };
  }

  const exceptions = events.listExceptions(userId, series.id);
  const exception = exceptions.find((candidate) => candidate.originalStart === key);
  const generated = isDateKey(key) === series.allDay && !series.exdates.includes(key) && isGenerated(series, key);
  if (!exception && !generated && !(occurrence === undefined && key === series.start)) throw noSuchOccurrence();
  const current = exception
    ? contentOf(exception)
    : { ...contentOf(series), start: key, end: occurrenceEnd(series, key) };
  return {
    kind: "series",
    series,
    key,
    exception,
    exceptions,
    scope: needScope(scope),
    current,
    repeat: seriesRepeat(series),
  };
}

function apply(current: EventContent, changes: EventChanges, repeat: Repeat | null): EventInput {
  const kindChanged = changes.allDay !== undefined && changes.allDay !== current.allDay;
  const reminderMinutes =
    changes.reminderMinutes !== undefined ? changes.reminderMinutes : kindChanged ? null : current.reminderMinutes;
  return eventInputSchema.parse({
    ...current,
    ...changes,
    reminderMinutes,
    repeat: changes.repeat === undefined ? repeat : changes.repeat,
  });
}

const FIELDS = ["calendarId", "title", "location", "notes", "reminderMinutes"] as const;
type Fields = Partial<Pick<EventContent, (typeof FIELDS)[number]>>;

function changedFields(current: EventContent, next: EventContent): Fields {
  const fields: Fields = {};
  for (const field of FIELDS) if (next[field] !== current[field]) Object.assign(fields, { [field]: next[field] });
  return fields;
}

function withTimes(next: EventContent): Pick<EventContent, "allDay" | "start" | "end"> {
  return { allDay: next.allDay, start: next.start, end: next.end };
}

function timesChanged(current: EventContent, next: EventContent): boolean {
  return current.allDay !== next.allDay || current.start !== next.start || current.end !== next.end;
}

function sameRepeat(a: Repeat, b: Repeat, start: string, tzid: string): boolean {
  return repeatToRRule(a, start, tzid) === repeatToRRule(b, start, tzid);
}

// Whether two repeats differ in their end at most. Each is read at its own start.
function sameButEnd(a: Repeat, aStart: string, b: Repeat, bStart: string, tzid: string): boolean {
  const end = { type: "never" } as const;
  return repeatToRRule({ ...a, end }, aStart, tzid) === repeatToRRule({ ...b, end }, bStart, tzid);
}

function wall(value: string, tzid: string): Temporal.PlainDateTime {
  return isDateKey(value)
    ? Temporal.PlainDate.from(value).toPlainDateTime()
    : Temporal.Instant.fromEpochMilliseconds(parseInstant(value)).toZonedDateTimeISO(tzid).toPlainDateTime();
}

function unwall(at: Temporal.PlainDateTime, allDay: boolean, tzid: string): string {
  return allDay ? at.toPlainDate().toString() : formatInstant(at.toZonedDateTime(tzid).epochMilliseconds);
}

function wallDelta(from: string, to: string, tzid: string): Temporal.Duration {
  return wall(from, tzid).until(wall(to, tzid), { largestUnit: "days" });
}

// How far an edit moves the rest of a series. An all-day result counts days only: clock time would cross a date.
function seriesDelta(from: string, to: string, allDay: boolean, tzid: string): Temporal.Duration {
  return allDay ? Temporal.Duration.from({ days: dayShift(from, to, tzid) }) : wallDelta(from, to, tzid);
}

function shift(value: string, delta: Temporal.Duration, allDay: boolean, tzid: string): string {
  return unwall(wall(value, tzid).add(delta), allDay, tzid);
}

function withLength(start: string, like: EventContent, tzid: string): { start: string; end: string } {
  if (like.allDay) {
    const days = Temporal.PlainDate.from(like.start).until(Temporal.PlainDate.from(like.end)).days;
    return { start, end: addDays(start, days) };
  }
  const end = shift(start, wallDelta(like.start, like.end, tzid), false, tzid);
  return parseInstant(end) > parseInstant(start)
    ? { start, end }
    : { start, end: formatInstant(parseInstant(start) + parseInstant(like.end) - parseInstant(like.start)) };
}

function rotate(repeat: Repeat, days: number): Repeat {
  const turn = ((days % 7) + 7) % 7;
  if (turn === 0 || (repeat.freq !== "weekly" && repeat.freq !== "weekdays")) return repeat;
  if (repeat.freq === "weekly" && repeat.byDay === undefined) return repeat;
  const from = repeat.freq === "weekdays" ? WEEKDAYS.slice(0, 5) : (repeat.byDay ?? []);
  const byDay = from.map((day) => WEEKDAYS[(WEEKDAYS.indexOf(day) + turn) % 7] ?? day);
  return { freq: "weekly", byDay: WEEKDAYS.filter((day) => byDay.includes(day)), end: repeat.end };
}

function dayShift(from: string, to: string, tzid: string): number {
  return wall(from, tzid).toPlainDate().until(wall(to, tzid).toPlainDate()).days;
}

function settle<T extends SeriesTiming>(timing: T, repeat: Repeat): T {
  if (repeat.end.type === "until" && repeat.end.date < startDate(timing.start, timing.tzid)) {
    throw new ApiError("validation", "repeat.end.date: must not be before the start");
  }
  const settled = snapToFirst(timing);
  if (!settled) throw new ApiError("validation", "repeat: ends before it first happens");
  return settled;
}

function firstOccurrence(events: EventStore, userId: string, seriesId: number): Occurrence {
  const series = events.get(userId, seriesId);
  if (!series || !isSeries(series)) throw new Error(`Series ${seriesId} vanished inside its own transaction.`);
  const repeat = seriesRepeat(series);
  const key = nextKey(series, series.start, new Set(series.exdates)) ?? series.start;
  const exception = events.listExceptions(userId, series.id).find((row) => row.originalStart === key);
  return exception ? rowOccurrence(exception, repeat) : seriesOccurrence(series, key, repeat);
}

function rewrite(events: EventStore, userId: string, id: number, changes: Partial<EventContent>): EventRecord {
  const row = events.update(userId, id, changes);
  if (!row) throw new Error(`Event ${id} vanished inside its own transaction.`);
  return row;
}

function seriesTiming(
  content: EventContent,
  repeat: Repeat,
  anchor: string,
  tzid: string,
): EventContent & SeriesTiming {
  return settle({ ...content, tzid, rrule: repeatToRRule(repeat, anchor, tzid) }, repeat);
}

export function createEvent(ctx: ScopeContext, userId: string, input: EventInput, tzid: string): Occurrence {
  return ctx.db.transaction((): Occurrence => {
    refuseLinked(ctx.events, userId, input.calendarId);
    const content = contentOf(input);
    if (input.repeat === null) return rowOccurrence(ctx.events.create(userId, { ...content, tzid }), null);
    const timing = seriesTiming(content, input.repeat, content.start, tzid);
    const series = ctx.events.create(userId, { ...contentOf(timing), tzid, rrule: timing.rrule });
    return firstOccurrence(ctx.events, userId, series.id);
  })();
}

export function updateEvent(
  ctx: ScopeContext,
  userId: string,
  id: number,
  patch: EventPatch,
  tzid: string,
): Occurrence {
  return ctx.db.transaction((): Occurrence => {
    refuseLinkedEvent(ctx.events, userId, id, patch.changes.calendarId);
    const target = aim(ctx.events, userId, id, patch.scope, patch.occurrence);
    if (target.kind === "single") return updateSingle(ctx.events, userId, target.event, patch.changes, tzid);
    const next = apply(target.current, patch.changes, target.repeat);
    const repeatChanged =
      patch.changes.repeat !== undefined &&
      (next.repeat === null || !sameRepeat(next.repeat, target.repeat, next.start, target.series.tzid));
    switch (target.scope) {
      case "this":
        if (repeatChanged) {
          throw new ApiError("validation", "repeat: can't change for one occurrence; choose following or all");
        }
        return updateThis(ctx.events, userId, target, next);
      case "following":
        if (isFirst(target)) return updateAll(ctx.events, userId, target, next, repeatChanged);
        return updateFollowing(ctx.events, userId, target, next, repeatChanged);
      case "all":
        return updateAll(ctx.events, userId, target, next, repeatChanged);
    }
  })();
}

function updateSingle(
  events: EventStore,
  userId: string,
  event: EventRecord,
  changes: EventChanges,
  tzid: string,
): Occurrence {
  const next = apply(contentOf(event), changes, null);
  if (next.repeat === null) return rowOccurrence(rewrite(events, userId, event.id, contentOf(next)), null);
  const timing = seriesTiming(contentOf(next), next.repeat, next.start, tzid);
  rewrite(events, userId, event.id, contentOf(timing));
  events.setRrule(userId, event.id, timing.rrule, tzid);
  return firstOccurrence(events, userId, event.id);
}

function updateThis(events: EventStore, userId: string, target: Aim, next: EventInput): Occurrence {
  if (!timesChanged(target.current, next) && Object.keys(changedFields(target.current, next)).length === 0) {
    return target.exception
      ? rowOccurrence(target.exception, target.repeat)
      : seriesOccurrence(target.series, target.key, target.repeat);
  }
  const content = contentOf(next);
  const row = target.exception
    ? rewrite(events, userId, target.exception.id, content)
    : events.insertException(userId, target.series.id, target.key, content);
  if (!row) throw new Error(`Series ${target.series.id} vanished inside its own transaction.`);
  return rowOccurrence(row, target.repeat);
}

function isFirst(target: Aim): boolean {
  return previousKey(target.series, target.key, new Set(target.series.exdates)) === undefined;
}

// The reminder, if it is one an event of this kind can have. All-day and timed events share none.
function fitting(allDay: boolean, minutes: number | null): number | null {
  return minutes !== null && remindersFor(allDay).includes(minutes) ? minutes : null;
}

// A changed reminder is for events of the edited one's kind; a series of the other kind keeps its own.
function seriesReminder(series: SeriesRecord, allDay: boolean, next: EventContent, fields: Fields): number | null {
  return next.allDay === allDay && fields.reminderMinutes !== undefined
    ? fields.reminderMinutes
    : fitting(allDay, series.reminderMinutes);
}

// What an edit hands on to another exception, which is of kind `allDay` once the edit is done.
function inherited(exception: EventRecord, target: Aim, next: EventContent, fields: Fields, allDay: boolean): Fields {
  const { series, current } = target;
  const own: Fields = {};
  for (const field of FIELDS) {
    if (field !== "reminderMinutes" && fields[field] !== undefined && exception[field] === series[field])
      Object.assign(own, { [field]: fields[field] });
  }
  const switches = exception.allDay !== allDay;
  const old = switches || series.allDay === next.allDay ? series.reminderMinutes : current.reminderMinutes;
  if (fields.reminderMinutes !== undefined && allDay === next.allDay && exception.reminderMinutes === old) {
    own.reminderMinutes = fields.reminderMinutes;
  } else if (switches) {
    own.reminderMinutes = null;
  }
  return own;
}

function spreadFields(events: EventStore, userId: string, target: Aim, next: EventContent, fields: Fields): void {
  for (const exception of target.exceptions) {
    const own =
      exception.id === target.exception?.id ? fields : inherited(exception, target, next, fields, exception.allDay);
    if (Object.keys(own).length > 0) rewrite(events, userId, exception.id, own);
  }
}

function movedStart(
  series: SeriesRecord,
  key: string,
  delta: Temporal.Duration,
  repeat: Repeat,
  allDay: boolean,
): { start: string; anchor: string } {
  const tzid = series.tzid;
  if (repeat.freq !== "monthly" && repeat.freq !== "yearly") {
    const start = shift(series.start, delta, allDay, tzid);
    return { start, anchor: start };
  }
  const slot = wall(key, tzid);
  const moved = slot.add(delta);
  const first = wall(series.start, tzid).toPlainDate();
  const years = moved.year - slot.year;
  const month =
    repeat.freq === "yearly"
      ? { year: first.year + years, month: moved.month }
      : first.with({ day: 1 }).add({ months: years * 12 + moved.month - slot.month });
  // A month without the day gives its last one here, and settling goes on to the next month that has it.
  const date = Temporal.PlainDate.from({ year: month.year, month: month.month, day: moved.day });
  return {
    start: unwall(date.toPlainDateTime(moved.toPlainTime()), allDay, tzid),
    anchor: unwall(moved, allDay, tzid),
  };
}

function updateFields(events: EventStore, userId: string, target: Aim, next: EventInput, fields: Fields): void {
  if (Object.keys(fields).length === 0) return;
  const { series } = target;
  const reminderMinutes = seriesReminder(series, series.allDay, next, fields);
  rewrite(events, userId, series.id, { ...fields, reminderMinutes });
  spreadFields(events, userId, target, next, fields);
}

// A new end and nothing else about the rule: deleted days stay deleted, and so does every changed day it still has.
function updateEnd(events: EventStore, userId: string, target: Aim, next: EventInput, end: Repeat["end"]): Occurrence {
  const { series } = target;
  const timing = seriesTiming(contentOf(series), { ...target.repeat, end }, series.start, series.tzid);
  if (nextKey(timing, timing.start, new Set(series.exdates)) === undefined) {
    throw new ApiError("validation", "repeat: ends before it first happens");
  }
  const left: EventRecord[] = [];
  for (const exception of target.exceptions) {
    if (isGenerated(timing, exception.originalStart ?? "")) left.push(exception);
    else events.remove(userId, exception.id);
  }
  events.setRrule(userId, series.id, timing.rrule);
  updateFields(events, userId, { ...target, exceptions: left }, next, changedFields(target.current, next));
  return firstOccurrence(events, userId, series.id);
}

function updateAll(
  events: EventStore,
  userId: string,
  target: Aim,
  next: EventInput,
  repeatChanged: boolean,
): Occurrence {
  const { series, current } = target;
  const timeChanged = timesChanged(current, next);
  const fields = changedFields(current, next);

  if (next.repeat === null) {
    for (const exception of target.exceptions) events.remove(userId, exception.id);
    events.setExdates(userId, series.id, []);
    events.setRrule(userId, series.id, null);
    return rowOccurrence(rewrite(events, userId, series.id, contentOf(next)), null);
  }

  if (!timeChanged && !repeatChanged) {
    updateFields(events, userId, target, next, fields);
    return firstOccurrence(events, userId, series.id);
  }
  if (!timeChanged && sameButEnd(next.repeat, next.start, target.repeat, target.key, series.tzid)) {
    return updateEnd(events, userId, target, next, next.repeat.end);
  }

  const tzid = series.tzid;
  const from = current.start;
  const to = timeChanged ? next.start : from;
  const allDay = timeChanged ? next.allDay : series.allDay;
  const delta = seriesDelta(from, to, allDay, tzid);
  const { start, anchor } = repeatChanged
    ? { start: shift(series.start, delta, allDay, tzid), anchor: to }
    : movedStart(series, target.key, delta, target.repeat, allDay);
  const moved = {
    ...contentOf(series),
    ...fields,
    reminderMinutes: seriesReminder(series, allDay, next, fields),
    allDay,
    ...withLength(start, timeChanged ? next : series, tzid),
  };
  const repeat = repeatChanged ? next.repeat : rotate(target.repeat, dayShift(from, to, tzid));
  const timing = seriesTiming(moved, repeat, anchor, tzid);

  for (const exception of target.exceptions) events.remove(userId, exception.id);
  events.setExdates(userId, series.id, []);
  rewrite(events, userId, series.id, contentOf(timing));
  events.setRrule(userId, series.id, timing.rrule);
  return firstOccurrence(events, userId, series.id);
}

function endBefore(series: SeriesRecord, repeat: Repeat, key: string): { repeat: Repeat; before: number } {
  if (repeat.end.type === "count") {
    const before = countBefore(series, key);
    return { repeat: { ...repeat, end: { type: "count", count: before } }, before };
  }
  return { repeat: { ...repeat, end: { type: "until", date: addDays(startDate(key, series.tzid), -1) } }, before: 0 };
}

function cutSeries(events: EventStore, userId: string, target: Aim): number {
  const { series, key } = target;
  const { repeat, before } = endBefore(series, target.repeat, key);
  events.setRrule(userId, series.id, repeatToRRule(repeat, series.start, series.tzid));
  events.setExdates(
    userId,
    series.id,
    series.exdates.filter((date) => date < key),
  );
  return before;
}

function updateFollowing(
  events: EventStore,
  userId: string,
  target: Aim,
  next: EventInput,
  repeatChanged: boolean,
): Occurrence {
  const { series, key, current } = target;
  const tzid = series.tzid;
  const timeChanged = timesChanged(current, next);
  const fields = changedFields(current, next);
  const after = target.exceptions.filter((exception) => (exception.originalStart ?? "") >= key);
  const before = cutSeries(events, userId, target);

  if (next.repeat === null) {
    for (const exception of after) events.remove(userId, exception.id);
    return rowOccurrence(events.create(userId, { ...contentOf(next), tzid }), null);
  }

  const from = current.start;
  const to = timeChanged ? next.start : from;
  const slot = { ...contentOf(series), start: key, end: occurrenceEnd(series, key) };
  const allDay = timeChanged ? next.allDay : series.allDay;
  const delta = seriesDelta(from, to, allDay, tzid);
  const times = !timeChanged
    ? {}
    : from === key
      ? withTimes(next)
      : { allDay, ...withLength(shift(key, delta, allDay, tzid), next, tzid) };
  const content = {
    ...slot,
    ...fields,
    ...times,
    reminderMinutes: seriesReminder(series, timeChanged ? next.allDay : series.allDay, next, fields),
  };
  const end = target.repeat.end;
  const rest: Repeat["end"] = end.type === "count" ? { type: "count", count: end.count - before } : end;
  const repeat = repeatChanged ? next.repeat : { ...rotate(target.repeat, dayShift(from, to, tzid)), end: rest };
  const timing = seriesTiming(content, repeat, repeatChanged ? to : content.start, tzid);
  const created = events.create(userId, { ...contentOf(timing), tzid, rrule: timing.rrule });

  const rekey = (old: string) => shift(old, delta, timing.allDay, tzid);
  const fits = (moved: string) => moved >= timing.start && isGenerated(timing, moved);
  const exdates = series.exdates
    .filter((date) => date >= key)
    .map(rekey)
    .filter(fits);
  if (exdates.length > 0) events.setExdates(userId, created.id, exdates);
  for (const exception of after) {
    const original = exception.originalStart ?? key;
    const moved = rekey(original);
    if (!fits(moved)) {
      events.remove(userId, exception.id);
      continue;
    }
    events.moveException(userId, exception.id, created.id, moved);
    if (exception.id === target.exception?.id) {
      rewrite(events, userId, exception.id, contentOf(next));
      continue;
    }
    const atSlot =
      exception.allDay === series.allDay &&
      exception.start === original &&
      exception.end === occurrenceEnd(series, original);
    const kind = atSlot ? timing.allDay : exception.allDay;
    const own: Partial<EventContent> = inherited(exception, target, next, fields, kind);
    if (atSlot) Object.assign(own, { allDay: timing.allDay, start: moved, end: occurrenceEnd(timing, moved) });
    if (Object.keys(own).length > 0) rewrite(events, userId, exception.id, own);
  }
  return firstOccurrence(events, userId, created.id);
}

export function deleteEvent(ctx: ScopeContext, userId: string, id: number, query: EventDeleteQuery): void {
  ctx.db.transaction((): void => {
    refuseLinkedEvent(ctx.events, userId, id);
    const target = aim(ctx.events, userId, id, query.scope, query.occurrence);
    if (target.kind === "single") {
      ctx.events.remove(userId, target.event.id);
      return;
    }
    const { series, key } = target;
    if (target.scope === "all" || (target.scope === "following" && isFirst(target))) {
      ctx.events.remove(userId, series.id);
      return;
    }
    if (target.scope === "this") {
      if (target.exception) ctx.events.remove(userId, target.exception.id);
      const exdates = [...series.exdates, key];
      if (nextKey(series, series.start, new Set(exdates)) === undefined) ctx.events.remove(userId, series.id);
      else ctx.events.setExdates(userId, series.id, exdates);
      return;
    }
    for (const exception of target.exceptions) {
      if ((exception.originalStart ?? "") >= key) ctx.events.remove(userId, exception.id);
    }
    cutSeries(ctx.events, userId, target);
  })();
}

export function removeCalendar(
  ctx: ScopeContext & { calendars: { remove(userId: string, id: number): boolean } },
  userId: string,
  calendarId: number,
): boolean {
  return ctx.db.transaction((): boolean => {
    for (const id of ctx.events.releaseCalendar(userId, calendarId)) {
      const series = ctx.events.get(userId, id);
      if (series && isSeries(series) && nextKey(series, series.start, new Set(series.exdates)) === undefined) {
        ctx.events.remove(userId, id);
      }
    }
    return ctx.calendars.remove(userId, calendarId);
  })();
}
