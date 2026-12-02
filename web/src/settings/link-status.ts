import { LINK_ERROR_MESSAGES, type Link } from "@almanac/shared";
import { Temporal, formatTime, monthShort, zonedOf } from "../dates";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

export function syncedText(syncedAt: string | null, now: number, timeZone: string): string {
  if (syncedAt === null) return "Not synced yet";
  const then = zonedOf(syncedAt, timeZone);
  const ago = now - then.epochMilliseconds;
  if (ago < MINUTE_MS) return "Synced just now";
  if (ago < HOUR_MS) {
    const minutes = Math.floor(ago / MINUTE_MS);
    return `Synced ${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;
  }
  const today = Temporal.Instant.fromEpochMilliseconds(now).toZonedDateTimeISO(timeZone).toPlainDate();
  const day = then.toPlainDate();
  if (day.equals(today)) return `Synced at ${formatTime(then)}`;
  const date = `${day.day} ${monthShort(day.month)}`;
  return `Synced on ${day.year === today.year ? date : `${date} ${day.year}`}`;
}

export function statusText(link: Pick<Link, "lastError" | "lastSyncedAt">, now: number, timeZone: string): string {
  if (link.lastError === null) return syncedText(link.lastSyncedAt, now, timeZone);
  const message = LINK_ERROR_MESSAGES[link.lastError];
  return link.lastSyncedAt === null ? message : `${message} ${syncedText(link.lastSyncedAt, now, timeZone)}.`;
}
