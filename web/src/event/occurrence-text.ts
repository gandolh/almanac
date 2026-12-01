import type { Occurrence } from "@almanac/shared";
import { RANGE_DASH, Temporal, formatDayLong, formatTime, zonedOf } from "../dates";

const DOT = " · ";

export function whenText(occurrence: Pick<Occurrence, "allDay" | "start" | "end">, timeZone: string): string {
  if (occurrence.allDay) {
    const first = Temporal.PlainDate.from(occurrence.start);
    const last = Temporal.PlainDate.from(occurrence.end).subtract({ days: 1 });
    if (Temporal.PlainDate.compare(last, first) <= 0) return `${formatDayLong(first)}${DOT}All day`;
    return `${formatDayLong(first)}${RANGE_DASH}${formatDayLong(last)}`;
  }
  const start = zonedOf(occurrence.start, timeZone);
  const end = zonedOf(occurrence.end, timeZone);
  const startDay = start.toPlainDate();
  const endDay = end.toPlainDate();
  const endsAtNextMidnight =
    Temporal.PlainDate.compare(endDay, startDay.add({ days: 1 })) === 0 && end.hour === 0 && end.minute === 0;
  if (Temporal.PlainDate.compare(startDay, endDay) === 0 || endsAtNextMidnight) {
    return `${formatDayLong(startDay)}${DOT}${formatTime(start)}${RANGE_DASH}${formatTime(end)}`;
  }
  return `${formatDayLong(startDay)}, ${formatTime(start)}${RANGE_DASH}${formatDayLong(endDay)}, ${formatTime(end)}`;
}

export function whenLines(
  occurrence: Pick<Occurrence, "allDay" | "start" | "end">,
  timeZone: string,
): { date: string; time: string | null } {
  const text = whenText(occurrence, timeZone);
  const at = text.indexOf(DOT);
  if (at < 0) return { date: text, time: null };
  return { date: text.slice(0, at), time: text.slice(at + DOT.length) };
}
