import { Temporal } from "temporal-polyfill";
import { formatDate, monthShort, weekdayName, zonedOf } from "../dates";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

export function relativeTime(createdAt: string, now: number, timeZone: string): string {
  const then = zonedOf(createdAt, timeZone);
  const ago = now - then.epochMilliseconds;
  if (ago < MINUTE_MS) return "Just now";
  if (ago < HOUR_MS) return `${Math.floor(ago / MINUTE_MS)} min ago`;
  const today = Temporal.Instant.fromEpochMilliseconds(now).toZonedDateTimeISO(timeZone).toPlainDate();
  const day = then.toPlainDate();
  const days = day.until(today, { largestUnit: "days" }).days;
  if (days <= 0) return `${Math.floor(ago / HOUR_MS)} h ago`;
  if (days === 1) return "Yesterday";
  if (days < 7) return weekdayName(day.dayOfWeek);
  if (day.year === today.year) return `${day.day} ${monthShort(day.month)}`;
  return formatDate(day);
}
