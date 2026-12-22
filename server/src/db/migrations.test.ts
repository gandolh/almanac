import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";
import { migrateSqlite } from "../../vendor/ward/ward-auth.js";
import { migrate, migrations } from "./migrations.js";
import { databasePath, migrateAll, openDb, type Db } from "./open.js";

const opened: Db[] = [];
const dirs: string[] = [];
afterEach(() => {
  for (const db of opened.splice(0)) db.close();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "almanac-db-"));
  dirs.push(dir);
  return dir;
}

function open(path = ":memory:"): Db {
  const db = openDb(path);
  opened.push(db);
  return db;
}

const version = (db: Database.Database) => db.pragma("user_version", { simple: true });

function tables(db: Database.Database): string[] {
  return db
    .prepare<[], { name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all()
    .map((row) => row.name);
}

describe("openDb", () => {
  it("creates <dataDir>/almanac.db, its directory included, in WAL mode with foreign keys on", () => {
    const dataDir = join(tempDir(), "nested", "data");
    const db = open(databasePath(dataDir));
    expect(existsSync(join(dataDir, "almanac.db"))).toBe(true);
    expect(db.pragma("journal_mode", { simple: true })).toBe("wal");
    expect(db.pragma("foreign_keys", { simple: true })).toBe(1);
    expect(version(db)).toBe(migrations.length);
  });

  it("leaves a migrated database as it is on the next open", () => {
    const path = databasePath(tempDir());
    openDb(path).close();
    const second = open(path);
    expect(version(second)).toBe(migrations.length);
  });

  it("has a notifications table that takes the known kinds only", () => {
    const db = open();
    db.prepare(
      `INSERT INTO auth_users (id, username, username_folded, password_hash, role, created_at, updated_at)
       VALUES ('u1', 'ana', 'ana', NULL, 'user', 0, 0)`,
    ).run();
    const insert = db.prepare<[string]>(
      "INSERT INTO notifications (user_id, kind, title, url, created_at) VALUES ('u1', ?, 'Dentist', '/day/2026/10/27', 1)",
    );
    expect(insert.run("reminder").changes).toBe(1);
    expect(() => insert.run("email")).toThrow(/CHECK constraint failed/);
    expect(db.prepare("SELECT body, read_at AS readAt FROM notifications").get()).toEqual({ body: "", readAt: null });
  });
});

describe("the events table's import source", () => {
  it("keeps one imported copy per calendar, UID and replaced occurrence, and lets other rows be", () => {
    const db = open();
    db.prepare(
      `INSERT INTO auth_users (id, username, username_folded, password_hash, role, created_at, updated_at)
       VALUES ('u1', 'ana', 'ana', NULL, 'user', 0, 0)`,
    ).run();
    const calendar = db.prepare<[number]>(
      "INSERT INTO calendars (id, user_id, name, color, position, created_at, updated_at) VALUES (?, 'u1', 'C', 'blue', 0, '', '')",
    );
    calendar.run(1);
    calendar.run(2);
    const insert = db.prepare<[number, string | null, string | null]>(
      `INSERT INTO events (user_id, calendar_id, title, all_day, start_date, end_date, tzid, search_text, created_at,
                           updated_at, source_uid, source_recurrence_id)
       VALUES ('u1', ?, 'Walk', 1, '2026-12-01', '2026-12-02', 'UTC', 'walk', '', '', ?, ?)`,
    );
    expect(insert.run(1, "a@example", null).changes).toBe(1);
    expect(() => insert.run(1, "a@example", null)).toThrow(/UNIQUE constraint failed/);
    expect(insert.run(1, "a@example", "2026-12-08").changes).toBe(1);
    expect(() => insert.run(1, "a@example", "2026-12-08")).toThrow(/UNIQUE constraint failed/);
    expect(insert.run(2, "a@example", null).changes).toBe(1);
    expect(insert.run(1, null, null).changes).toBe(1);
    expect(insert.run(1, null, null).changes).toBe(1);
  });
});

describe("the calendar_links table", () => {
  it("keeps one link per calendar and address, and goes with its calendar", () => {
    const db = open();
    db.prepare(
      `INSERT INTO auth_users (id, username, username_folded, password_hash, role, created_at, updated_at)
       VALUES ('u1', 'ana', 'ana', NULL, 'user', 0, 0)`,
    ).run();
    const calendar = db.prepare<[number]>(
      "INSERT INTO calendars (id, user_id, name, color, position, created_at, updated_at) VALUES (?, 'u1', 'C', 'blue', 0, '', '')",
    );
    calendar.run(1);
    calendar.run(2);
    const link = db.prepare<[number, string, string | null]>(
      `INSERT INTO calendar_links (calendar_id, user_id, url, content_hash, window_from, next_sync_at, created_at)
       VALUES (?, 'u1', ?, ?, '2025-12-02', 0, '')`,
    );
    expect(link.run(1, "https://calendar.google.com/a", null).changes).toBe(1);
    expect(() => link.run(2, "https://calendar.google.com/a", null)).toThrow(/UNIQUE constraint failed/);
    expect(() => link.run(2, "https://calendar.google.com/b", "short")).toThrow(/CHECK constraint failed/);
    expect(link.run(2, "https://calendar.google.com/b", "f".repeat(64)).changes).toBe(1);
    db.prepare("DELETE FROM calendars WHERE id = 1").run();
    expect(db.prepare("SELECT calendar_id AS id FROM calendar_links").all()).toEqual([{ id: 2 }]);
  });
});

describe("reminders of the other kind", () => {
  it("are set to none when a database from before opens, and the rest stay as they were", () => {
    const path = databasePath(tempDir());
    const before = new Database(path);
    migrateSqlite(before);
    // Everything up to the migration that clears them: the 9th.
    migrate(before, migrations.slice(0, 8));
    before
      .prepare(
        `INSERT INTO auth_users (id, username, username_folded, password_hash, role, created_at, updated_at)
         VALUES ('u1', 'ana', 'ana', NULL, 'user', 0, 0)`,
      )
      .run();
    before
      .prepare(
        "INSERT INTO calendars (id, user_id, name, color, position, created_at, updated_at) VALUES (1, 'u1', 'C', 'blue', 0, '', '')",
      )
      .run();
    const insert = before.prepare<
      [string, number, number | null, number | null, string | null, string | null, unknown]
    >(
      `INSERT INTO events (user_id, calendar_id, title, all_day, start_at, end_at, start_date, end_date,
                           reminder_minutes, tzid, search_text, created_at, updated_at)
       VALUES ('u1', 1, ?, ?, ?, ?, ?, ?, ?, 'UTC', '', '', '')`,
    );
    const allDay = (title: string, minutes: number | null) =>
      insert.run(title, 1, null, null, "2026-12-01", "2026-12-02", minutes);
    const timed = (title: string, minutes: number | null) => insert.run(title, 0, 0, 3_600_000, null, null, minutes);
    allDay("day at nine", -540);
    allDay("day before", 900);
    allDay("day, none", null);
    allDay("day with a timed one", 10);
    allDay("day with a day's minutes", 1440);
    timed("time, ten", 10);
    timed("time, a day", 1440);
    timed("time, start", 0);
    timed("time, none", null);
    timed("time with an all-day one", -540);
    timed("time with the day before", 900);
    before.close();

    const db = open(path);
    expect(db.prepare("SELECT title, reminder_minutes AS minutes FROM events ORDER BY id").all()).toEqual([
      { title: "day at nine", minutes: -540 },
      { title: "day before", minutes: 900 },
      { title: "day, none", minutes: null },
      { title: "day with a timed one", minutes: null },
      { title: "day with a day's minutes", minutes: null },
      { title: "time, ten", minutes: 10 },
      { title: "time, a day", minutes: 1440 },
      { title: "time, start", minutes: 0 },
      { title: "time, none", minutes: null },
      { title: "time with an all-day one", minutes: null },
      { title: "time with the day before", minutes: null },
    ]);
  });
});

describe("migrate", () => {
  it("applies each entry in order and records the version", () => {
    const db = new Database(":memory:");
    opened.push(db);
    migrate(db, ["CREATE TABLE a (x INTEGER)", "CREATE TABLE b (y INTEGER)"]);
    expect(version(db)).toBe(2);
    expect(tables(db)).toEqual(["a", "b"]);
  });

  it("applies only the entries it has not run", () => {
    const db = new Database(":memory:");
    opened.push(db);
    migrate(db, ["CREATE TABLE a (x INTEGER)"]);
    migrate(db, ["CREATE TABLE a (x INTEGER)", "CREATE TABLE b (y INTEGER)"]);
    expect(version(db)).toBe(2);
    expect(tables(db)).toEqual(["a", "b"]);
  });

  it("rolls an entry back whole when it fails, and keeps the version", () => {
    const db = new Database(":memory:");
    opened.push(db);
    migrate(db, ["CREATE TABLE a (x INTEGER)"]);
    expect(() => migrate(db, ["CREATE TABLE a (x INTEGER)", "CREATE TABLE b (y INTEGER); NOT SQL"])).toThrow();
    expect(version(db)).toBe(1);
    expect(tables(db)).toEqual(["a"]);
  });

  it("refuses a database newer than the server", () => {
    const db = new Database(":memory:");
    opened.push(db);
    migrate(db, ["CREATE TABLE a (x INTEGER)"]);
    expect(() => migrate(db, [])).toThrow(/schema version 1, but this server only knows 0/);
  });
});

function interleaved(db: Db, method: "pragma" | "prepare", when: RegExp, rival: () => void): Db {
  let fired = false;
  return new Proxy(db, {
    get(target, prop) {
      const value: unknown = Reflect.get(target, prop, target);
      if (typeof value !== "function") return value;
      if (prop !== method) return value.bind(target);
      return (...args: unknown[]) => {
        const result: unknown = value.apply(target, args);
        if (!fired && when.test(String(args[0]))) {
          fired = true;
          rival();
        }
        return result;
      };
    },
  });
}

function impatient(path: string): Db {
  const db = new Database(path, { timeout: 0 });
  db.pragma("journal_mode = WAL");
  opened.push(db);
  return db;
}

describe("two processes opening a fresh database at once", () => {
  it("run migration 1 once: the second waits for the first, then has nothing to do", () => {
    const path = databasePath(tempDir());
    const list = ["CREATE TABLE a (x INTEGER)"];
    const first = impatient(path);
    let refused: unknown;
    const second = interleaved(impatient(path), "pragma", /^user_version$/, () => {
      try {
        migrate(first, list);
      } catch (error) {
        refused = error;
      }
    });
    migrate(second, list);
    expect(refused).toMatchObject({ code: "SQLITE_BUSY" });
    migrate(first, list);
    expect(version(first)).toBe(1);
    expect(tables(first)).toEqual(["a"]);
  });

  it("covers the auth library's migrations too", () => {
    const path = databasePath(tempDir());
    const first = impatient(path);
    let refused: unknown;
    const second = interleaved(impatient(path), "prepare", /^INSERT INTO auth_migrations/, () => {
      try {
        migrateAll(first);
      } catch (error) {
        refused = error;
      }
    });
    migrateAll(second);
    expect(refused).toMatchObject({ code: "SQLITE_BUSY" });
    migrateAll(first);
    expect(version(first)).toBe(migrations.length);
    expect(tables(first)).toEqual(expect.arrayContaining(["auth_users", "calendars", "events"]));
  });
});
