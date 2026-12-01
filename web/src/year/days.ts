import { compareOccurrences, type Calendar, type Occurrence } from "@almanac/shared";
import { Temporal, dateKey, formatTime, zonedOf, type DateSpan } from "../dates";

export function shownOccurrences(occurrences: readonly Occurrence[], calendars: readonly Calendar[]): Occurrence[] {
  const shown = new Set(calendars.filter((calendar) => calendar.visible).map((calendar) => calendar.id));
  return occurrences.filter((occurrence) => shown.has(occurrence.calendarId));
}

export function coveredSpan(
  occurrence: Pick<Occurrence, "allDay" | "start" | "end">,
  timeZone: string,
): { first: Temporal.PlainDate; last: Temporal.PlainDate } {
  if (occurrence.allDay) {
    const first = Temporal.PlainDate.from(occurrence.start);
    const last = Temporal.PlainDate.from(occurrence.end).subtract({ days: 1 });
    return { first, last: Temporal.PlainDate.compare(last, first) < 0 ? first : last };
  }
  const start = zonedOf(occurrence.start, timeZone);
  const end = zonedOf(occurrence.end, timeZone);
  const first = start.toPlainDate();
  const last = end.subtract({ nanoseconds: 1 }).toPlainDate();
  return { first, last: Temporal.PlainDate.compare(last, first) < 0 ? first : last };
}

export function isOnDay(
  occurrence: Pick<Occurrence, "allDay" | "start" | "end">,
  date: Temporal.PlainDate,
  timeZone: string,
): boolean {
  const { first, last } = coveredSpan(occurrence, timeZone);
  return Temporal.PlainDate.compare(first, date) <= 0 && Temporal.PlainDate.compare(date, last) <= 0;
}

export function markedDays(
  occurrences: readonly Occurrence[],
  calendars: readonly Calendar[],
  timeZone: string,
  span: DateSpan,
): Set<string> {
  const marked = new Set<string>();
  const lastShown = span.end.subtract({ days: 1 });
  for (const occurrence of shownOccurrences(occurrences, calendars)) {
    const { first, last } = coveredSpan(occurrence, timeZone);
    let day = Temporal.PlainDate.compare(first, span.start) < 0 ? span.start : first;
    const stop = Temporal.PlainDate.compare(last, lastShown) > 0 ? lastShown : last;
    for (; Temporal.PlainDate.compare(day, stop) <= 0; day = day.add({ days: 1 })) marked.add(dateKey(day));
  }
  return marked;
}

export function occurrencesOn(
  date: Temporal.PlainDate,
  occurrences: readonly Occurrence[],
  calendars: readonly Calendar[],
  timeZone: string,
): Occurrence[] {
  return shownOccurrences(occurrences, calendars)
    .filter((occurrence) => isOnDay(occurrence, date, timeZone))
    .sort(compareOccurrences(timeZone));
}

export function timeLabel(occurrence: Pick<Occurrence, "allDay" | "start">, timeZone: string): string {
  return occurrence.allDay ? "All day" : formatTime(zonedOf(occurrence.start, timeZone));
}
