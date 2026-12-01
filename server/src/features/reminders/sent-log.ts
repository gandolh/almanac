import type { Db } from "../../db/open.js";

export interface SentLog {
  claim(eventId: number, occurrenceStart: string, at: number): boolean;
  prune(before: number): number;
}

export function createSentLog(db: Db): SentLog {
  const insert = db.prepare<[number, string, number]>(
    "INSERT OR IGNORE INTO reminders_sent (event_id, occurrence_start, sent_at) VALUES (?, ?, ?)",
  );
  const drop = db.prepare<[number]>("DELETE FROM reminders_sent WHERE sent_at < ?");
  return {
    claim: (eventId, occurrenceStart, at) => insert.run(eventId, occurrenceStart, at).changes > 0,
    prune: (before) => drop.run(before).changes,
  };
}
