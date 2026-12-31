# Log

## [2026-10-16] maintenance | Corpus bootstrapped

New repo, local git on `main`, no remote (the owner
creates it later). Corpus rules, lint and routing copied from Shelfmark's and
adapted.

## [2026-10-16] decision | The owner's grill settled v1

One question at a time, answered by the owner. Name Almanac. Several users,
each with a private calendar, no sign-up. Named calendars. Common repeats with
three edit scopes. No import. No reminders in v1 (todo filed). Fields: title,
times, all-day, calendar, location, notes, plus search. Phone browser with a
home-screen icon. Display time zone is a per-user setting, Bucharest by
default (the owner first picked fixed Bucharest, then asked for a setting).
Monday, 24h. VPS deploy at port 8797. FullCalendar v7 with our own year view.
Google's keyboard shortcuts. Recorded in [decisions.md](wiki/decisions.md),
[features.md](wiki/features.md), [glossary.md](wiki/glossary.md); the library
survey in [research.md](wiki/research.md).

## [2026-10-16] todo | v1 briefs 01-11 filed

Eleven briefs in `briefs/todo/`, built in waves
`01 → 02 → 03 → 04 ‖ 05 → 06 → 07 ‖ 08 ‖ 09 ‖ 10 ‖ 11`. Brief 05 creates
stubs with fixed signatures so the web briefs after 06 run in parallel
without editing the shell. The two technical checks were answered first
(FullCalendar v7 takes named zones; the server uses `temporal-polyfill`) and
recorded in [architecture.md](wiki/architecture.md).

## [2026-10-16] done | Brief 01: workspace scaffold

Three workspaces on Shelfmark's layout, Fastify health route, SQLite opener
with an empty migration list, Vite page through the `/almanac-api` proxy. The
Ward library came over early for `config.ts`; `ERROR_STATUS` has
`unauthorized`. See brief 01.

## [2026-10-16] done | Brief 02: accounts and sign-in

Ward auth plugin registered first, origin guard, `currentUserId` in
`auth/guard.ts`, seed, multi-user test helpers (`signInAs`), and the web
login, auth gate and change-password dialog copied from Shelfmark with a
Google-like light palette. See brief 02.

## [2026-10-16] done | Brief 03: calendars, events and settings API

Migration 1, the calendar, event and settings stores, and every route shape,
with repeats refused until brief 04. Per-user scoping with 404 for other
users' ids. New wiki page [data-model.md](wiki/data-model.md). See
brief 03.

## [2026-10-16] done | Brief 04: repeating events

Repeat presets as RRULEs, server-side expansion with rrule-temporal in the
series' zone, and the three edit scopes for edit and delete. The as-built
rules are in [recurrence.md](wiki/recurrence.md). See
brief 04.

## [2026-10-16] done | Brief 05: app shell, routes, dates and tokens

Google-style top bar, sidebar with mini-month, drawer on phones, view routes
`/<view>/y/m/d`, `dates.ts` on Temporal, calendar and settings data hooks,
shortcuts and commands, Popover, Dialog, Toast, MonthGrid, the home-screen
icon, and stubs for briefs 06-10. `.gitignore` fixed so `web/src/data/` is
tracked. See brief 05.

## [2026-10-16] done | Brief 06: day, week and month views

FullCalendar v7 with the Monarch theme on our tokens, the occurrences data
layer, the details popover, linkify, the edit-scope dialog, drag, drop and
resize. See brief 06.

## [2026-10-16] done | Brief 08: year view

Twelve mini-months with dots on days that have events, a day list in a
popover, links to the day and month. See brief 08.

## [2026-10-16] done | Brief 11: container, VPS stack, Ward entry, owner docs

Dockerfile and compose (port 8797), the vps-deploy stack (`8e247a3`) and the
local Ward seed entry (`22e1fd2`), both unpushed, `docs/owner-setup.md` and
the README. See brief 11.

## [2026-10-16] done | Brief 10: search

Top-bar search field, `/` to focus, results grouped by date, a click opens
the day. See brief 10.

## [2026-10-16] done | Brief 09: managing calendars, and the time zone setting

"My calendars" with show/hide, rename, colour and delete, a new-calendar
dialog, and the time zone dialog in the account menu. See
brief 09.

## [2026-10-16] done | Brief 07: creating and editing events

Quick create, the event form, the repeat picker, the 24-hour time field, `c`
to create, scope questions on series edits. See
brief 07.

## [2026-10-16] maintenance | Review round and fixes

Three read-only finders (web wiring on Opus, server correctness and
conventions on Sonnet) and a browser walkthrough of every flow at 1440×900
and 390×844. No Critical findings; all ten browser flows passed. Fixed in
three lanes: shortcuts after a checkbox click, the phone time list, a
failed delete hidden under the form, quick-create edge cases, the drawer's
Esc, clipped titles, the opening scroll, Change password on the shared
Dialog, a compact phone title, FullCalendar lazy-loaded (entry 734 → 446
kB), event length and repeat-end caps, a series that won't expand skipped
instead of a 500, calendar deletes keeping moved occurrences consistent,
"all" and "following" measured from an exception's current start, search
keeping the 50 closest to now, migrations in one immediate transaction.
The DST-gap skip is accepted ([recurrence.md](wiki/recurrence.md)). The
remote `<owner>/almanac` was added; nothing is pushed.

## [2026-10-16] resume | Paused before fix round 2

State: HEAD `eb546e0` plus this docs commit; 622 tests, typecheck, lint and
build clean; nothing pushed, origin set. The three items left are in
[status.md](wiki/status.md) "Paused". A fix agent had only signed in to the
dev app when it was stopped: no source changes. To resume: fix the three,
check them in the browser, run the gates, commit, then remove the "Paused"
section.

## [2026-10-16] maintenance | Fix round 2, resumed after the pause

The three leftovers from the browser re-check are fixed and checked in the
browser: FullCalendar's first event answer now waits for the lazy
`CalendarArea` to mount (the React warning came from FullCalendar setting
state during a sliced first render); `askScope` closes its dialog before it
answers, so focus returns to Save; the phone week title shows the month
("Oct 2026") at 17 px. 623 tests. The "Paused" section is gone from
[status.md](wiki/status.md); v1 is done, waiting on the owner's steps.

## [2026-10-16] docs | README and docs/ to the readme-docs standard

The README is now a landing page: one-liner, a month-view hero, status, what
it does and what it leaves out, four screenshots, how it works, run it
locally, layout, docs, license (none yet). New in `docs/`: `README.md` (the
index), `getting-started.md` (took over owner-setup's "Local development"
section, which is now a pointer), `architecture.md`, and `images/` with
`shots.md` and `demo-seed.mjs`. The images come from a throwaway clone with a
made-up `demo` account. [status.md](wiki/status.md) caught up: `main` is
pushed, `wzd_auth`'s `22e1fd2` too, and `vps-deploy` has no remote.

## [2026-10-23] todo | Brief 12 filed: Base UI under the primitives

