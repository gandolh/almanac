import {
  DEFAULT_CALENDAR_COLOR,
  DEFAULT_CALENDAR_NAME,
  nextCalendarColor,
  type Calendar,
  type CalendarColor,
  type CalendarCreate,
  type CalendarPatch,
} from "@almanac/shared";
import type { Db } from "../../db/open.js";
import { ApiError } from "../../lib/api-error.js";

export interface CalendarStore {
  list(userId: string): Calendar[];
  get(userId: string, id: number): Calendar | undefined;
  create(userId: string, input: CalendarCreate): Calendar;
  update(userId: string, id: number, patch: CalendarPatch): Calendar | undefined;
  remove(userId: string, id: number): boolean;
  ensureDefault(userId: string): boolean;
}

type CalendarRow = Omit<Calendar, "visible" | "color" | "linked"> & { visible: number; color: string; linked: number };

const LINKED = "EXISTS (SELECT 1 FROM calendar_links WHERE calendar_links.calendar_id = calendars.id)";

const SELECT = `
  SELECT id, name, color, visible, position, ${LINKED} AS linked, created_at AS createdAt, updated_at AS updatedAt
  FROM calendars`;

function toCalendar(row: CalendarRow): Calendar {
  return { ...row, color: row.color as CalendarColor, visible: row.visible === 1, linked: row.linked === 1 };
}

export function createCalendarStore(db: Db, now: () => Date = () => new Date()): CalendarStore {
  const listRows = db.prepare<[string], CalendarRow>(`${SELECT} WHERE user_id = ? ORDER BY position, id`);
  const getRow = db.prepare<[string, number], CalendarRow>(`${SELECT} WHERE user_id = ? AND id = ?`);
  const countOwn = db.prepare<[string], { count: number }>(
    `SELECT COUNT(*) AS count FROM calendars WHERE user_id = ? AND NOT ${LINKED}`,
  );
  const insertRow = db.prepare<[Record<string, unknown>]>(`
    INSERT INTO calendars (user_id, name, color, visible, position, created_at, updated_at)
    VALUES (@userId, @name, @color, @visible,
            (SELECT COALESCE(MAX(position), -1) + 1 FROM calendars WHERE user_id = @userId),
            @at, @at)`);
  const updateRow = db.prepare<[Record<string, unknown>]>(`
    UPDATE calendars SET name = @name, color = @color, visible = @visible, updated_at = @updatedAt
    WHERE user_id = @userId AND id = @id`);
  const deleteRow = db.prepare<[string, number]>("DELETE FROM calendars WHERE user_id = ? AND id = ?");

  const list = (userId: string) => listRows.all(userId).map(toCalendar);

  function get(userId: string, id: number): Calendar | undefined {
    const row = getRow.get(userId, id);
    return row && toCalendar(row);
  }

  function reread(userId: string, id: number): Calendar {
    const calendar = get(userId, id);
    if (!calendar) throw new Error(`Calendar ${id} vanished inside its own transaction.`);
    return calendar;
  }

  const create = db.transaction((userId: string, input: CalendarCreate): Calendar => {
    const color = input.color ?? nextCalendarColor(list(userId).map((calendar) => calendar.color));
    const id = Number(
      insertRow.run({
        userId,
        name: input.name,
        color,
        visible: input.visible === false ? 0 : 1,
        at: now().toISOString(),
      }).lastInsertRowid,
    );
    return reread(userId, id);
  });

  const update = db.transaction((userId: string, id: number, patch: CalendarPatch): Calendar | undefined => {
    const current = get(userId, id);
    if (!current) return undefined;
    if (patch.name === undefined && patch.color === undefined && patch.visible === undefined) return current;
    updateRow.run({
      userId,
      id,
      name: patch.name ?? current.name,
      color: patch.color ?? current.color,
      visible: (patch.visible ?? current.visible) ? 1 : 0,
      updatedAt: now().toISOString(),
    });
    return reread(userId, id);
  });

  const remove = db.transaction((userId: string, id: number): boolean => {
    const row = getRow.get(userId, id);
    if (!row) return false;
    if (row.linked === 0 && (countOwn.get(userId)?.count ?? 0) <= 1) {
      throw new ApiError(
        "conflict",
        "You can't delete your only calendar. Almanac needs at least one, so make another first.",
      );
    }
    return deleteRow.run(userId, id).changes > 0;
  });

  const ensureDefault = db.transaction((userId: string): boolean => {
    if ((countOwn.get(userId)?.count ?? 0) > 0) return false;
    create(userId, { name: DEFAULT_CALENDAR_NAME, color: DEFAULT_CALENDAR_COLOR });
    return true;
  });

  return {
    list,
    get,
    create: (userId, input) => create(userId, input),
    update: (userId, id, patch) => update(userId, id, patch),
    remove: (userId, id) => remove(userId, id),
    ensureDefault: (userId) => ensureDefault(userId),
  };
}
