# Brief 18: The server keeps a read-only copy of a Google calendar

**Depends on:** brief 16 (the `.ics` reader and migration 7's source columns), brief 17 (the research, [wiki/google-calendar-sync.md](../../wiki/google-calendar-sync.md)).

**Builder:** Opus. It fetches an address a user gives, expands foreign repeat rules, adds a migration and guards writes across features.

**Before you start:** run `brief-board guide` (the repo's `CLAUDE.md` says so).

Filed 2026-12-02 by brief 17. The server half of a linked calendar: the user pastes a Google calendar's secret address, the server fetches it every 15 minutes and keeps a read-only copy of its events. Brief 19 adds the Settings card and the read-only display.

## Context

The owner on 2026-12-02: "We should have some import functionality that let's you import or sync your events with google accounts (google calendars). I don't know how to do it yet, but do your research."

Brief 17's research ([wiki/google-calendar-sync.md](../../wiki/google-calendar-sync.md)) compared a file import by hand, Google's "Secret address in iCal format" fetched by the server, and the Calendar API with OAuth, and recommends the secret address: no Google Cloud project, no client secret, no consent screen and no `vps-deploy` change. Its answers to the eight questions are this brief's design; read the page first.

What exists:

- Brief 16's reader in [server/src/features/import/](../../../server/src/features/import/): `blocks.ts` cuts a file into `VEVENT` blocks and parses each alone, `values.ts` reads times with Temporal (never `ICAL.Time`, never the file's `VTIMEZONE`s), `fields.ts` reads the fields and clips them. Migration 7 gave `events` the columns `source_uid` and `source_recurrence_id` with a unique index on `(calendar_id, source_uid, ifnull(source_recurrence_id, ''))` ([wiki/data-model.md](../../wiki/data-model.md)).
- The expander, [server/src/features/events/expand.ts](../../../server/src/features/events/expand.ts), on rrule-temporal 2.2.8. Its read path calls `rruleToRepeat` on every series, and an occurrence's `repeat` must be a preset ([shared/src/event.ts](../../../shared/src/event.ts)), so a stored series with Google's own rule would fail. Linked events are therefore stored one row per occurrence.
- The reminder timer: a tick a minute in the API process ([server/src/features/reminders/](../../../server/src/features/reminders/)), started in [server/src/app.ts](../../../server/src/app.ts), off with `REMINDER_TIMER=off` ([server/src/config.ts](../../../server/src/config.ts)).
- The feed reads `events.listAll(userId)` in [server/src/features/feed/routes.ts](../../../server/src/features/feed/routes.ts); search shows a series once ([server/src/features/search/routes.ts](../../../server/src/features/search/routes.ts)); the last-calendar rule counts every calendar ([server/src/features/calendars/store.ts](../../../server/src/features/calendars/store.ts)).

## Decisions

All settled. None of them is open.

- **The table.** Migration 8 adds `calendar_links`, one row per linked calendar: `calendar_id` (primary key, references `calendars` ON DELETE CASCADE), `user_id` (references `auth_users` ON DELETE CASCADE), `url` (text), `content_hash` (the SHA-256 hex of the last file without its `DTSTAMP` lines, NULL before the first success), `window_from` (`YYYY-MM-DD`, the first day of the window the rows were built for), `next_sync_at` (epoch ms), `last_synced_at` (epoch ms of the last success), `last_error` (a link error code, NULL after a success), `last_error_at` (epoch ms), `created_at` (ISO text). Unique on `(user_id, url)`; an index on `next_sync_at`. A calendar is linked when it has a row here.
- **Which addresses.** Only `https://calendar.google.com/calendar/ical/<calendar id>/private-<key>/basic.ics` and `https://calendar.google.com/calendar/ical/<calendar id>/public/basic.ics`, where the calendar id and the part after `private-` are each one path segment (percent-encoded characters allowed). The host and the path's shape are the boundary; the key's own characters aren't checked, since no private address was seen while writing this. Anything else answers 422 "This isn't a Google Calendar address. Copy the Secret address in iCal format from the calendar's settings in Google Calendar." before any request. Almanac has several accounts and the box runs other services on loopback, so the server never fetches a host a user chose.
- **The address at rest** is plain in `calendar_links.url` (the research's call, wiki question 6). After the `POST` it never leaves the server: responses carry `kind: "private" | "public"` only, error messages name `calendar.google.com` only, and it travels only in request bodies, which the logger doesn't write. A test checks that no response after the `POST` and no log line holds it.
- **The fetch.** Node's `fetch`, `redirect: "manual"` (a redirect counts as `unavailable`), `AbortSignal.timeout(30_000)`, the body read as a stream and cut at 20 MB after decompression. Status 200 is parsed; 404 and 410 are `not_found`; 401 and 403 are `refused`; any other status, a network error or the timeout is `unavailable`; a body without `BEGIN:VCALENDAR` is `not_calendar`. The fetcher is an option of `buildApp` with the real one as its default, so tests never reach the network. The 30 seconds and 20 MB are Almanac's choices.
- **Expanding.** A pure function in `server/src/features/links/` from the file's text, the window and the display time zone to a list of rows, reusing brief 16's `splitEvents`, `parseBlock` and value readers, exported from `server/src/features/import/index.ts` (features import each other through their index).
  - Events group by `UID`: the main `VEVENT` and its `RECURRENCE-ID` changes.
  - A main event with no `RRULE` or `RDATE` is one row, keyed (`UID`, NULL).
  - A main event with an `RRULE` (any RFC 5545 rule; `EXRULE` ignored) expands with rrule-temporal between the window's ends in its `DTSTART` zone, plus `RDATE`, minus `EXDATE`. Each occurrence is one row keyed (`UID`, its occurrence key in the wire format). A `RECURRENCE-ID` change replaces the occurrence with that key, with its own times and fields, and may move it into or out of the window. A change with `STATUS:CANCELLED` removes the occurrence, and a main event with `STATUS:CANCELLED` gives nothing.
  - Time zones as brief 16: a `TZID` that is an IANA zone, UTC for `Z`, the display time zone for a floating time or an unknown zone. All-day events stay dates with the end exclusive. Length from `DTEND` or `DURATION` as brief 16 reads them.
  - `SUMMARY` to title ("(No title)" when empty, brief 16's `NO_TITLE`), `LOCATION`, `DESCRIPTION` to notes, each clipped to its field's limit. `reminder_minutes` is NULL; `VALARM`s are ignored. An event that can't be read is skipped and counted.
  - The window runs from the date 12 months before today to 24 months after, in the display time zone; an occurrence belongs when it ends after the window's start and starts before its end. Over 10,000 rows for one calendar is `too_many` and nothing is written. Both numbers are Almanac's choices.
- **Writing.** One transaction per sync. Each row is inserted or updated by its key; an update happens only when a field differs, so an unchanged occurrence keeps its id. The calendar's rows whose key is gone are deleted. Rows are one-offs (`rrule` and `series_id` NULL) with their zone in `tzid`. Then the link gets `content_hash`, `window_from`, `last_synced_at`, and `last_error` NULL. A failed fetch or `too_many` leaves the rows as they were and sets `last_error` and `last_error_at`.
- **Skipping work.** The hash is the SHA-256 of the body with each `DTSTAMP` line and its folded continuation lines removed (Google stamps every event with the response's time). When the hash and the window's first day both match the link's, the sync only sets `last_synced_at`.
- **The tick.** Once a minute in the API process, like the reminder timer: one `BEGIN IMMEDIATE` transaction claims up to 3 links with `next_sync_at` at or before now by setting it to now plus 15 minutes, then each is fetched and written. A second process on the same database can't fetch a link in the same slot. `LINK_SYNC=off` (in `config.ts`, `.env.example` and the config test, as `REMINDER_TIMER` is) turns the tick off for a second process and for tests. A new link's first sync runs inside its `POST`.
- **Routes**, under the authenticated API prefix, one zod schema each in `shared/src/link.ts`:
  - `GET /api/links` answers `{ links: Link[] }`, with `Link` = `{ calendarId, name, color, kind, eventCount, lastSyncedAt, lastError, lastErrorAt, window: { from, to } }` (instants as ISO, NULL where none).
  - `POST /api/links` `{ url, color? }` checks the address, fetches and expands it once, and on any failure answers 422 with the error's message and stores nothing. Otherwise it creates the calendar (named from `X-WR-CALNAME` clipped to 60, else "Google Calendar"; the colour given, else the first `CALENDAR_COLORS` key none of the user's calendars uses, else blue; placed last), the link and the rows in one transaction, and answers 201 with the `Link`. The same address twice for one user is 409 "This calendar is linked already."; an eleventh link is 409 "Almanac links up to 10 calendars." (10 is Almanac's choice).
  - `PUT /api/links/:calendarId` `{ url }` takes a new address for the calendar (after Reset in Google): the same checks and one fetch, then the same write. Another user's calendar or an unlinked one is 404.
  - `POST /api/links/:calendarId/sync` syncs now and answers the `Link`; 429 `rate_limited` when the last attempt was under 60 seconds ago.
  - Removing is today's `DELETE /api/calendars/:id`: the link goes by cascade, the rows by the calendar delete.
  - One message per error code, in `shared/src/link.ts` so brief 19 shows the same words: `not_found` "Google Calendar no longer answers this address. If you pressed Reset, paste the new one."; `refused` "Google Calendar refused this address."; `unavailable` "Google Calendar didn't answer. Almanac tries again in 15 minutes."; `not_calendar` "This address didn't return a calendar."; `too_large` "The calendar is larger than 20 MB, more than Almanac reads."; `too_many` "The calendar has more than 10,000 events in the three years Almanac shows."
- **Calendars.** `calendarSchema` gains `linked: boolean`. `GET /api/calendars` creates "Personal" when the user has no unlinked calendar. The "only calendar" 409 counts unlinked calendars only; a linked calendar can always be removed. `PATCH /api/calendars/:id` still renames, recolours and hides a linked one.
- **Read-only.** Each write that would touch an event of a linked calendar answers 409 `conflict` "This calendar shows a Google calendar. Change its events in Google Calendar.": create, edit in any scope, delete, moving an event into a linked calendar, and `POST /api/import/ics` into one. The check sits in the events service and the import service, not in each route.
- **Elsewhere.**
  - The feed leaves out linked calendars' rows: the phone already has the Google account, and the feed would show those events twice. This changes the feed decision's "every calendar" ([wiki/decisions.md](../../wiki/decisions.md), "A calendar feed out"); write the change with its date and reason and keep the old words as history.
  - Search shows the rows of one linked calendar that share a `source_uid` and have a `source_recurrence_id` once, as a series: the first occurrence not over yet, else the latest.
  - Reminders and occurrences change nothing: linked rows are one-offs with no reminder.
- **Tests**, with fixtures written by hand in the tests in Google's shape (invented events only): the expander (a weekly series with `BYDAY` and an `EXDATE`, a moved occurrence, a cancelled occurrence, every two weeks, the third Friday of each month, an all-day series, an endless daily series cut by the window, a series over before the window, a `TZID` series across the spring clock change, a Windows zone name, an unreadable event); the hash ignoring `DTSTAMP`; the fetcher with a stubbed `fetch` (200 with gzip, 404, a 302 not followed, over 20 MB, the timeout, a wrong host refused before any request); the write (unchanged occurrences keep their ids, a deleted event's rows go, one transaction); the routes on a temporary data folder (`startSignedInApp`): link, the same address twice, each write refusal, the import refusal, sync now's 429, the address in no response and no log line, the last-calendar rule beside a linked calendar; the tick's claim (two ticks, one fetch).
- **The walk** uses a public Google address that needs no account, Holidays in Romania: `https://calendar.google.com/calendar/ical/en.romanian%23holiday%40group.v.calendar.google.com/public/basic.ics` (the research fetched it on 2026-12-02). On the dev server with the scratch account's cookie and `curl`: link it, check `eventCount` and this year's holidays in `GET /api/occurrences`, sync now twice (the second is 429), `POST /api/events` into it (409), then delete the calendar.
- **Docs.** `data-model.md` (migration 8, the table, linked rows), `architecture.md` (the routes, the tick, `LINK_SYNC`), `calendar-feed.md` (linked calendars left out), `features.md` ("Google calendars"), `decisions.md` (the feed entry), `glossary.md` (**Linked calendar**: "A calendar whose events Almanac copies every 15 minutes from a Google calendar's address, read-only." with `_Avoid_: subscription, synced calendar, external calendar, imported calendar`), `google-calendar-sync.md` (what the build learned), and `.env.example` (`LINK_SYNC`). `decisions.md` had 197 of the corpus's 200 body lines on 2026-12-02: change the feed entry's words in place, or move an entry to `decisions-conventions.md` first as brief 16 did.

## Files you OWN

- `server/src/features/links/` (new), [server/src/db/migrations.ts](../../../server/src/db/migrations.ts) and its test, `server/src/config.ts` and its test, `server/src/app.ts` (the registration, the tick, the fetcher option), `.env.example`
- `server/src/features/import/index.ts` (exports) and `service.ts` (the refusal), `server/src/features/events/` (the write guard), `server/src/features/calendars/` (`linked`, the last-calendar rule), `server/src/features/feed/routes.ts`, `server/src/features/search/routes.ts`, `server/src/testing/` (fixtures)
- `shared/src/link.ts` (new), `shared/src/calendar.ts`, `shared/src/index.ts`
- web test fixtures only where the new `linked` field breaks the typecheck
- the wiki pages named above, `corpus/log.md`, this brief's outcome

## Files you must NOT touch

- The web app's screens (brief 19), the series logic in `expand.ts`, the reminder timer, `vendor/`, `server/vendor/`, `web/vendor/`, any `.env` file.

## Steps

1. Migration 8, the store and the shared schemas.
2. The expander and its tests.
3. The fetcher, the hash, the write, the tick and `LINK_SYNC`.
4. The routes, the guards (events, import, calendars), the feed and search.
5. The walk with the public holiday address.
6. The wiki pages.

## Acceptance

- [ ] The public holiday address links, its occurrences come back from `GET /api/occurrences`, and a second sync of the same file writes nothing.
- [ ] Each fixture case lands as the Decisions say; a rule outside the presets gives every occurrence in the window.
- [ ] Each write to a linked calendar's events, and an import into one, answers 409; an address off Google's host answers 422 before any request; the address appears in no response after the `POST` and in no log line.
- [ ] The feed leaves linked rows out; search shows a linked series once; deleting the last unlinked calendar is still refused.
- [ ] `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts almanac all` from the vps-deploy checkout (server and shared change; migration 8 runs at start). Nothing shows in the web app until brief 19, so deploying the two together is simpler.

## Owner decisions

- Asked 2026-12-02 (owner): "We should have some import functionality that let's you import or sync your events with google accounts (google calendars). I don't know how to do it yet, but do your research."
- Brief 17's calls, with their reasons in [wiki/google-calendar-sync.md](../../wiki/google-calendar-sync.md): the secret address over the Calendar API; a read-only linked calendar; one row per occurrence from 12 months back to 24 ahead; a 15-minute poll; Google's host only.
- Controller's calls (owner may overrule): linked calendars left out of the feed, which changes the owner's "every calendar" of 2026-11-13; no reminders on linked events; the address stored plain, without a key.

## Outcome (2026-12-02)

Built with the deviations below. Commits 96947ba, 449181b, cf86b21, ccf7305, 66e3f7c, 35f3458. Ready for deploy with `node cli.ts almanac all`, together with brief 19 (server and shared change; migration 8 runs at start). The table and a linked calendar's rows are in [wiki/data-model.md](../../wiki/data-model.md), the routes and the tick in [wiki/architecture.md](../../wiki/architecture.md), what the user gets in [wiki/features.md](../../wiki/features.md), "Google calendars", and the feed's changed call in [wiki/decisions.md](../../wiki/decisions.md).

- **Server** (`server/src/features/links/`). `store.ts` (the claims in `BEGIN IMMEDIATE`), `window.ts`, `rule.ts`, `ends.ts` and `expand.ts` (the expander, on brief 16's reader exported through `import/index.ts`), `address.ts` and `fetch.ts` (Google's host only, no redirect followed, 30 s, 20 MB after decompression), `hash.ts`, `write.ts`, `service.ts`, `tick.ts`, `routes.ts`. The guards are `events/read-only.ts`, called from `events/service.ts`, and one line in `import/service.ts`. `calendars/store.ts` sends `linked` and counts only unlinked calendars for the last-calendar rule. The feed's one filter is `feedEvents` in `feed/routes.ts`.
- **Speed.** 10,000 occurrences expand in about 0.4 s. Writing them takes about 0.4 s the first time and about 0.06 s when nothing changed. A daily series from 1995 with no end gives its 1,096 rows in the window.
- **Walk**, at ccf7305, before 35f3458 changed `calendar-name.ts`. A scratch server and account with `LINK_SYNC=off`, and 2 live fetches of the public Romanian holidays address:
  - The link answered 201 in 0.6 s: "Holidays in Romania", 111 events, the address in no response.
  - `GET /api/occurrences` gave 38 holidays in 2026, all-day, with no reminder.
  - Sync now within a minute of linking answered 429. The `POST`'s own fetch is the last attempt.
  - A minute later sync now answered 200. The events' count, ids and newest `updated_at` were unchanged.
  - `POST`, `PATCH` and `DELETE` on its events answered 409. Deleting the last unlinked calendar answered 409.
  - Search for "Christmas Day" listed each year: Google's holiday file gives every year its own `UID`, so these are one-offs, not a series.
  - Deleting the calendar removed its 111 rows and the link.
  - The address was in no log line.
  - The brief's "sync now twice (the second is 429)" in the other order, 200 and then 429, is in `server/src/features/links/routes.test.ts:312`.
- **Checks.** `npm run check` exit 0 at 35f3458: typecheck, lint, format, conventions and 1083 tests. `bash corpus/lint.sh` exit 0. The first run of the gate failed on lint, format and a reminder-timer test, and 35f3458 fixed all three.

Deviations:

- A change whose main event isn't in the file (a `RECURRENCE-ID` alone) shows as one row keyed by its own occurrence (`server/src/features/links/expand.ts:305`); the brief is silent on it.
- rrule-temporal stops after 10,000 steps. An hourly series with no end has more than 10,000 occurrences in the window, so it is skipped as unreadable rather than refused as `too_many` (`server/src/features/links/expand.ts:296`). Series with fewer occurrences expand fully, however old they are.
- A floating `UNTIL` on a zoned series is read in the series' zone, since rrule-temporal refuses it (`server/src/features/links/rule.ts:8`). `includeDtstart` is on, as RFC 5545 counts `DTSTART` (`rule.ts:38`).
- Sync now's 429 counts from the last claim (`next_sync_at` minus 15 minutes, `server/src/features/links/store.ts:103`). The `POST`, the `PUT`, the tick and sync now all claim, so the first sync now within a minute of linking is 429. A success also clears `last_error_at` (`store.ts:84`).
- The 422 bodies carry the code `validation`, brief 16's precedent (`server/src/features/links/errors.ts:4`). `ERROR_STATUS` is unchanged.
- The links feature is registered after the features loop, beside the reminder timer, rather than through new `FeatureContext` fields (`server/src/app.ts:104`). The feed's and search's options gained `calendars` (`server/src/features/feed/routes.ts:22`, `server/src/features/search/routes.ts:24`).
- The events store gained `listSourced` and `isLinked`, and `search` returns each row's source (`server/src/features/events/store.ts:14`). `events/service.ts` went from 473 to 477 lines, a rule-11 warning it already had.
- The test app starts with `LINK_SYNC=off` unless a test asks for it (`server/src/testing/testApp.ts:55`). A test in `sync.test.ts` checks that the tick starts and stops with the app.
- The calendar name unescapes `\\`, `\;`, `\,` and `\n` in one pass (`server/src/features/links/calendar-name.ts:11`).
- Files outside the owned list: `server/src/features/feed/routes.test.ts` (the new option), `web/e2e/fixtures.ts` (`linked: false` in the stub, since the web parses calendars at run time), `server/src/testing/link-fixtures.ts` (hand-written in Google's shape), and `corpus/wiki/status.md`.

Left:

- No private Google address has been tried, since there is no account here.
- Playwright wasn't run. The brief names none, and `web/e2e/fixtures.ts` changed.
- The web parses calendars with a required `linked`, so this web against an older server fails. Deploy with `all`.
