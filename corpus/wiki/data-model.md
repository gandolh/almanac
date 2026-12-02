---
summary: The SQLite schema as shipped on 2026-10-16, with the push subscriptions, reminder column and sent log added on 2026-10-27, the calendar feed's token hashes on 2026-11-13, the notification centre's rows on 2026-12-02, an import's source on events the same day and the linked calendars' table after it. Calendars, events (one-offs, series and exceptions in one table, timed as UTC ms or all-day as dates, the tzid that anchors repeats, exdates as JSON, reminder_minutes) and user settings; push_subscriptions; reminders_sent; feed_tokens; notifications and their caps; calendar_links and a linked calendar's rows; the CHECKs and indexes; the wire format for instants, dates and occurrence keys; why there is no CHECK on colour or reminder; and how every row is scoped to a user.
updated: 2026-12-02
---

# Data model

Migration 1 in `server/src/db/migrations.ts` (2026-10-16); migrations 2-4
(2026-10-27) add `push_subscriptions`, `events.reminder_minutes` and
`reminders_sent` for [notifications.md](notifications.md); migration 5
(2026-11-13) adds `feed_tokens` for [calendar-feed.md](calendar-feed.md);
migration 6 (2026-12-02) adds `notifications` and a partial index on
`events (user_id) WHERE reminder_minutes IS NOT NULL` for the reminder timer;
migration 7 (2026-12-02) adds `events.source_uid` and
`events.source_recurrence_id` for the `.ics` import; migration 8 (2026-12-02)
adds `calendar_links` for linked calendars
([google-calendar-sync.md](google-calendar-sync.md)).
The vendored Ward
library keeps its own tables (`auth_users`, `auth_sessions`,
`auth_ward_links`) and its own version table; `openDb` runs its migration
first so the foreign keys below always have a target. Both runners go in one
`BEGIN IMMEDIATE` transaction (`migrateAll`), so two processes opening a
fresh database take turns instead of both running migration 1. The code
wins where this page and it disagree.

## Tables

**`calendars`**: `id`, `user_id` → `auth_users(id)` ON DELETE CASCADE,
`name` (1-60), `color` (a key of `CALENDAR_COLORS`, checked by zod only, so
the palette can grow without rebuilding the table), `visible` 0/1,
`position`, `created_at`, `updated_at` (ISO text). A user always has at
least one that isn't linked: `GET /api/calendars` creates "Personal" in blue
when there is none, and the last one can't be deleted (409 `conflict`). A
linked calendar doesn't count and deletes like any other; the API sends
`linked` (a row in `calendar_links`) with each calendar.

**`events`**: one table for every kind of event row.

| Kind | `rrule` | `series_id` / `original_start` |
|---|---|---|
| One-off | NULL | NULL |
| Series | the RRULE line | NULL |
| Exception | NULL | the series and the occurrence key it replaces |

