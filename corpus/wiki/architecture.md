---
summary: How Almanac is put together, built on 2026-10-16. Shelfmark's three workspaces (shared, server, web), what each owns, the API routes (the calendar feed's public link since 2026-11-13, the notification centre's, the .ics import's and the linked calendars' since 2026-12-02), the rate limits, request paths behind Caddy, dev and production ports (API 8809, Vite 5177, VPS 8797), time zones on both sides, where data lives, where the reminder timer and the link sync run, and secrets.
updated: 2026-12-20
---

# Architecture

Built on 2026-10-16. The code wins where this page and it disagree.

## Pieces

npm workspaces on Shelfmark's layout (`shelfmark`), Node 26, exact versions,
TypeScript strict, Vitest, ESLint:

- `shared`: zod schemas for every route, the repeat presets and their RRULEs,
  date helpers both sides use.
- `server`: Fastify + better-sqlite3, grouped by feature
  ([decisions-conventions.md](decisions-conventions.md), "The server in the house code structure"):
  `server.ts` listens, `app.ts` builds, `config.ts` reads the environment,
  `plugins/` holds errors, the JSON body and sign-in, `features/<name>/` holds
  health, calendars, events, occurrences, search, settings, push,
  reminders, feed, import and links (each with its store, the only module that runs SQL, apart from
  the vendored auth library), and `lib/` holds the pure helpers. Occurrence
  expansion is `server/src/features/events/expand.ts` with rrule-temporal
  ([recurrence.md](recurrence.md)). The `/api/*` routes declare their zod
  schemas through `@fastify/type-provider-zod`. The Ward auth library is
  vendored the way Shelfmark does it (`shelfmark/server/vendor/ward`).
- `web`: Vite + React. FullCalendar v7 (`daygrid`, `timegrid`, `interaction`)
  for day, week and month; our own year view; Tailwind 4 (one stylesheet,
  the tokens in `@theme`, utilities on the markup), with a Light / Dark /
  System switch whose store and boot script come from the vendored `theme`
  library since 2026-12-20 (`web/src/layout/theme.ts`, the options in
  `theme-options.ts`, the script put in `<head>` by `themeBoot` in
  `vite.config.ts`). A web manifest for the home-screen icon, and since 2026-10-27 a
  push-only service worker, `web/public/sw.js`, that caches nothing. How the
  web app is wired: [web-app.md](web-app.md).

## Routes

| Route | Does |
|---|---|
| `GET /api/calendars`, `POST`, `PATCH /:id`, `DELETE /:id` | the user's calendars |
| `GET /api/occurrences?from&to` | one-off events and expanded series in range |
| `POST /api/events`, `PATCH /api/events/:id`, `DELETE /api/events/:id` | create, edit, delete, with an edit scope for series |
| `GET /api/search?q` | the user's events matching title, location or notes |
| `GET`, `PATCH /api/settings` | display time zone |
| `GET /api/push/key`, `PUT`, `DELETE /api/push/subscriptions`, `POST /api/push/test` | Web Push: the server's key, this browser's subscription, a test notification ([notifications.md](notifications.md)) |
| `GET /api/notifications`, `POST /api/notifications/read`, `DELETE /api/notifications`, `DELETE /api/notifications/:id` | the notification centre: the newest 50 and the unread count, mark read (`{ ids }` or `{ all: true }`), clear all, remove one ([notifications.md](notifications.md)) |
| `GET`, `POST`, `DELETE /api/feed` | the calendar feed: on or off, a new link (shown once), off ([calendar-feed.md](calendar-feed.md)) |
| `GET /api/feed/:token/almanac.ics` | the feed itself, `text/calendar`, answered from the token in the path with no session |
| `POST /api/import/ics` | an `.ics` file's text into a calendar or a new one, `dryRun` to review; up to 5 MB (a 10 MB `bodyLimit` for the JSON around it) and 2000 events, else 413 or 422 naming the limit ([features.md](features.md), "Import") |
| `GET`, `POST /api/links`, `PUT /api/links/:calendarId`, `POST /api/links/:calendarId/sync` | linked calendars: the list, link a Google address (the first sync runs inside the `POST`), a new address, sync now (429 within a minute of the last attempt) ([google-calendar-sync.md](google-calendar-sync.md)) |
| `/auth/*` | the vendored Ward auth plugin: local login and Sign in with Ward |

