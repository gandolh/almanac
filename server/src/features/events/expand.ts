import {
  DAY_MS,
  addDays,
  eventOccurrenceId,
  formatInstant,
  parseInstant,
  rruleToRepeat,
  seriesOccurrenceId,
  type Occurrence,
  type Repeat,
} from "@almanac/shared";
import { RRuleTemporal } from "rrule-temporal";
import { Temporal } from "temporal-polyfill";
import type { EventContent, EventRange, EventRecord, EventStore } from "./store.js";

export const MAX_OCCURRENCES_PER_SERIES = 1000;

export interface SeriesTiming {
  allDay: boolean;
  start: string;
  end: string;
  tzid: string;
  rrule: string;
}

export type SeriesRecord = EventRecord & { rrule: string };

export function isSeries(event: EventRecord): event is SeriesRecord {
  return event.rrule !== null;
}

type Zoned = Temporal.ZonedDateTime;
type Rule = RRuleTemporal<Zoned>;

export function keyToZoned(key: string, timing: Pick<SeriesTiming, "allDay" | "tzid">): Zoned {
  return timing.allDay
    ? Temporal.PlainDate.from(key).toZonedDateTime("UTC")
    : Temporal.Instant.fromEpochMilliseconds(parseInstant(key)).toZonedDateTimeISO(timing.tzid);
}

export function zonedToKey(at: Zoned, allDay: boolean): string {
  return allDay ? at.toPlainDate().toString() : formatInstant(at.epochMilliseconds);
}

const rules = new Map<string, Rule>();

export function ruleOf(timing: SeriesTiming): Rule {
  const id = `${timing.allDay ? "date" : timing.tzid}|${timing.start}|${timing.rrule}`;
  let rule = rules.get(id);
  if (rule === undefined) {
    rule = new RRuleTemporal({
      temporal: Temporal,
      rruleString: timing.rrule,
      dtstart: keyToZoned(timing.start, timing),
    });
    if (rules.size >= 500) rules.clear();
    rules.set(id, rule);
  }
  return rule;
}

function dayCount(timing: Pick<SeriesTiming, "start" | "end">): number {
  return Temporal.PlainDate.from(timing.start).until(Temporal.PlainDate.from(timing.end)).days;
}

function wallDuration(timing: Pick<SeriesTiming, "start" | "end" | "tzid">): Temporal.Duration {
  const start = keyToZoned(timing.start, { allDay: false, tzid: timing.tzid }).toPlainDateTime();
  const end = keyToZoned(timing.end, { allDay: false, tzid: timing.tzid }).toPlainDateTime();
  return start.until(end, { largestUnit: "days" });
}

export function occurrenceEnd(timing: SeriesTiming, key: string): string {
  if (timing.allDay) return addDays(key, dayCount(timing));
  const start = keyToZoned(key, timing);
  const end = start.toPlainDateTime().add(wallDuration(timing)).toZonedDateTime(timing.tzid);
  const exact = parseInstant(timing.end) - parseInstant(timing.start);
  return formatInstant(
    end.epochMilliseconds > start.epochMilliseconds ? end.epochMilliseconds : start.epochMilliseconds + exact,
  );
}

export function isGenerated(timing: SeriesTiming, key: string): boolean {
  return ruleOf(timing).matches(keyToZoned(key, timing));
}

export function nextKey(
  timing: SeriesTiming,
  from: string,
  excluded: ReadonlySet<string> = new Set(),
): string | undefined {
  const rule = ruleOf(timing);
  let at = rule.next(keyToZoned(from, timing), true);
  for (let skipped = 0; at !== null && skipped <= excluded.size; skipped++) {
    const key = zonedToKey(at, timing.allDay);
    if (!excluded.has(key)) return key;
    at = rule.next(at, false);
  }
  return undefined;
}

export function previousKey(
  timing: SeriesTiming,
  before: string,
  excluded: ReadonlySet<string> = new Set(),
): string | undefined {
  const rule = ruleOf(timing);
  let at = rule.previous(keyToZoned(before, timing), false);
  for (let skipped = 0; at !== null && skipped <= excluded.size; skipped++) {
    const key = zonedToKey(at, timing.allDay);
    if (!excluded.has(key)) return key;
    at = rule.previous(at, false);
  }
  return undefined;
}

export function countBefore(timing: SeriesTiming, key: string): number {
  const rule = ruleOf(timing);
  const before = keyToZoned(key, timing);
  let count = 0;
  rule.all((at) => {
    if (Temporal.ZonedDateTime.compare(at, before) >= 0) return false;
    count++;
    return true;
  });
  return count;
}

export function snapToFirst<T extends SeriesTiming>(timing: T): T | undefined {
  const first = nextKey(timing, timing.start);
  if (first === undefined) return undefined;
  if (first === timing.start) return timing;
  return { ...timing, start: first, end: occurrenceEnd(timing, first) };
}

