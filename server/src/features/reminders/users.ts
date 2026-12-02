import type { Db } from "../../db/open.js";

export interface ReminderUsers {
  list(): string[];
}

export function createReminderUsers(db: Db): ReminderUsers {
  const users = db.prepare<[], { userId: string }>(
    "SELECT DISTINCT user_id AS userId FROM events WHERE reminder_minutes IS NOT NULL ORDER BY user_id",
  );
  return { list: () => users.all().map((row) => row.userId) };
}
