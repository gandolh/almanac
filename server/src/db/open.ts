import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import Database from "better-sqlite3";
import { migrateSqlite } from "../../vendor/ward/ward-auth.js";
import { migrate } from "./migrations.js";

export type Db = Database.Database;

export const DB_FILE_NAME = "almanac.db";

export function databasePath(dataDir: string): string {
  return join(dataDir, DB_FILE_NAME);
}

export function openDb(path: string): Db {
  if (path !== ":memory:" && path !== "") mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  try {
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    db.pragma("busy_timeout = 5000");
    migrateAll(db);
  } catch (err) {
    db.close();
    throw err;
  }
  return db;
}

export function migrateAll(db: Db): void {
  db.transaction(() => {
    migrateSqlite(db);
    migrate(db);
  }).immediate();
}
