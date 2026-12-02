import type { EventContent, EventStore, SourcedRecord } from "../events/index.js";
import type { LinkedRow } from "./expand.js";

const CONTENT = ["title", "location", "notes", "allDay", "start", "end"] as const;

function keyOf(uid: string, recurrenceId: string | null): string {
  return `${uid}\n${recurrenceId ?? ""}`;
}

function contentOf(row: LinkedRow, calendarId: number): EventContent {
  const { title, location, notes, allDay, start, end } = row;
  return { calendarId, title, location, notes, allDay, start, end, reminderMinutes: null };
}

function differs(current: SourcedRecord, row: LinkedRow): boolean {
  return current.reminderMinutes !== null || CONTENT.some((field) => current[field] !== row[field]);
}

export function writeRows(events: EventStore, userId: string, calendarId: number, rows: readonly LinkedRow[]): void {
  const existing = new Map<string, SourcedRecord>();
  for (const record of events.listSourced(userId, calendarId)) {
    if (record.source !== null) existing.set(keyOf(record.source.uid, record.source.recurrenceId), record);
  }
  for (const row of rows) {
    const key = keyOf(row.uid, row.recurrenceId);
    const current = existing.get(key);
    existing.delete(key);
    if (current === undefined) {
      const source = { uid: row.uid, recurrenceId: row.recurrenceId };
      events.create(userId, { ...contentOf(row, calendarId), tzid: row.tzid, source });
      continue;
    }
    if (differs(current, row)) events.update(userId, current.id, contentOf(row, calendarId));
    if (current.tzid !== row.tzid) events.setRrule(userId, current.id, null, row.tzid);
  }
  for (const gone of existing.values()) events.remove(userId, gone.id);
}