The owner asked for Base UI in the apps that still hand-build their widgets.
Brief 12 rebuilds `Dialog`, `Popover`,
`Menu` and the phone drawer on Base UI, keeping their props, and deletes
`layer.ts`. They move together because a Base UI modal traps focus away from
a hand-built popover. Native selects, checkboxes and radios stay.

## [2026-10-23] done | Brief 12: Base UI under the primitives

Brief 12 is built. `Dialog`,
`Popover`, `Menu` and the phone drawer (a modal Base UI `Dialog`) are on Base
UI with their props unchanged. `layer.ts` and the hand-written focus, key and
placement code are gone. Two fixes kept old behaviour: an Esc a control
already used no longer closes the dialog around it, and a chosen menu item
runs from `finalFocus`, so Rename's field keeps focus in the drawer. The
static-markup dialog tests mock Base UI's dialog with
`components/dialog-stub.ts`. 618 tests, typecheck, lint and build pass; before
and after screenshots at 1440 and 390 px match. The decision is in
[decisions.md](wiki/decisions.md).

## [2026-10-23] todo | Briefs 13–16 from the two open todos

Brief 13 fixes the stale app lists in
`wzd_auth` (README, the OIDC runbook's redirect table) and `shelfmark` (the obsolete
"redeploy Ward's UI" step), one commit per repo; the vps-deploy count was already right
(39 stacks). Phone notifications split into three: 14
a push-only service worker, VAPID keys and stored subscriptions, copied from Satchel's
code; 15 one reminder per event, off by
default, with the choices phone calendars offer; 16
a one-minute timer that sends due reminders once, expands series only over the window,
and skips anything more than 15 minutes stale after a restart. 16 replaces the "No
reminders in v1" decision when it ships.

## [2026-10-27] done | Brief 14: the push worker and the subscriptions

Brief 14 is built. The
server takes three `VAPID_*` settings (all or none) and stores each browser's
subscription in `push_subscriptions`. The routes are `/api/push/key`,
`/api/push/subscriptions` (PUT, DELETE) and `/api/push/test`. With push off,
DELETE still works and the rest are 404. `sendToUser` deletes a subscription
the push service says is gone; brief 16 sends through it. The worker is a
plain `web/public/sw.js`: push and notification presses only, nothing cached.
The account menu has a Notifications dialog, and `npm run vapid-keys` writes
a pair into `.env`. 694 tests. The worker and the dialog's states were checked
in headless Chromium; no real push reached a browser or a phone. The
"no service worker" line in [decisions.md](wiki/decisions.md) now says the
worker is push-only. Production needs the `VAPID_*` values passed by
`vps-deploy`'s Almanac stack, an owner step.

## [2026-10-27] done | Brief 15: a reminder on each event

Brief 15 is built. Each event has
one `reminderMinutes`, none by default, from the choices phone calendars offer
(`TIMED_REMINDERS`, `ALL_DAY_REMINDERS` in `shared/src/event.ts`), stored in
`events.reminder_minutes` (migration 3). Anything else is a 400, and switching
an event between timed and all-day resets it. The edit scopes carry it like
the title. The event form has a Reminder select under the times, and the
details popover shows it. 714 tests; the form and the details were checked in
headless Chromium. Nothing is sent yet. [data-model.md](wiki/data-model.md)
caught up with migrations 2 and 3 (brief 14 had left it out), and
[glossary.md](wiki/glossary.md) has **Reminder**.

## [2026-10-27] done | Brief 16: send due reminders

Brief 16 is built. `server/src/reminders/`
runs a tick a minute in the API process while push is on (`REMINDER_TIMER`
turns it off). Each tick finds the reminders due since the last one, at most 15
minutes back, from the events store with series expanded over a day's
lookahead. All-day ones are worked out on the wall clock in the user's zone.
Each is claimed in `reminders_sent` (migration 4) before it is sent, so it goes
once. 745 tests with a fake clock. Live, the built server sent a real Web Push
to FCM in the tick after an event's "at the start" reminder fell due; no
phone was tried. The decision "No reminders in v1" in
[decisions.md](wiki/decisions.md) is replaced by "Reminders by Web Push, one
per event", and [overview.md](wiki/overview.md), [features.md](wiki/features.md)
and [architecture.md](wiki/architecture.md) caught up.

## [2026-10-27] done | Brief 13: the app lists in sibling repos

Brief 13 is built, once the agent
working in `wzd_auth` had finished. Its facts still held after Ward's briefs
34-38. In `wzd_auth` (`39ec172`), the README names shelfmark among the apps
with "Sign in with Ward" and almanac as registered for local development, the
screenshot's alt text drops its count, and the cutover table has rows for
shelfmark and almanac read from their server configs. In `shelfmark`
(`4d48bd4`), the obsolete "Redeploy Ward's UI" owner step is gone. Both are
local commits, not pushed. Flagged, not changed: Ward's console screenshot is
from 2026-10-09, its README still calls the move to its own host pending, and
the cutover table's satchel row predates Satchel's own host.

## [2026-10-27] decision | Push: DELETE stays 204, VAPID_SUBJECT stays a placeholder

The owner answered two questions from briefs 14-16. `DELETE
/api/push/subscriptions` keeps answering 204 with push off, as Satchel's does,
rather than brief 14's literal 404. `VAPID_SUBJECT` stays the placeholder until
the owner picks an address; production push needs the deploy to pass the keys
first (`docs/owner-setup.md` step 8). Recorded in
[decisions.md](wiki/decisions.md). The comment in `web/index.html` that said "no
service worker" now says the worker is for Web Push only.

## [2026-10-31] maintenance | README images retaken; the README names reminders

A README refresh pass with the readme-docs standard. The README still said version 1 has no reminders and that they were the first planned addition, though briefs 14-16 built them on 2026-10-27. It now lists push reminders in What it does and says they need the server's VAPID keys. All five images were taken again with `docs/images/demo-seed.mjs` on a scratch `DATA_DIR`: the event form now shows its bell field, set to 30 minutes before for the picture and not saved, and the overlays sit on Base UI since brief 12. `shots.md` records the Playwright capture. Checked: `npm ci`, the seed, `npm run dev` on port 5177 and the demo seed.

## [2026-11-01] maintenance | Briefs reset

Part of an estate-wide reset. The sixteen briefs in `briefs/done/` are folded
into the wiki and deleted, and the two promoted todos with them; brief
numbering restarts at 01. The old briefs read like the grilling that fed the
first corpus. The last commit that held them is `6327b86`: read one with
`git show 6327b86:corpus/briefs/done/04-repeating-events.md`. Brief numbers
in the entries above refer to that set.

New pages: [notifications.md](wiki/notifications.md) (briefs 14-16),
[overlays.md](wiki/overlays.md) (brief 12) and [web-app.md](wiki/web-app.md)
(the web side of briefs 05-10). [architecture.md](wiki/architecture.md) gained
the session gating and two workspace gotchas,
[recurrence.md](wiki/recurrence.md) the "following" on the first occurrence
rule, and the other pages lost their brief citations.
[status.md](wiki/status.md) is a per-area snapshot instead of a brief table,
and gained the open bug that the phone search field leaves the top bar's
buttons in tab order. Code comments no longer cite brief numbers.