export function seriesRepeat(series: SeriesRecord): Repeat {
  return rruleToRepeat(series.rrule, series.start, series.tzid);
}

export function rowOccurrence(event: EventRecord, repeat: Repeat | null): Occurrence {
  return {
    id: eventOccurrenceId(event.id),
    eventId: event.id,
    seriesId: event.seriesId,
    originalStart: event.originalStart,
    calendarId: event.calendarId,
    title: event.title,
    location: event.location,
    notes: event.notes,
    allDay: event.allDay,
    start: event.start,
    end: event.end,
    repeat,
    reminderMinutes: event.reminderMinutes,
  };
}

export function seriesOccurrence(series: SeriesRecord, key: string, repeat: Repeat = seriesRepeat(series)): Occurrence {
  return {
    id: seriesOccurrenceId(series.id, key),
    eventId: series.id,
    seriesId: series.id,
    originalStart: key,
    calendarId: series.calendarId,
    title: series.title,
    location: series.location,
    notes: series.notes,
    allDay: series.allDay,
    start: key,
    end: occurrenceEnd(series, key),
    repeat,
    reminderMinutes: series.reminderMinutes,
  };
}

export function excludedKeys(
  series: SeriesRecord,
  exceptions: readonly Pick<EventRecord, "originalStart">[],
): Set<string> {
  const keys = new Set(series.exdates);
  for (const exception of exceptions) if (exception.originalStart !== null) keys.add(exception.originalStart);
  return keys;
}

function utcMidnight(date: string): number {
  return Temporal.PlainDate.from(date).toZonedDateTime("UTC").epochMilliseconds;
}

export function expandSeries(
  series: SeriesRecord,
  exceptions: readonly EventRecord[],
  range: EventRange,
): Occurrence[] {
  const excluded = excludedKeys(series, exceptions);
  const repeat = seriesRepeat(series);
  const rule = ruleOf(series);
  const found: Occurrence[] = [];

  if (series.allDay) {
    const days = dayCount(series);
    const starts = rule.between(
      new Date(utcMidnight(addDays(range.dates.start, -days))),
      new Date(utcMidnight(range.dates.end)),
      true,
    );
    for (const at of starts) {
      const key = zonedToKey(at, true);
      if (key >= range.dates.end || addDays(key, days) <= range.dates.start || excluded.has(key)) continue;
      found.push(seriesOccurrence(series, key, repeat));
      if (found.length >= MAX_OCCURRENCES_PER_SERIES) break;
    }
    return found;
  }

  const reach = parseInstant(series.end) - parseInstant(series.start) + DAY_MS;
  for (const at of rule.between(new Date(range.from - reach), new Date(range.to), true)) {
    if (at.epochMilliseconds >= range.to) continue;
    const key = zonedToKey(at, false);
    if (excluded.has(key)) continue;
    const occurrence = seriesOccurrence(series, key, repeat);
    if (parseInstant(occurrence.end) <= range.from) continue;
    found.push(occurrence);
    if (found.length >= MAX_OCCURRENCES_PER_SERIES) break;
  }
  return found;
}

export function searchOccurrence(
  series: SeriesRecord,
  exceptions: readonly EventRecord[],
  now: number,
  today: string,
): Occurrence | undefined {
  const excluded = excludedKeys(series, exceptions);
  const repeat = seriesRepeat(series);
  if (series.allDay) {
    const next = nextKey(series, addDays(today, 1 - dayCount(series)), excluded);
    const key = next ?? previousKey(series, addDays(today, 1 - dayCount(series)), excluded);
    return key === undefined ? undefined : seriesOccurrence(series, key, repeat);
  }
  const rule = ruleOf(series);
  const reach = parseInstant(series.end) - parseInstant(series.start) + DAY_MS;
  let at = rule.next(new Date(now - reach), true);
  for (let passed = 0; at !== null && passed <= excluded.size + 3; passed++) {
    const key = zonedToKey(at, false);
    if (!excluded.has(key) && parseInstant(occurrenceEnd(series, key)) > now)
      return seriesOccurrence(series, key, repeat);
    at = rule.next(at, false);
  }
  const key =
    at === null ? previousKey(series, formatInstant(now), excluded) : nextKey(series, formatInstant(now), excluded);
  return key === undefined ? undefined : seriesOccurrence(series, key, repeat);
}

export function contentOf(event: EventContent): EventContent {
  const { calendarId, title, location, notes, allDay, start, end, reminderMinutes } = event;
  return { calendarId, title, location, notes, allDay, start, end, reminderMinutes };
}

export function seriesRepeats(events: EventStore, userId: string): (seriesId: number) => Repeat | null {
  const known = new Map<number, Repeat | null>();
  return (seriesId) => {
    let repeat = known.get(seriesId);
    if (repeat === undefined) {
      const series = events.get(userId, seriesId);
      repeat = series && isSeries(series) ? seriesRepeat(series) : null;
      known.set(seriesId, repeat);
    }
    return repeat;
  };
}