Every query is scoped to the signed-in user. Every route but `GET
/api/health` and the feed's link (`PUBLIC_ROUTES` in
`server/src/plugins/auth/index.ts`) needs a session: the Ward plugin's root
`onRequest` hook answers `401 unauthorized` first, so an unknown path without a
session is a 401, not a 404. `server/src/plugins/auth/guard.ts` adds a 403 for a write sent from another
origin (the `SameSite=Lax` cookie would still ride along from a sibling
subdomain), and routes read the user with `currentUserId(request)`.

Since 2026-11-13 `@fastify/rate-limit` is registered first, not globally: the
feed's link takes 30 requests a minute per address and the 404 handler 60, and
a 429 is `rate_limited`. The address is `request.ip`, the client only while
`trustProxy` (loopback plus `AUTH_TRUSTED_PROXIES`) names the proxy.

## Request paths

As Shelfmark: Caddy on the VPS serves the web app at `/almanac/*` and forwards
`/almanac-api/*` with `handle_path` to the API container on
`127.0.0.1:8797`, deployed by `vps-deploy`. In dev, Vite proxies
`/almanac-api` to the API and strips the prefix, so paths match production.
The Ward callback is `<origin>/almanac-api/auth/ward/callback`, registered by
the local seed in `wzd_auth`.

## Time zones

Checked 2026-10-16. FullCalendar v7 (`@fullcalendar/react` 7.1.3) takes a
named zone directly (`timeZone: 'Europe/Bucharest'`) with no Luxon or
moment-timezone plugin; `temporal-polyfill` is its peer dependency. The API
sends instants as UTC ISO strings (`…Z`) and FullCalendar shifts them into the
display time zone. Dates FullCalendar hands back in callbacks are real
instants; convert them with
`info.date.toTemporalInstant().toZonedDateTimeISO(zone)` when wall-clock
fields are needed. Node 26 has a global `Temporal`, but the server keeps
`temporal-polyfill` on purpose: the browser needs it as FullCalendar's peer, and
one implementation on both sides is simpler than two. rrule-temporal takes its
`ZonedDateTime`s.

## Ports

Dev: API `8809`, Vite `5177`. Production: API container on `127.0.0.1:8797`.
All three were free in the estate on 2026-10-16 (8797 appears only in Ward's
own test fixtures).

## Data

`data/almanac.db` in dev, a bind-mounted volume in the container. The root
`.gitignore` ignores `data/`, which would also hide `web/src/data/`, so it
re-includes that folder with `!web/src/data/`.

## Workspace gotchas

- The root `pretest` runs `tsc -b shared`: server and web tests import the
  shared package's built output.

## Reminders

Since 2026-10-27 a tick a minute inside the API process sends due reminders
(`server/src/features/reminders/`). Since 2026-12-02 it also writes each one to
the `notifications` table, and `buildApp` starts it whenever `REMINDER_TIMER`
isn't `off`, push or no push. One process sends; a second on the same database
sets `REMINDER_TIMER=off`. How it works: [notifications.md](notifications.md).

## Linked calendars

Since 2026-12-02 a second tick a minute (`server/src/features/links/tick.ts`)
syncs linked calendars: one `BEGIN IMMEDIATE` transaction claims up to 3 due
links by moving `next_sync_at` 15 minutes on, then each is fetched and written
in turn. `buildApp` starts it after the reminder timer unless `LINK_SYNC` is
`off`, which a second process on the same database sets. The fetcher asks
`calendar.google.com` only, follows no redirect, and gives up after 30
seconds or 20 MB; it is a `buildApp` option, so tests pass a stub and never
reach the network.

## Secrets

`.env` (gitignored) holds the seed user values, the `WARD_OIDC_*` values the
Ward seed writes, and the `VAPID_*` push keys `npm run vapid-keys` writes.
`.env.example` lists the keys with no values. A linked calendar's Google
address is a secret too; it lives in the database (`calendar_links.url`),
never in a response after it is linked or in a log line.
