import type { Database } from "better-sqlite3";

export const migrations: readonly string[] = [
  `
  CREATE TABLE calendars (
    id          INTEGER PRIMARY KEY,
    user_id     TEXT    NOT NULL REFERENCES auth_users (id) ON DELETE CASCADE,
    name        TEXT    NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
    -- A key of CALENDAR_COLORS (shared/src/calendar.ts), checked by the schema
    -- rather than here, so the palette can grow without rebuilding the table.
    color       TEXT    NOT NULL,
    visible     INTEGER NOT NULL DEFAULT 1 CHECK (visible IN (0, 1)),
    position    INTEGER NOT NULL,
    created_at  TEXT    NOT NULL,
    updated_at  TEXT    NOT NULL
  );
  CREATE INDEX calendars_user_position ON calendars (user_id, position);

  CREATE TABLE events (
    id              INTEGER PRIMARY KEY,
    user_id         TEXT    NOT NULL REFERENCES auth_users (id) ON DELETE CASCADE,
    calendar_id     INTEGER NOT NULL REFERENCES calendars (id) ON DELETE CASCADE,
    title           TEXT    NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
    location        TEXT    NOT NULL DEFAULT '',
    notes           TEXT    NOT NULL DEFAULT '',
    all_day         INTEGER NOT NULL CHECK (all_day IN (0, 1)),
    -- A timed event: UTC epoch milliseconds, end exclusive.
    start_at        INTEGER,
    end_at          INTEGER,
    -- An all-day event: YYYY-MM-DD, end exclusive (one day ends the next day).
    start_date      TEXT,
    end_date        TEXT,
    -- The user's display time zone when the row was created: a series'
    -- wall-clock times belong to it (corpus/wiki/recurrence.md).
    tzid            TEXT    NOT NULL,
    -- Set on a series only.
    rrule           TEXT,
    -- A series' deleted occurrences, as a JSON array of occurrence keys.
    exdates         TEXT    NOT NULL DEFAULT '[]' CHECK (json_valid(exdates) AND json_type(exdates) = 'array'),
    -- An exception: the series it belongs to and the occurrence key it replaces.
    series_id       INTEGER REFERENCES events (id) ON DELETE CASCADE,
    original_start  TEXT,
    -- Title, location and notes folded for search (store/search-text.ts).
    search_text     TEXT    NOT NULL,
    created_at      TEXT    NOT NULL,
    updated_at      TEXT    NOT NULL,
    -- Exactly one pair is set, the one all_day says, and it ends after it starts.
    CHECK (
      (all_day = 0 AND start_at IS NOT NULL AND end_at IS NOT NULL AND start_date IS NULL AND end_date IS NULL
        AND end_at > start_at)
      OR
      (all_day = 1 AND start_date IS NOT NULL AND end_date IS NOT NULL AND start_at IS NULL AND end_at IS NULL
        AND end_date > start_date)
    ),
    CHECK ((series_id IS NULL) = (original_start IS NULL)),
    CHECK (series_id IS NULL OR rrule IS NULL)
  );
  CREATE INDEX events_user_start_at ON events (user_id, start_at);
  CREATE INDEX events_user_start_date ON events (user_id, start_date);
  -- A series' exceptions, at most one per occurrence key; also the cascade's lookup.
  CREATE UNIQUE INDEX events_series ON events (series_id, original_start);
  CREATE INDEX events_user_series_rows ON events (user_id, rrule) WHERE rrule IS NOT NULL;
  -- Deleting a calendar finds its events through this (the cascade).
  CREATE INDEX events_calendar ON events (calendar_id);

  CREATE TABLE user_settings (
    user_id    TEXT PRIMARY KEY NOT NULL REFERENCES auth_users (id) ON DELETE CASCADE,
    time_zone  TEXT NOT NULL DEFAULT 'Europe/Bucharest'
  );
  `,
  `
  CREATE TABLE push_subscriptions (
    id               INTEGER PRIMARY KEY,
    user_id          TEXT    NOT NULL REFERENCES auth_users (id) ON DELETE CASCADE,
    endpoint         TEXT    NOT NULL UNIQUE,
    p256dh           TEXT    NOT NULL,
    auth             TEXT    NOT NULL,
    created_at       TEXT    NOT NULL,
    last_success_at  TEXT
  );
  CREATE INDEX push_subscriptions_user ON push_subscriptions (user_id, id);
  `,
  `
  ALTER TABLE events ADD COLUMN reminder_minutes INTEGER;
  `,
  `
  CREATE TABLE reminders_sent (
    event_id          INTEGER NOT NULL REFERENCES events (id) ON DELETE CASCADE,
    occurrence_start  TEXT    NOT NULL,
    sent_at           INTEGER NOT NULL,
    PRIMARY KEY (event_id, occurrence_start)
  );
  CREATE INDEX reminders_sent_at ON reminders_sent (sent_at);
  `,
  `
  CREATE TABLE feed_tokens (
    user_id     TEXT PRIMARY KEY NOT NULL REFERENCES auth_users (id) ON DELETE CASCADE,
    token_hash  TEXT NOT NULL UNIQUE CHECK (length(token_hash) = 64),
    created_at  TEXT NOT NULL
  );
  `,
  `
  CREATE TABLE notifications (
    id          INTEGER PRIMARY KEY,
    user_id     TEXT    NOT NULL REFERENCES auth_users (id) ON DELETE CASCADE,
    -- A list, so a later kind (an import result, a sync error) is a new value, not a new table.
    kind        TEXT    NOT NULL CHECK (kind IN ('reminder')),
    title       TEXT    NOT NULL,
    body        TEXT    NOT NULL DEFAULT '',
    -- The day path under the web base, as in the push.
    url         TEXT    NOT NULL,
    event_id    INTEGER REFERENCES events (id) ON DELETE SET NULL,
    -- UTC epoch milliseconds.
    created_at  INTEGER NOT NULL,
    read_at     INTEGER
  );
  CREATE INDEX notifications_user_created ON notifications (user_id, created_at);
  CREATE INDEX notifications_created ON notifications (created_at);
  -- SET NULL on an event's delete finds its rows through this.
  CREATE INDEX notifications_event ON notifications (event_id) WHERE event_id IS NOT NULL;
  -- The reminder timer's one query for the users it looks at each minute.
  CREATE INDEX events_user_reminder ON events (user_id) WHERE reminder_minutes IS NOT NULL;
  `,
  `
  -- An imported row: the file's UID, and for an exception the occurrence key it replaced.
  ALTER TABLE events ADD COLUMN source_uid TEXT;
  ALTER TABLE events ADD COLUMN source_recurrence_id TEXT;
  -- One copy per calendar; a series and a one-off have no recurrence id, and NULLs never collide.
  CREATE UNIQUE INDEX events_source ON events (calendar_id, source_uid, ifnull(source_recurrence_id, ''))
    WHERE source_uid IS NOT NULL;
  `,
  `
  -- A linked calendar: its rows are a read-only copy of a Google calendar's secret address.
  CREATE TABLE calendar_links (
    calendar_id     INTEGER PRIMARY KEY REFERENCES calendars (id) ON DELETE CASCADE,
    user_id         TEXT    NOT NULL REFERENCES auth_users (id) ON DELETE CASCADE,
    url             TEXT    NOT NULL,
    -- SHA-256 hex of the last file without its DTSTAMP lines; NULL before the first success.
    content_hash    TEXT    CHECK (content_hash IS NULL OR length(content_hash) = 64),
    -- YYYY-MM-DD, the first day of the window the rows were built for.
    window_from     TEXT    NOT NULL,
    -- UTC epoch milliseconds.
    next_sync_at    INTEGER NOT NULL,
    last_synced_at  INTEGER,
    last_error      TEXT,
    last_error_at   INTEGER,
    created_at      TEXT    NOT NULL,
    UNIQUE (user_id, url)
  );
  CREATE INDEX calendar_links_next_sync ON calendar_links (next_sync_at);
  `,
  `
  -- A repeating event's edits copied reminders between all-day and timed rows. The lists are shared/src/event.ts's.
  UPDATE events SET reminder_minutes = NULL
  WHERE (all_day = 1 AND reminder_minutes NOT IN (-540, 900))
     OR (all_day = 0 AND reminder_minutes NOT IN (0, 5, 10, 15, 30, 60, 120, 1440));
  `,
];

export function migrate(db: Database, list: readonly string[] = migrations): void {
  db.transaction(() => {
    const current = db.pragma("user_version", { simple: true }) as number;
    if (current > list.length) {
      throw new Error(
        `The database is at schema version ${current}, but this server only knows ${list.length}. Run a newer server.`,
      );
    }
    for (const sql of list.slice(current)) db.exec(sql);
    if (list.length > current) db.pragma(`user_version = ${list.length}`);
  }).immediate();
}
