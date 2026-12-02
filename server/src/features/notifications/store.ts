import {
  NOTIFICATIONS_KEPT_PER_USER,
  NOTIFICATIONS_LISTED,
  type Notification,
  type NotificationKind,
} from "@almanac/shared";
import type { Db } from "../../db/open.js";

export interface NewNotification {
  kind: NotificationKind;
  title: string;
  body: string;
  url: string;
  eventId: number | null;
  createdAt: number;
}

export interface NotificationStore {
  add(userId: string, notification: NewNotification): number;
  list(userId: string, limit?: number): Notification[];
  unread(userId: string): number;
  markRead(userId: string, ids: readonly number[], at: number): boolean;
  markAllRead(userId: string, at: number): number;
  remove(userId: string, id: number): boolean;
  clear(userId: string): number;
  prune(before: number): number;
}

interface Row {
  id: number;
  kind: NotificationKind;
  title: string;
  body: string;
  url: string;
  createdAt: number;
  readAt: number | null;
}

function toNotification(row: Row): Notification {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    url: row.url,
    createdAt: new Date(row.createdAt).toISOString(),
    read: row.readAt !== null,
  };
}

export function createNotificationStore(db: Db, keepPerUser = NOTIFICATIONS_KEPT_PER_USER): NotificationStore {
  const insertRow = db.prepare<[Record<string, unknown>]>(`
    INSERT INTO notifications (user_id, kind, title, body, url, event_id, created_at)
    VALUES (@userId, @kind, @title, @body, @url, @eventId, @createdAt)`);
  const trimRows = db.prepare<[string, string, number]>(`
    DELETE FROM notifications WHERE user_id = ? AND id NOT IN (
      SELECT id FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ?)`);
  const listRows = db.prepare<[string, number], Row>(`
    SELECT id, kind, title, body, url, created_at AS createdAt, read_at AS readAt
    FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ?`);
  const countUnread = db.prepare<[string], { n: number }>(
    "SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL",
  );
  const ownRow = db.prepare<[string, number], { id: number }>(
    "SELECT id FROM notifications WHERE user_id = ? AND id = ?",
  );
  const readRow = db.prepare<[number, string, number]>(
    "UPDATE notifications SET read_at = ? WHERE user_id = ? AND id = ? AND read_at IS NULL",
  );
  const readAll = db.prepare<[number, string]>(
    "UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL",
  );
  const deleteRow = db.prepare<[string, number]>("DELETE FROM notifications WHERE user_id = ? AND id = ?");
  const deleteAll = db.prepare<[string]>("DELETE FROM notifications WHERE user_id = ?");
  const deleteOld = db.prepare<[number]>("DELETE FROM notifications WHERE created_at < ?");

  const add = db.transaction((userId: string, notification: NewNotification): number => {
    const id = Number(insertRow.run({ userId, ...notification }).lastInsertRowid);
    trimRows.run(userId, userId, keepPerUser);
    return id;
  });

  const markRead = db.transaction((userId: string, ids: readonly number[], at: number): boolean => {
    const unique = [...new Set(ids)];
    if (!unique.every((id) => ownRow.get(userId, id) !== undefined)) return false;
    for (const id of unique) readRow.run(at, userId, id);
    return true;
  });

  return {
    add: (userId, notification) => add(userId, notification),
    list: (userId, limit = NOTIFICATIONS_LISTED) => listRows.all(userId, limit).map(toNotification),
    unread: (userId) => countUnread.get(userId)?.n ?? 0,
    markRead: (userId, ids, at) => markRead(userId, ids, at),
    markAllRead: (userId, at) => readAll.run(at, userId).changes,
    remove: (userId, id) => deleteRow.run(userId, id).changes > 0,
    clear: (userId) => deleteAll.run(userId).changes,
    prune: (before) => deleteOld.run(before).changes,
  };
}
