import type { Db } from "../../db/open.js";

export interface SentLog {
  claim(eventId: number, occurrenceStart: string, at: number, record?: () => void): boolean;
  prune(before: number): number;
}

export function createSentLog(db: Db): SentLog {
  const insert = db.prepare<[number, string, number]>(
    "INSERT OR IGNORE INTO reminders_sent (event_id, occurrence_start, sent_at) VALUES (?, ?, ?)",
  );
  const drop = db.prepare<[number]>("DELETE FROM reminders_sent WHERE sent_at < ?");
  const claim = db.transaction((eventId: number, occurrenceStart: string, at: number, record?: () => void) => {
    if (insert.run(eventId, occurrenceStart, at).changes === 0) return false;
    record?.();
    return true;
  });
  return {
    claim: (eventId, occurrenceStart, at, record) => claim(eventId, occurrenceStart, at, record),
    prune: (before) => drop.run(before).changes,
  };
}