## [2026-11-09] todo | Briefs 01-04: house style, Base UI conventions, Tailwind, server structure

The owner's calls of 2026-11-09 for every web app (Base UI 1.9.0 everywhere,
whole apps on Tailwind v4, the researched conventions enforced in each repo)
are filed as four briefs, in run order. 01 adopts the house style and the
quality harness: Prettier at Almanac's least-churn width (130: 333 lines in
70 files), `verbatimModuleSyntax` and `erasableSyntaxOnly` (one error, the
parameter property in `server/src/errors.ts`), the typed lint rules, `npm run
check` and `check:fast`, `.claude/rules/`, and a root `CLAUDE.md`. 02 brings
Base UI to the base-ui skill's rules: five imports outside a `ui/` folder,
the drawer without a title or `initialFocus`, and five hand-built widgets
(toast, two radio groups, the weekday toggles, the delete confirm). 03 moves
the fourteen stylesheets (3,412 lines) to Tailwind, with FullCalendar's CSS in
a cascade layer so its overrides can be utilities. 04 puts the server in
feature folders with zod route and response schemas; `occurrenceSchema`'s
`repeat.byDay` transform makes zod's encode throw, so the output needs a
transform-free shape first. No bump brief: `@base-ui/react` is pinned at
1.9.0 and the lockfile resolves it. Corrections to the skills library's
Almanac draft: 117 tokens in `tokens.css`, not 159; no dark selector is live.
`.planned-roots` gained `.claude` and `scripts`.

## [2026-11-10] revise | Briefs 01-05 follow the owner's grilling

The owner's answers and the technical calls of 2026-11-10 are folded into the
briefs. 01: `house-style` is vendored (a copy with a version header and a
`house-style:sync` script), so no git dependency and no Dockerfile change;
Prettier width 120 (502 lines in 93 files, from the table already measured)
instead of 130; `!` is a warning in tests; `considerDefaultExhaustiveForUnions`
on. 02: the phone drawer moves to Base UI's `Drawer` with a swipe to close
(Q40); the colour palette becomes a guarded `ToggleGroup`, so no
`ColorPicker` exception; form dialogs keep `disablePointerDismissal` (Q58);
parity is "close enough" (Q19). 03: a Light / Dark / System switch, light on a
first visit, `dark:` off `data-theme`, kept in `localStorage` beside the
sidebar's key (Q18); FullCalendar's CSS stays in the lazy chunk in its own
stylesheet (Q42); the 15 px root moves onto `body` (Q44); tests select by role
(Q62). 04: the entry rename changes the Dockerfile's `CMD` and needs no
vps-deploy edit (Q1); the error handler keeps Almanac's body (Q43);
`healthSchema` and `idParamsSchema` live server-side (Q55). New brief 05, a
redesign with Hallmark on the estate board (Q39). No measurement changed.

## [2026-11-11] build | Brief 01: the house style and its harness

Built on `main`. Vendored `house-style` 1.0.0 in `vendor/house-style/` with
`house-style:sync`; the twelve tool pins (exact); Prettier at 120 and one
reformat commit (90 files, listed in `.git-blame-ignore-revs`; the esbuild
bundle compare matched for every TypeScript and JavaScript file, and the only
CSS difference is hex case in `tokens.css`); `verbatimModuleSyntax` and
`erasableSyntaxOnly` (one error, `ApiError`'s parameter property; zero for
imports); the house ESLint config; `npm run check`, `check:fast` and
`check:conventions`; a root `CLAUDE.md` and `.claude/rules/`.

