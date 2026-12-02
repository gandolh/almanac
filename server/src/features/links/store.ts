import { LINK_SYNC_INTERVAL_MS, LINK_SYNC_NOW_GAP_MS, type CalendarColor, type LinkErrorCode } from "@almanac/shared";
import type { Db } from "../../db/open.js";

export interface LinkRecord {
  calendarId: number;
  userId: string;
  url: string;
  contentHash: string | null;
  windowFrom: string;
  nextSyncAt: number;
  lastSyncedAt: number | null;
  lastError: LinkErrorCode | null;
  lastErrorAt: number | null;
  createdAt: string;
}

export interface LinkView extends LinkRecord {
  name: string;
  color: CalendarColor;
  eventCount: number;
}

type NewLink = Omit<LinkRecord, "lastError" | "lastErrorAt">;

interface SyncedLink {
  contentHash: string;
  windowFrom: string;
  at: number;
}

type NowClaim = { claimed: LinkRecord } | { tooSoon: true } | undefined;

export interface LinkStore {
  get(userId: string, calendarId: number): LinkRecord | undefined;
  find(calendarId: number): LinkRecord | undefined;
  findByUrl(userId: string, url: string): LinkRecord | undefined;
  count(userId: string): number;
  list(userId: string): LinkView[];
  view(userId: string, calendarId: number): LinkView | undefined;
  insert(link: NewLink): void;
  setAddress(calendarId: number, url: string, nextSyncAt: number): void;
  synced(calendarId: number, url: string, result: SyncedLink): boolean;
  failed(calendarId: number, url: string, code: LinkErrorCode, at: number): boolean;
  claimDue(now: number, limit: number): LinkRecord[];
  claimNow(userId: string, calendarId: number, now: number): NowClaim;
}

const COLUMNS = `
  calendar_links.calendar_id AS calendarId, calendar_links.user_id AS userId, url, content_hash AS contentHash,
  window_from AS windowFrom, next_sync_at AS nextSyncAt, last_synced_at AS lastSyncedAt, last_error AS lastError,
  last_error_at AS lastErrorAt, calendar_links.created_at AS createdAt`;

const SELECT = `SELECT ${COLUMNS} FROM calendar_links`;

const SELECT_VIEW = `
  SELECT ${COLUMNS}, calendars.name AS name, calendars.color AS color,
         (SELECT COUNT(*) FROM events WHERE events.calendar_id = calendar_links.calendar_id) AS eventCount
  FROM calendar_links JOIN calendars ON calendars.id = calendar_links.calendar_id`;

export function createLinkStore(db: Db): LinkStore {
  const getRow = db.prepare<[string, number], LinkRecord>(
    `${SELECT} WHERE calendar_links.user_id = ? AND calendar_id = ?`,
  );
  const findRow = db.prepare<[number], LinkRecord>(`${SELECT} WHERE calendar_id = ?`);
  const urlRow = db.prepare<[string, string], LinkRecord>(`${SELECT} WHERE calendar_links.user_id = ? AND url = ?`);
  const countRows = db.prepare<[string], { count: number }>(
    "SELECT COUNT(*) AS count FROM calendar_links WHERE user_id = ?",
  );
  const listRows = db.prepare<[string], LinkView>(
    `${SELECT_VIEW} WHERE calendar_links.user_id = ? ORDER BY calendars.position, calendars.id`,
  );
  const viewRow = db.prepare<[string, number], LinkView>(
    `${SELECT_VIEW} WHERE calendar_links.user_id = ? AND calendar_links.calendar_id = ?`,
  );
  const insertRow = db.prepare<[NewLink]>(`
    INSERT INTO calendar_links (calendar_id, user_id, url, content_hash, window_from, next_sync_at, last_synced_at,
                                created_at)
    VALUES (@calendarId, @userId, @url, @contentHash, @windowFrom, @nextSyncAt, @lastSyncedAt, @createdAt)`);
  const addressRow = db.prepare<[string, number, number]>(
    "UPDATE calendar_links SET url = ?, next_sync_at = ? WHERE calendar_id = ?",
  );
  const syncedRow = db.prepare<[string, string, number, number, string]>(`
    UPDATE calendar_links
    SET content_hash = ?, window_from = ?, last_synced_at = ?, last_error = NULL, last_error_at = NULL
    WHERE calendar_id = ? AND url = ?`);
  const failedRow = db.prepare<[LinkErrorCode, number, number, string]>(
    "UPDATE calendar_links SET last_error = ?, last_error_at = ? WHERE calendar_id = ? AND url = ?",
  );
  const dueRows = db.prepare<[number, number], LinkRecord>(
    `${SELECT} WHERE next_sync_at <= ? ORDER BY next_sync_at, calendar_id LIMIT ?`,
  );
  const claimRow = db.prepare<[number, number]>("UPDATE calendar_links SET next_sync_at = ? WHERE calendar_id = ?");

  const claimDue = db.transaction((now: number, limit: number): LinkRecord[] => {
    const due = dueRows.all(now, limit);
    for (const link of due) claimRow.run(now + LINK_SYNC_INTERVAL_MS, link.calendarId);
    return due;
  });

  const claimNow = db.transaction((userId: string, calendarId: number, now: number): NowClaim => {
    const link = getRow.get(userId, calendarId);
    if (!link) return undefined;
    const lastAttempt = link.nextSyncAt - LINK_SYNC_INTERVAL_MS;
    if (now - lastAttempt < LINK_SYNC_NOW_GAP_MS) return { tooSoon: true };
    claimRow.run(now + LINK_SYNC_INTERVAL_MS, calendarId);
    return { claimed: link };
  });

  return {
    get: (userId, calendarId) => getRow.get(userId, calendarId),
    find: (calendarId) => findRow.get(calendarId),
    findByUrl: (userId, url) => urlRow.get(userId, url),
    count: (userId) => countRows.get(userId)?.count ?? 0,
    list: (userId) => listRows.all(userId),
    view: (userId, calendarId) => viewRow.get(userId, calendarId),
    insert: (link) => {
      insertRow.run(link);
    },
    setAddress: (calendarId, url, nextSyncAt) => {
      addressRow.run(url, nextSyncAt, calendarId);
    },
    synced: (calendarId, url, { contentHash, windowFrom, at }) =>
      syncedRow.run(contentHash, windowFrom, at, calendarId, url).changes > 0,
    failed: (calendarId, url, code, at) => failedRow.run(code, at, calendarId, url).changes > 0,
    claimDue: (now, limit) => claimDue.immediate(now, limit),
    claimNow: (userId, calendarId, now) => claimNow.immediate(userId, calendarId, now),
  };
}
