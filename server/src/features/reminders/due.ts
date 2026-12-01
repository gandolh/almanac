import { DAY_MS, addDays, dateInZone, parseInstant, type Occurrence } from "@almanac/shared";
import { Temporal } from "temporal-polyfill";
import { expandSeries, isSeries, rowOccurrence } from "../events/index.js";
import type { EventRange, EventStore } from "../events/index.js";

export interface Window {
  from: number;
  to: number;
}

export interface DueReminder {
  occurrence: Occurrence;
  dueAt: number;
}

export function dueAt(
  occurrence: Pick<Occurrence, "allDay" | "start" | "reminderMinutes">,
  timeZone: string,
): number | null {
  const minutes = occurrence.reminderMinutes;
  if (minutes === null) return null;
  if (!occurrence.allDay) return parseInstant(occurrence.start) - minutes * 60_000;
  return Temporal.PlainDate.from(occurrence.start)
    .toPlainDateTime()
    .subtract({ minutes })
    .toZonedDateTime(timeZone, { disambiguation: "compatible" }).epochMilliseconds;
}

const HOUR_MS = 3_600_000;

export function lookahead(window: Window, timeZone: string): EventRange {
  return {
    from: window.from,
    to: window.to + DAY_MS + 1,
    dates: {
      start: dateInZone(window.from - 10 * HOUR_MS, timeZone),
      end: addDays(dateInZone(window.to + 16 * HOUR_MS, timeZone), 1),
    },
  };
}

export interface FindLog {
  warn(details: object, message: string): void;
}

export function findDue(
  events: EventStore,
  userId: string,
  timeZone: string,
  window: Window,
  log?: FindLog,
): DueReminder[] {
  const range = lookahead(window, timeZone);
  const candidates: Occurrence[] = events
    .listInRange(userId, range)
    .filter((row) => row.reminderMinutes !== null)
    .map((row) => rowOccurrence(row, null));
  for (const series of events.listSeries(userId, range)) {
    if (!isSeries(series) || series.reminderMinutes === null) continue;
    try {
      candidates.push(...expandSeries(series, events.listExceptions(userId, series.id), range));
    } catch (error) {
      log?.warn({ userId, seriesId: series.id, err: error }, "a repeating event did not expand for reminders; skipped");
    }
  }
  const due: DueReminder[] = [];
  for (const occurrence of candidates) {
    const at = dueAt(occurrence, timeZone);
    if (at !== null && at > window.from && at <= window.to) due.push({ occurrence, dueAt: at });
  }
  return due.sort((a, b) => a.dueAt - b.dueAt || a.occurrence.id.localeCompare(b.occurrence.id));
}