Measured before turning rules on (per rule, source and tests): no-floating-
promises 1 (`void` on Fastify's default parser call), no-misused-promises 0,
await-thenable 0, switch-exhaustiveness-check 0, no-unnecessary-type-assertion
2 + 11 (the 11 are `res.json() as T` in tests, now `res.json<T>()`),
consistent-type-imports 0, no-non-null-assertion 9 (all in
`reminders.test.ts`, fixed), no-redeclare 3 (a redundant `/* global */`
comment in `docs/images/demo-seed.mjs`, removed), vitest `expect-expect` 5
without `assertFunctionNames` and 0 with `expectError` named,
`n/no-process-env` 4 (a warning). Nothing passed 20, so nothing went to the
owner. Lint time with `projectService` 18.9-23.7 s against `project: true`
15.1-17.3 s on a first pair of runs, and 15.7 / 16.9 against 16.3 / 15.1
interleaved: a draw, so `projectService` stays. knip with the preset: 0
unused files, 0 unused dependencies once `@vite-pwa/assets-generator` (run by
hand for the icons, named by no script) is listed in `ignoreDependencies`;
22 unused exports and 10 unused types, as warnings.
dependency-cruiser: 7 `no-circular` errors (the route files import
`FeatureContext` from `app.ts`), lowered to a warning by name. Checkers, left
`--warn-only`: `check-base-ui` 19 (rule-3 5, rule-5 14), `check-structure` 31
errors (rule-3 4, rule-6 26, rule-1 1) and 7 warnings (rule-11).
Timings, warm: `check:fast` 4.9-5.6 s with one server file changed, 12 s with
one web file, 3 s with none; `npm run check` 41.8 s.

## [2026-11-11] build | Brief 02: Base UI by the conventions

Built on `main`. Every Base UI import is under `web/src/components/ui/`: `Dialog`,
`Menu` and `Popover` moved there, and `Drawer` (Base UI's, swipe left closes it),
`Switch`, `Toast` (a module-level manager, `showToast` unchanged), `ConfirmDialog`
(`AlertDialog`, shut while its action runs), `RadioGroup` (the time zone list,
with Home and End added), and `ToggleGroup` (the weekday toggles, and the guarded
palette) were added. `check-base-ui` went 19 to 14 errors, all rule 5 (brief 03);
rules 1-4, 6, 7 and 9-11 are 0. jsdom and Testing Library were added as root
devDependencies for the wrapper tests (745 to 771 tests). Before and after
screenshots at 1280 and 390 px show no change. See the brief's outcome note.

## [2026-11-11] build | Brief 03: the web app to Tailwind

Built on `main`, one commit per step. All fourteen stylesheets are gone; the app
has `web/src/styles/index.css` (the layer order, `@theme` with the 117 tokens in
Tailwind's namespaces, the page's base rules) and `web/src/calendar/fullcalendar.css`
(FullCalendar's two sheets in a `fullcalendar` layer under `components` and
`utilities`, and the Monarch palette). Tailwind 4.3.5, `@tailwindcss/vite`,
`clsx`, `tailwind-merge` 3.7.0. The 15 px root moved to `body`. FullCalendar is
styled through its class-name options; the markers `cal-mirror` and
`cal-highlight` stay. Repeated looks are class strings in
`web/src/components/looks.ts` and `web/src/event/looks.ts`. `better-tailwindcss`
is on, class order included; `check-base-ui` is strict with two exceptions in
`scripts/conventions.json`. A Light / Dark / System switch (account menu,
Theme…) was added, light on a first visit, kept in `localStorage`, set before
the first paint by a script in `web/index.html`. Revisited in
[wiki/decisions.md](wiki/decisions.md): "Base UI under the dialogs, popovers,
menus and drawer", "FullCalendar v7 draws day, week and month; the year view is
our own" (the Tailwind half no longer applies), and "Google Calendar's layout,
light only", now "…with a Light / Dark / System switch". Light screenshots at
1280, 390 and 1024 px (95 states): 84 are identical; the rest differ by the new
Theme… row in the account menu, the hover state a tap no longer leaves, and two
pixels under a link. Built, main CSS 45.28 kB (8.61 gzip) to 57.29 kB (11.31
gzip), the calendar's CSS 20.59 kB (4.52 gzip) to 19.34 kB (4.14 gzip), main JS
666.39 kB (214.20 gzip) to 717.71 kB (230.70 gzip).

## [2026-11-12] build | Brief 04: the server in the house code structure

Built on `main`, one commit per step. `server/src/` is now `server.ts` (the
only file that listens: `close-with-grace`, `connectionTimeout` 10 s,
`requestTimeout` 30 s, `keepAliveTimeout` 125 s, `trustProxy` loopback plus
`AUTH_TRUSTED_PROXIES`), `app.ts`, `config.ts` (the only reader of the
environment, now also of `.env`, the data folder and the seed settings),
`plugins/` (errors, the JSON body and sign-in, `fastify-plugin` wrapped,
registered in that order), `features/` (health, calendars, events,
occurrences, search, settings, push, reminders; each with an `index.ts` and
its own options type) and `lib/` (`ApiError`, `idParamsSchema`, the env-file
helper). The 16 routes declare their params, querystring, body and response
through `@fastify/type-provider-zod` 1.0.3 (with its peers `@fastify/swagger`
9.9.3 and `openapi-types` 12.1.3, `fastify-plugin` 6.0.1 and `close-with-grace`
2.5.0); Fastify stays on 5.12.7. zod moved 4.5.4 to 4.6.7 (the root override
too), one copy in the lockfile. `shared/` gained `storedRepeatSchema`, which
`occurrenceSchema` now uses; the input schemas are unchanged.
`check-structure`: before 31 errors and 4 warnings (rule-1 1, rule-3 4,
rule-6 26, rule-11 4), after 0 errors and 4 warnings (rule-11 4: three web
files and `features/events/service.ts`, 610 lines, left as the brief says); it
runs strict, and no `conventions.json` exception was needed. dependency-cruiser
has no override (no `no-circular` warning, 7 cycles before, none now);
`n/no-process-env` is an error. A deliberate import of
`features/events/store.js` from `features/search/` fails it.

The before-and-after JSON comparison: 70 replies captured through the built app
on a scratch database (every route, success and error, a weekly series with
chosen days created, edited with each scope, listed and searched, push on and
off), compared byte for byte, status, content type and length. 64 are
identical. **No field was dropped.** Six differ in one message: a request with
no body (nothing, or `Content-Type: application/json` with an empty body) to
a route that takes one used to answer "Invalid input: expected object,
received undefined" and now answers "...received null", because the provider
turns a missing body into `null`. `web/src/api.ts` never sends a bodyless
request to those routes. Two orderings also changed, on requests the web
doesn't make: a bad body on a missing or non-numeric id (`PATCH
/api/calendars/:id`, `PATCH /api/events/:id`) is now a 400 rather than a 404,
and a bad body on `PUT /api/push/subscriptions` with push off is a 400 rather
than a 404 (validation runs before the handler). New tests: the weekly
`byDay` round trip on `POST` and `PATCH /api/events`, `GET /api/occurrences`
and `GET /api/search`; a stripped field and a 500 `internal` with the fixed
message, and a thrown message kept out of the reply, for settings, calendars
and push (through `featureApp` on a faked store, and once on the real database
with a colour outside the palette); the health test; the shared schema's
encode test. 796 tests became 817.

The sign-in code moved in commit `ceb06ab` (moves and import paths only) and its
plugin wrapper in `0e66d87`; `server/vendor/` is untouched.
`docker build` was not run (local Docker gives an I/O error on builds). In its
place the built `server/dist/server.js` ran from a scratch folder with every
setting pinned: health 200, a signed-out request 401, SIGTERM exit 0 read from
the node PID. `npm run build` writes `server/dist/server.js`; the Dockerfile's
`CMD` names it.

## [2026-11-13] decision | Brief 05: the owner approved the redesign direction

The owner approved the redesign direction "The week and its day" on the estate
redesign board, with every question on the board standing as proposed. Its
desktop is ruled back to the familiar layout (a header band over a left column
and the grid); the runner-up was "Ultramarine week". The reopened decisions
(Google's layout and look, the fixed calendar colours, the shell) are recorded
in [decisions.md](wiki/decisions.md) when the build lands.

## [2026-11-13] build | Brief 05: the redesign

Almanac has its own look on the familiar layout: olive greys on raised cards, a moss accent, Sofia Sans and Sofia Sans Condensed, per-theme calendar colours (the store keeps the key; the web maps it), a 56 px header band over a 276 px column with the chosen day's list, a phone week strip over an agenda with a bottom view bar, the details as a bottom sheet on a phone, and the event form with visible labels. Recorded in [web/DESIGN.md](../web/DESIGN.md) and [decisions.md](wiki/decisions.md). Playwright specs (`web/e2e`) and `scripts/contrast.mjs` came with it; `npm run check` passes (824 tests, 66 contrast pairs). Not deployed. The outcome note is in [the brief](briefs/done/05-a-redesign-with-hallmark-on-the-estate-board.md).

## [2026-11-13] decision | The calendar feed: a read-only link out, no alarms

The owner's answer 5 of the backlog grill ("go with recommended") pulled the
todo forward: a private, read-only `.ics` feed of all the user's calendars,
alarms stripped, Web Push the one reminder. Promoted to
[brief 06](briefs/done/06-almanac-events-on-the-phone-calendar.md), with the
token, route, rate-limit, caching and writer calls written in. Recorded in
[decisions.md](wiki/decisions.md). That page passed 200 lines with the entry,
so its two conventions entries ("The house style, formatted and checked" and
"The server in the house code structure") moved unchanged to
[decisions-conventions.md](wiki/decisions-conventions.md); `corpus/CLAUDE.md`
still names only `decisions.md` as the one that wins over status.

## [2026-11-13] build | Brief 06: the calendar feed

Each user can turn on one private link, `/api/feed/<token>/almanac.ics`, from
the account menu's Calendar feed…; a phone's calendar app (ICSx⁵ on Android)
subscribes to it without a session. It holds every row as stored: one-offs in
UTC, all-day events as dates, series in their own zone with their `RRULE`,
`EXDATE`s and exceptions as `RECURRENCE-ID`s, a `VTIMEZONE` per zone from the
runtime's zone data, and never a `VALARM`. The token is 32 random bytes, kept
as its SHA-256 (`feed_tokens`, migration 5) and shown once; New link and off
end the old one; a wrong token is the plain 404. 30 fetches a minute per
address (`@fastify/rate-limit`, which now limits the 404 handler too), an
`ETag` and `304`, and the token redacted from the log. ical.js expands a
fixture week of the feed to exactly what `GET /api/occurrences` answers.
`npm run check` passes (882 tests); the Playwright feed spec passes. Not
deployed: `node cli.ts almanac all`. How it works:
[calendar-feed.md](wiki/calendar-feed.md); the outcome note is in
[the brief](briefs/done/06-almanac-events-on-the-phone-calendar.md).

## [2026-11-19] build | Brief 07: Ward 1.1.0, the password to link, a username that can change

Vendored ward-auth 1.1.0 (server and web copies, from 0.3.1). Link Ward and Unlink Ward open a small dialog that asks for the current password; Change username is a new account-menu dialog. Nothing is keyed by the username, so the rename route stays on. Not deployed: `node cli.ts almanac all`. The outcome note is in [the brief](briefs/done/07-linking-ward-asks-for-the-password-and-a-username-can-change.md).

## [2026-11-20] maintenance | The redesign's board page copied into the repo

The estate redesign board is a private canvas, so `design/estate-redesign/` now holds a copy of this app's page on it and the build behind it: the directions, the judges' and the controller's rulings, the critique, the token hand-off, the board's notes, the owner's decisions, the proposed screens (as HTML with renders, or as the board's own artboard sources), and today's shots from before the redesign. It is the design record of brief 05, which built it; its README says what each file is. Prettier and the Docker build skip the folder.

## [2026-11-24] todo | Brief 08 from the infra review of 2026-11-24

Filed from the estate's infra review. The image's `deps` stage installs only the server's closure instead of
every workspace (about 80 MB less build cache per cold build on the box), and every base is pinned to
`node:24.22.1-alpine`. The image that runs doesn't change. Ships with `node cli.ts almanac server`.

## [2026-11-24] brief | 08 The image's build stage installs only the server, on a pinned base

Built. `deps` runs `npm ci -w @almanac/server --include-workspace-root` (368 → 291 MB of `node_modules`; the
`deps` stage image 973 → 891 MB), and every stage is on `node:24.22.1-alpine`. The final image is 267 MB (265
before) and turned healthy on scratch data. Ready for deploy: `node cli.ts almanac server`. See
[briefs/done/08-the-images-build-stage-installs-only-the-server.md](briefs/done/08-the-images-build-stage-installs-only-the-server.md).

## [2026-11-29] brief | 09 The page sits on gray, not beige

Filed from the owner's ask of 2026-11-29: the neutral tokens move to the estate's cool grays; text and accent stay.

Built the same day. The neutrals are cool grays now: ground, surface, field and hairline come from the shared
table, and control and outline keep their old luminance. The page to surface gap is 5.2 (light) and 5.6
(dark) OKLCH points. The bar colour follows the ground in `web/index.html` and `web/src/layout/theme.ts`.
Shots are in `verify/2026-11-29-gray-not-beige/`. Ships with `node cli.ts almanac deploy`. See
[briefs/done/09-the-page-sits-on-gray-not-beige.md](briefs/done/09-the-page-sits-on-gray-not-beige.md).

## [2026-12-01] brief | Brief 10: Find the AI tells in Almanac's UI text

Filed from the owner's ask of 2026-12-01 to unslop the UIs, one research brief per project with an interface. It reads the UI text against the unslop skill's patterns, presents the findings in `wiki/ui-text.md`, and puts the proposed changes in a todo for the owner's go. No code changes. See [briefs/done/10-find-the-ai-tells-in-the-ui-text.md](briefs/done/10-find-the-ai-tells-in-the-ui-text.md).

## [2026-12-01] brief | Brief 10 widened to the look

The owner asked for the look as well as the words. The brief now also runs impeccable's detector over the UI source and reads the main screens against its product slop test; a change to an approved look is an Owner call. Its output moves to `wiki/ai-tells.md` and `todos/unslop-the-ui.md`. See [briefs/done/10-find-the-ai-tells-in-the-ui-text.md](briefs/done/10-find-the-ai-tells-in-the-ui-text.md).

## [2026-12-01] brief | Brief 10 done: AI tells in Almanac's UI text and look

Researched, no code changed. Words: 4 Change, 5 Owner, 15 Keep. Look: detector 0 hits on 128 files, 1 Change, 10 Keep. See [wiki/ai-tells.md](wiki/ai-tells.md) and [todos/unslop-the-ui.md](todos/unslop-the-ui.md); the todo waits for the owner's go. The brief is [briefs/done/10-find-the-ai-tells-in-the-ui-text.md](briefs/done/10-find-the-ai-tells-in-the-ui-text.md).

## [2026-12-02] brief | Briefs 11-17 filed from the owner's asks

The owner's asks of 2026-12-02, one brief each: 11 the view switch as one segmented control, search and white inputs; 12 a selected interval stays visible as a draft block; 13 a settings page (username, password, time zone, theme, phone notifications, calendar feed) reached from the account menu; 14 a notification centre with a bell (a stored list, a new table); 15 smoother transitions (sidebar width and opacity, overlay exits, a view fade) with a short research step; 16 import events from an .ics file (overrides the 2026-10-16 "no import" call); 17 research on a live Google Calendar link, which files its own build briefs. Nothing is built. The unslop todo's calendar feed row is folded into brief 13.

## [2026-12-02] brief | Brief 11 done: the view switch, the search field and the inputs

The view switch is one sunk segmented control (no border, raised selected segment), the phone ViewBar lost its accent ring, and inputs, selects and the search field are white in light via `--color-input` and `--color-input-edge`. See [wiki/decisions.md](wiki/decisions.md) and [briefs/done/11-the-view-switch-search-and-inputs-look-right.md](briefs/done/11-the-view-switch-search-and-inputs-look-right.md).

## [2026-12-02] brief | Brief 12 done: a selected interval stays visible

The selection is a draft block (accent tint, accent left edge) that survives Esc, an outside click and Close, and ends on another cell, a new drag, a save, More options, a view change or a second Esc. A click on it reopens quick create. Desktop only. See [briefs/done/12-the-selected-interval-stays-visible.md](briefs/done/12-the-selected-interval-stays-visible.md).

## [2026-12-02] brief | Brief 13 done: a Settings page

The avatar menu holds the username, Settings and Sign out; `/settings` has Account (username, password, Ward link), Time zone, Appearance, Phone notifications and Calendar feed as cards, with the zone list and the Ward link still in dialogs. See [briefs/done/13-a-settings-page-reached-from-the-account-menu.md](briefs/done/13-a-settings-page-reached-from-the-account-menu.md).

## [2026-12-02] brief | Brief 14 done: a notification centre with a bell

A bell beside the account button shows the unread count and opens the reminders Almanac has sent: a popover on a computer, the bottom sheet on a phone, with Mark all as read, Clear all, and a remove button on each item. Migration 6 adds the `notifications` table. The reminder timer writes a row in the same transaction as each claim, for every user with a reminder, and now runs when push is off. Ready for deploy with `node cli.ts almanac all`. See [wiki/notifications.md](wiki/notifications.md) and [briefs/done/14-a-notification-centre-with-a-bell.md](briefs/done/14-a-notification-centre-with-a-bell.md).

## [2026-12-02] brief | Brief 15 done: smoother transitions

The wide screen's sidebar tweens its width over 220 ms with its content fading, instead of vanishing in one frame. Popovers, menus, dialogs, the phone's sheet and form, the drawer and toasts play an exit on a dismissal (Esc, a click outside, the scrim, Close or Cancel); a choice still closes at once. The calendar, the year view and the phone's week agenda fade in over 150 ms on a view or range change. CSS only, under `motion-safe:`. No published motion values were found for Google Calendar, Fantastical or Notion Calendar; Material 3's tokens fit the brief's numbers, so none changed. Ready for deploy with `node cli.ts almanac deploy`. See [wiki/web-app.md](wiki/web-app.md), [wiki/overlays.md](wiki/overlays.md) and [briefs/done/15-smoother-transitions-for-the-sidebar-and-the-rest.md](briefs/done/15-smoother-transitions-for-the-sidebar-and-the-rest.md).

## [2026-12-02] brief | Brief 16 done: import events from an .ics file

Settings has an Import card: an `.ics` file (Google's export works), a calendar or a new one named after the file, a review of what it holds, then one transaction. Repeats outside the presets import as their first occurrence and are listed, as is a time zone Almanac doesn't know; migration 7 keeps each row's file `UID`, so a second import into the same calendar adds nothing. `ical.js` 2.2.1 is a production dependency now. The 2026-10-16 "no import" decision is overridden; the Base UI decision moved to decisions-conventions.md. Ready for deploy with `node cli.ts almanac all`. See [wiki/features.md](wiki/features.md) and [briefs/done/16-import-events-from-an-ics-file.md](briefs/done/16-import-events-from-an-ics-file.md).

## [2026-12-02] brief | Brief 17 done: research on a live Google Calendar link

Recommended: link a Google calendar by its secret address, fetched every 15 minutes into a read-only copy (one row per occurrence, 12 months back to 24 ahead), with no Google Cloud setup. Google's new Personal mode removes the 7-day token expiry, verification and the warning screen from the Calendar API route, which stays the fallback if the address proves stale. Filed brief 18 (the server) and brief 19 (the Settings card and the read-only display); the deploy entry moved to decisions-conventions.md. See [wiki/google-calendar-sync.md](wiki/google-calendar-sync.md) and [briefs/done/17-research-google-calendar-import-and-sync.md](briefs/done/17-research-google-calendar-import-and-sync.md).

## [2026-12-02] brief | Brief 18 done: the server keeps a read-only copy of a Google calendar

`POST /api/links` takes a Google calendar's secret address, or a public calendar's, and makes a calendar holding one row per occurrence from 12 months back to 24 months ahead. A tick a minute refreshes each link every 15 minutes, and `LINK_SYNC=off` turns it off. Sync now refreshes a link at most once a minute. Migration 8 adds `calendar_links`, where the address is stored plain and never sent back. A linked calendar's events answer 409 to every write and to an import, and carry no reminders. Search shows a linked series once. The 2026-11-13 feed decision changed: the feed now leaves linked calendars out (it held "every calendar"), the controller's call, which the owner may overrule. The old words are kept in decisions.md. Walked with the public Romanian holidays address. Ready for deploy with `node cli.ts almanac all`, best together with brief 19. See [wiki/google-calendar-sync.md](wiki/google-calendar-sync.md) and [briefs/done/18-the-server-keeps-a-read-only-copy-of-a-google-calendar.md](briefs/done/18-the-server-keeps-a-read-only-copy-of-a-google-calendar.md).

## [2026-12-02] brief | Brief 19 done: Settings links a Google calendar, and the views show it read-only

Settings has a Google Calendar card after Import: the steps in Google's words, a Secret address field, Link calendar, and one row per linked calendar with its status line, Sync now, Remove and, for a `not_found` error, Replace address. Linked calendars sit under "Other calendars" in the sidebar, keep show, hide, colour and Rename, and Remove replaces Delete. Their events can't be dragged, resized, edited or deleted from any view; the details show a lock and "Read-only. Change it in Google Calendar." Quick create, the event form and the Import card list My calendars only. Walked on the dev server with the public Romanian holidays address (three live fetches, none of a private address). Calendars now carry a required `linked`, so the deploy is `node cli.ts almanac all`, with brief 18. See [wiki/linked-calendars-ui.md](wiki/linked-calendars-ui.md), [wiki/features.md](wiki/features.md) and [briefs/done/19-settings-links-a-google-calendar-and-the-views-show-it-read-only.md](briefs/done/19-settings-links-a-google-calendar-and-the-views-show-it-read-only.md).

## [2026-12-11] brief | Brief 20 done: unslop Almanac's UI text

The signed-out message now reads "Your session ended. Sign in again."; the only-calendar refusal has one wording in the web and the server ("You can't delete your only calendar. Almanac needs at least one, so make another first."); the failed-load toast action says "Try again". The owner's six calls all kept today's text. Ready for deploy with `node cli.ts almanac all`. See [wiki/ai-tells.md](wiki/ai-tells.md) and [briefs/done/20-unslop-the-ui-text.md](briefs/done/20-unslop-the-ui-text.md).

## [2026-12-11] done | Brief 21: dependency install scripts run only when approved

e78c07b. house-style 1.7.0: `npm ci` fails on an install script `package.json` has not reviewed. root: denied `better-sqlite3`, `esbuild`. See [the brief](briefs/done/21-house-style-1-7-0-install-scripts-run-only-when-approved.md).

## [2026-12-12] todo | Brief 22 filed: security updates: Node 24.24.0, SQLite and the request parser

The owner asked for an audit of every dependency, not only npm's, with upgrades where there is a known fault, the end of support or a fix we need. Almanac's image runs a Node two security releases old, and `npm audit` reports 11 findings. [Brief 22](briefs/done/22-security-updates-node-24-24-0-sqlite-and-the-request-parser.md) has the versions, the reasons and the checks. The new versions were only resolved in a copy of the lockfile; nothing was installed or changed here.

## [2026-12-12] todo | Brief 23 filed: Node 26.15.0 and npm 11.21.3

The owner asked to move every repo to Node 26, and npm with it. [Brief 23](briefs/done/23-node-26-15-0-and-npm-11-21-3-in-the-image-and-locally.md) has the files and the versions; it comes after Brief 22. npm 11.21.3 comes with Node 26, and npm 12 waits for Node 27. In a trial run in a container, 15 web tests failed over Node's own `localStorage`; the brief has the cure. No code or version changed here.

## [2026-12-14] done | Brief 22: security updates for the dependencies

c77bc8a, e4ef68c, ab5e0d0. house-style 1.9.0, `better-sqlite3` 13.2.0, the lockfile's `minimatch`, `fast-uri` and `cross-spawn` moved; `npm audit` 0 (was 11); the image on Node 24.24.0. 1103 tests pass. Deploy once with Brief 23: `node cli.ts almanac server`. See [the brief](briefs/done/22-security-updates-node-24-24-0-sqlite-and-the-request-parser.md).

## [2026-12-14] done | Brief 23: Node 26.15.0 and npm 11.21.3

5587213. `.nvmrc`, the image, `engines` and `@types/node` moved to Node 26.15.0; Vitest turns off Node's own `localStorage`. 1103 tests pass, as in Brief 22. Deploy once with Brief 22: `node cli.ts almanac server`. See [the brief](briefs/done/23-node-26-15-0-and-npm-11-21-3-in-the-image-and-locally.md).

## [2026-12-20] done | Brief 24: the push helpers come from the vendored push library

ea2b89d. `push` 1.0.0 vendored into `web/vendor/push/` and `server/vendor/push/`; `subscription.ts` re-exports it, `sender.ts` and `deliver` run on it. The 41 push tests pass unchanged, 1103 in all. Built from the libraries branch that holds the library, not yet merged there. Deploy with brief 25: `node cli.ts almanac all`. See [the brief](briefs/done/24-the-push-helpers-come-from-the-vendored-push-library.md) and [wiki/notifications.md](wiki/notifications.md).

## [2026-12-20] done | Brief 25: the theme store comes from the vendored theme library

22cd303. `theme` 1.1.0 vendored into `web/vendor/theme/`; the options in `theme-options.ts`, the boot script put in `<head>` by `themeBoot`, `index.html` without its inline script. One deviation: `vite.config.ts` imports the options without `.ts`, since the extension fails the typecheck here; the outcome has the alternative. The theme e2e spec passes unchanged (12). See [the brief](briefs/done/25-the-theme-store-comes-from-the-vendored-theme-library.md) and [wiki/architecture.md](wiki/architecture.md).

## [2026-12-21] done | Brief 26: the sign-in words, the sign-in form and the origin check come from Ward 1.3.0

def6675. ward-auth 1.3.0 vendored; `messages.ts` is `authMessages("Almanac")`, `LoginView` runs on `useSignInForm`, `crossOriginWrite` on `sameOrigin`. Two sentences changed: `cancelled` and `no_local_password`. 1096 tests pass. Deploy: `node cli.ts almanac all`. See [the brief](briefs/done/26-the-sign-in-words-the-sign-in-form-and-the-origin-check-come-from-ward-1-3-0.md).

## [2026-12-21] done | Brief 27: house-style 1.10.0, the vendored check and fast check

6e874ef. house-style 1.10.0 synced; `check` and `check:fast` call the vendored runners, and `scripts/check.mjs` and `scripts/check-fast.mjs` are gone. Gate result unchanged. See [the brief](briefs/done/27-house-style-1-10-0-the-vendored-check-and-fast-check.md).

## [2026-12-22] security | Vite 8.3.8

From 8.3.5. GHSA-p4f5-76q4-ffq7 (critical): a dev server reachable from the network could be made to run code. Only the dev server and the build use Vite, so nothing needs a deploy. `npm run check` and the build pass.

## [2026-12-22] todo | Briefs 28 to 29 filed: an improvements sweep

Agents read this repo on 2026-12-22 for faults, dead code and structure, and each finding was read again in the code
before it became a brief. Nothing was built.

- [Brief 28](briefs/done/28-an-open-calendar-refreshes-when-you-come-back-to-it.md), An open calendar refreshes when
  you come back to it: events from a linked calendar or another device show without a reload.
- [Brief 29](briefs/done/29-push-1-1-0-and-a-sign-out-that-ends-the-reminders.md), push 1.1.0, and a sign-out that
  ends the reminders: the on/off flow moves to the shared library, and signing out removes the subscription.

## [2026-12-22] done | Dependencies: faulty packages moved

From a dependency audit. `semver` 6.3.1 to 6.3.2 and 7.8.5 to 7.8.6 (GHSA-rfgr-cjwv-66j6), in the lockfile only. The 7.x copies reach the server under `fastify` and `sharp`, which compare plugin and library versions with them, not outside input, so it ships with the next deploy. `npm run check` passes (1103 tests) and the build.

## [2026-12-22] todo | Briefs 30 to 34 filed: a deeper improvements sweep

An agent read this repo and ran it on made-up data, and each finding was checked again in the code before it became a
brief. Nothing was built.

- [Brief 30](briefs/done/30-a-monthly-event-moved-over-a-month-border-keeps-its-day.md), A monthly event moved over a
  month border keeps its day: moving a monthly or yearly event with "All events" puts it on the day you chose, in
  every month that has that day.
- [Brief 31](briefs/done/31-a-week-that-is-still-loading-doesnt-say-no-events.md), A week that is still loading
  doesn't say "No events": a week or a day that hasn't loaded says so, and the chosen day stays on the screen when its
  events arrive.
- [Brief 32](briefs/done/32-back-on-android-closes-what-is-open.md), Back on Android closes what is open: Android's
  Back closes the event form, the details or a menu before it leaves the page.
- [Brief 33](briefs/done/33-a-reminder-only-goes-to-events-of-its-own-kind.md), A reminder only goes to events of its
  own kind: a repeating event with both all-day and timed days no longer takes a reminder that doesn't fit, and the
  ones that did are repaired.
- [Brief 34](briefs/done/34-the-day-list-shows-the-right-times-for-longer-events.md), The day list shows the right
  times for longer events: a trip over several days no longer looks like two hours on each of them, and the "now" line
  sits below what is over.

Brief 28 was extended the same day: it comes after 31, covers the search results, and a refresh nobody asked for says
nothing when it fails.

## [2026-12-22] done | Brief 31: a week that is still loading doesn't say "No events"

The week list and the day card say "Loading…" until the server has answered for the range on the screen. A week that
never loaded shows only the message with "Try again"; a failed refresh keeps its rows under it. The list then scrolls
to the chosen day once the events are there. [Brief](briefs/done/31-a-week-that-is-still-loading-doesnt-say-no-events.md).

## [2026-12-22] done | Brief 28: an open calendar refreshes when you come back to it

Coming back to the page fetches the events again, at most once a minute. Without a network every view keeps what it
showed and says nothing. [Brief](briefs/done/28-an-open-calendar-refreshes-when-you-come-back-to-it.md).

## [2026-12-22] done | Brief 30: a monthly event moved over a month border keeps its day

A monthly or yearly series moved with "All events" repeats on the day it was moved to, also when the drag crosses a
month. Before, a drag from 1 May to 30 April gave "on the 31st" and nothing was left in April.
[Brief](briefs/done/30-a-monthly-event-moved-over-a-month-border-keeps-its-day.md).

## [2026-12-22] done | Brief 33: a reminder only goes to events of its own kind

In a repeating event with both all-day and timed days, a changed reminder stays with its own kind, and a day or series
that changes kind without a new one gets none. A migration sets the reminders that didn't fit to none, so those events
can be edited again. [Brief](briefs/done/33-a-reminder-only-goes-to-events-of-its-own-kind.md).

## [2026-12-22] fix | Brief 30 review: an occurrence moved later in the day, then made all-day

With "All events" or "This and following events" the series landed one day early (1 May went to 30 April). A change to
all-day now moves the rest of a series by calendar days only.

## [2026-12-22] done | Brief 34: the day list shows the right times for longer events

The phone week and the day card read "From 10:00", "All day" and "Until 12:00" on a longer event, and the now line no
longer sits above events that are over. [Brief](briefs/done/34-the-day-list-shows-the-right-times-for-longer-events.md).

## [2026-12-22] done | Brief 32: Back on Android closes what is open

On Android, Back closes the topmost dialog, sheet, popover, menu or list of times and leaves the page where it is.
Not tried on a real phone yet. [Brief](briefs/done/32-back-on-android-closes-what-is-open.md).

## [2026-12-22] done | Brief 29: signing out ends the reminders in that browser

The notifications card turns push on and off through the shared `push` 1.1.0 library, and a sign-out unsubscribes
the browser and deletes its row first. [Brief](briefs/done/29-push-1-1-0-and-a-sign-out-that-ends-the-reminders.md).

## [2026-12-23] todo | Briefs 35, 36 and 37, from the owner's answers

A linked event with no length shows as 15 minutes and a new end date keeps the deleted days
([35](briefs/done/35-no-length-shows-and-a-new-end-keeps-deleted-days.md)). The event form asks before it drops what was typed
([36](briefs/done/36-the-event-form-asks-before-it-drops-what-you-typed.md)). A sign-out that fails turns the reminders on
again ([37](briefs/done/37-a-failed-sign-out-keeps-the-reminders.md)).

## [2026-12-23] done | Brief 35: a linked event with no length shows, and a new end keeps the deleted days

A Google event that ends when it starts, or has no end, shows in a linked calendar as 15 minutes. Changing only the end
of a repeat for "All events" keeps the deleted days and the changed days the rule still has.
[Brief](briefs/done/35-no-length-shows-and-a-new-end-keeps-deleted-days.md).

## [2026-12-23] done | Brief 36: the event form asks before it drops what you typed

Esc, the ✕, Cancel and Android's Back ask before they close a form with something changed in it, and close it at once
when nothing was. [Brief](briefs/done/36-the-event-form-asks-before-it-drops-what-you-typed.md).

## [2026-12-24] done | Brief 37: a sign-out that fails keeps the reminders in that browser

After a sign-out that fails, push is turned on again in a browser that had it, or the notice says that it is off. A
second "Sign out" waits for that, five seconds at most.
[Brief](briefs/done/37-a-failed-sign-out-keeps-the-reminders.md).

## [2026-12-24] fix | A linked calendar's test no longer fails after midnight

`server/src/features/links/routes.test.ts` compared the window's first day with today in UTC, while the server takes
the day in the person's time zone, so the gate failed from 00:00 to 02:00 in Bucharest. The test now takes the day
from the sync time the server answers with. No server code changed.

## [2026-12-24] todo | Three sign-out cases that brief 37 left

Two tabs can leave the reminders on after a sign-out, Settings has the same race inside one tab, and an answer that
comes after five seconds can turn them on although the notice said off. Filed as
[a todo](todos/three-sign-out-cases-brief-37-left.md).

## [2026-12-24] todo | Briefs 38 to 39 filed: the open todos become briefs

The owner had the Backlog's open todos read on 2026-12-24 and asked for every item to be built, with two rules: stored
data stays as it is, and a person sees no difference without an approved drawing. Each item was checked again in the
code before it became a brief. Nothing was built.

- [Brief 38](briefs/done/38-a-late-answer-leaves-the-reminders-off-once-the-page-said-off.md), A late answer leaves
  the reminders off once the page said they are off: a turning on that ran out its five seconds stops, and an answer
  that still comes is taken back
- [Brief 39](briefs/done/39-turning-the-reminders-on-and-signing-out-take-turns.md), Turning the reminders on and
  signing out take turns: turning the reminders on and signing out take turns across the tabs of a browser

## [2026-12-25] done | Brief 38: a late answer leaves the reminders off once the page said they are off

Turning the reminders on again after a failed sign-out stops when its five seconds are over, and an answer that still
comes is undone, unless a newer turning on has begun. The card in Settings turns them on through
`web/src/account/actions.ts` now, so that a newer one is known.
[Brief](briefs/done/38-a-late-answer-leaves-the-reminders-off-once-the-page-said-off.md).

## [2026-12-25] done | Brief 39: turning the reminders on and signing out take turns

One Web Lock for all tabs of the browser: turning on holds it shared, a sign-out alone, from its look for a subscription
until the logout is answered. A sign-out waits five seconds at most, then takes the lock away, and the turning on that
lost it stops or is taken back. Without Web Locks the wait holds inside one tab, for the card in Settings too.
[Brief](briefs/done/39-turning-the-reminders-on-and-signing-out-take-turns.md).

## [2026-12-25] fix | The status page says Almanac is live

[status.md](wiki/status.md) still said nothing was deployed. The web app being served was built on 2026-12-22: it has the
calendar feed, the import, the linked calendars and Ward 1.3.0's sign-in words, and not brief 36's question about a
changed form. The API answers; the commit it runs wasn't checked.

## [2026-12-25] maintenance | ward-auth 1.4.0

`server/vendor/ward/` and `web/vendor/ward/` hold ward-auth 1.4.0, byte for byte the libraries repository's copy. No
code of Almanac changed: its public routes are named by their patterns. A session answer that isn't JSON, such as a
proxy's own page, shows "Almanac can't be reached" with Try again. It deploys with the next change.

## [2026-12-25] maintenance | The log has each request's path, without its query

A request's line has its method, path, host, caller, status and time. The query stays out, and with it what was typed
into the search and the one-time code of the way back from Ward. The line for a refused write from another origin has the
path too, and the calendar feed's address shows `<token>` in both ([calendar-feed.md](wiki/calendar-feed.md)). Server
deploy.

## [2026-12-27] todo | Brief 40 filed: the open todos become briefs

The owner had the Backlog's open todos read on 2026-12-27 and asked for every item to be built, with two rules: stored
data stays as it is, and a person sees no difference without an approved drawing. Each item was checked again in the
code before it became a brief. Nothing was built.

- [Brief 40](briefs/done/40-a-late-turning-on-takes-back-only-its-own-reminders.md), A turning on that comes too late
  takes back only the reminders it turned on itself: a turning on that was given up takes back its own subscription
  alone, and turning off gives up every one under way.

## [2026-12-27] done | Brief 40: a late turning on takes back only its own reminders

A turning on whose answer comes late compares the address it saved with the one the browser has, and takes back only its
own. So a failed sign-out in another tab keeps the reminders it turned on again, also when the late save fails. The
switch turns off through `turnPushOff` in `web/src/account/actions.ts`, which gives up every turning on under way in the
tab: on and then off ends off. Web only.
[Brief](briefs/done/40-a-late-turning-on-takes-back-only-its-own-reminders.md).

## [2026-12-31] maintenance | mise.toml beside .nvmrc

`mise.toml` names Node 26.15.0 beside `.nvmrc`, because mise doesn't read that file by itself. `mise install` and
`nvm install` now give the same Node, and a change of the version changes both files.