Other columns: `user_id`, `calendar_id` → `calendars` ON DELETE CASCADE,
`title` (1-200), `location`, `notes`, `all_day`; timed rows set `start_at`
and `end_at` (UTC ms), all-day rows set `start_date` and `end_date`
(`YYYY-MM-DD`, end exclusive), never both; `tzid` (the user's display time
zone when the row was written, which anchors a series' wall-clock times);
`exdates` (JSON array of deleted occurrence keys); `search_text` (title,
location and notes, lower-cased with diacritics stripped, so "sedinta" finds
"Ședință"); `reminder_minutes` (minutes before the start, NULL for
none; an all-day row counts back from 00:00 of its start date in the user's
display time zone, so 900 is 09:00 the day before and -540 is 09:00 on the
day). The allowed reminders are checked by zod only (`TIMED_REMINDERS`,
`ALL_DAY_REMINDERS`), as colours are. An exception carries its own reminder,
like its title. `source_uid` is the `UID` of the `.ics` file a row was imported
from (NULL for a typed one), and `source_recurrence_id` the occurrence key an
imported exception replaced (NULL otherwise). A unique index on
`(calendar_id, source_uid, ifnull(source_recurrence_id, ''))` where
`source_uid` is set keeps one copy per calendar: the `ifnull` makes a series or
a one-off collide too, since SQLite never counts two NULLs as equal. An
imported series' `tzid` is the file's zone, or the display time zone for a
floating or unknown one. Moving a row to another calendar clears both source
columns, so a copy imported into each calendar never collides on a move; a
re-import into the old calendar then brings that event back. Deleting a series cascades to its exceptions. Deleting a
calendar first keeps the rest consistent (`removeCalendar` in
`server/src/features/events/service.ts`): an exception in another calendar whose
series goes becomes a one-off, an exception that goes adds its key to its
series' `exdates` elsewhere, and a series left with no occurrence goes too.

**`user_settings`**: `user_id` PK, `time_zone` (default
`Europe/Bucharest`). No row means the default.

**`push_subscriptions`**: `id`, `user_id` → `auth_users(id)` ON
DELETE CASCADE, `endpoint` (unique: one browser's address at its push
service), `p256dh` and `auth` (the browser's keys), `created_at`,
`last_success_at`. An endpoint belongs to whoever saved it last; a user keeps
the newest five (`PUSH_SUBSCRIPTIONS_PER_USER`), and id order is save order.
A push service's 404 or 410 deletes the row.

**`reminders_sent`**: `event_id` → `events(id)` ON DELETE CASCADE,
`occurrence_start` (the occurrence's start: a series' key for one it
generates, the row's own start for a one-off or an exception), `sent_at`
(epoch ms, indexed). The primary key is the first two, so a reminder is
claimed once, before it is sent. Rows older than three days are dropped.

**`feed_tokens`**: `user_id` primary key → `auth_users(id)` ON DELETE
CASCADE, `token_hash` (unique, 64 hex characters: the SHA-256 of the secret in
the user's feed link, never the secret), `created_at` (ISO text, when the link
was made). One row per user while the feed is on; no row is off. A new link
replaces the hash in one statement, so the old link stops at once.

**`notifications`**: what the bell's panel lists
([notifications.md](notifications.md)). `id`, `user_id` → `auth_users(id)`
ON DELETE CASCADE, `kind` (CHECK in `reminder`, the brief's call; SQLite
can't alter a CHECK, so a second kind means a migration that rebuilds the
table, copies the rows and widens the list, plus the value in
`NOTIFICATION_KINDS`), `title`, `body`
(the location, or empty), `url` (the day path under the web base, as in the
push), `event_id` → `events(id)` ON DELETE SET NULL (the row outlives its
event), `created_at` (epoch ms, indexed with `user_id` and alone for the
prune) and `read_at` (epoch ms, NULL while unread). A user keeps the newest
200 (`NOTIFICATIONS_KEPT_PER_USER`, trimmed on each insert, ties broken by
the later id), and the timer drops rows older than 30 days. The API sends
`createdAt` as an ISO instant and `read` as a boolean.

**`calendar_links`**: one row per linked calendar
([google-calendar-sync.md](google-calendar-sync.md)). `calendar_id` primary
key → `calendars(id)` ON DELETE CASCADE, so deleting the calendar ends the
link and takes its rows; `user_id` → `auth_users(id)` ON DELETE CASCADE;
`url`, the Google address, plain (the controller's call of 2026-12-02) and
unique per user, never sent by the API; `content_hash` (64 hex characters,
the SHA-256 of the last file with its `DTSTAMP` lines left out, so a file
that changed only those writes nothing); `window_from` (the first date of
the window the rows were written for: 12 months back to 24 ahead of today in
the display time zone); `next_sync_at` (epoch ms, indexed: claiming a link
sets it 15 minutes on); `last_synced_at`, `last_error` (a link error code)
and `last_error_at` (epoch ms); `created_at`.

A linked calendar's events are `events` rows, one per occurrence in the
window: `rrule` NULL, `reminder_minutes` NULL, `source_uid` the event's
Google `UID` and `source_recurrence_id` the occurrence key of a series'
occurrence (NULL for a one-off), so the unique source index holds one row
per occurrence. A sync updates a row by that key only when a field differs,
so an unchanged occurrence keeps its id; `tzid` is the event's own zone, the
display time zone for an all-day one.

## Wire format

- A timed instant is whole seconds in UTC: `2026-10-16T07:00:00Z`.
- An all-day value is a date; ranges are end-exclusive.
- An occurrence key is the occurrence's original start in that same format,
  so an unmoved occurrence's `start` equals its key.
- Occurrence ids: `e12` for a stored row, `s7:<key>` for an occurrence a
  series generates.
- All-day rows match an instant range after converting it to dates in the
  user's display time zone (`allDayRange` in `shared/src/time.ts`).

## Scoping

Every store method takes the user id, and another user's ids behave as
missing, so the API answers 404 rather than 403.
