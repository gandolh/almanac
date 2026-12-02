# Brief 14: A notification centre with a bell

**Depends on:** brief 13 (the push switch moves to the settings page and the menu loses its Notifications entry).

**Builder:** Opus. It adds a table, routes, a change to the reminder timer and a top-bar component.

**Before you start:** run `brief-board guide` (the repo's `CLAUDE.md` says so).

Filed 2026-12-02. A bell in the top bar with an unread badge opens a panel that lists the reminders Almanac has sent, with mark read and clear.

## Context

The owner on 2026-12-02: "Notifications should be a notification center component."

What notifications exist today ([wiki/notifications.md](../../wiki/notifications.md)): one kind. Each event can have one reminder; a minute timer (`createReminders` in [server/src/features/reminders/timer.ts](../../../server/src/features/reminders/timer.ts)) finds due occurrences for users who have a push subscription, claims each in `reminders_sent`, and sends a Web Push built by `reminderPayload` in `message.ts` (`title` like "Dentist, 14:30", `body` the location, `url` the day page). Nothing is kept: a reminder that the phone drops, or one that fires while the user has no push subscription, leaves no trace. The top bar has no bell; "Notifications" in the account menu opens the dialog with the push on/off switch ([account/Notifications.tsx](../../../web/src/account/Notifications.tsx)), which brief 13 moves onto the settings page.

So the centre needs somewhere to read from: a stored list.

## Decisions

All settled. None of them is open.

- **A new table `notifications`**, added as the next migration in [server/src/db/migrations.ts](../../../server/src/db/migrations.ts): `id` integer primary key, `user_id` → `auth_users(id)` ON DELETE CASCADE, `kind` text CHECK in (`reminder`), `title`, `body`, `url` (the day path, as in the push), `event_id` nullable → `events(id)` ON DELETE SET NULL, `created_at` (epoch ms, indexed with `user_id`), `read_at` nullable. Kinds are a list so a later kind (an import result, a sync error) needs no migration shape change. Update `wiki/data-model.md`.
- **The timer writes a row for each reminder it claims**, with the same title, body and url as the push, in the same step as the claim. The push is sent as today. The timer now also covers users who have no push subscription but have events with reminders: iterate the users that have at least one event with `reminder_minutes` set (one query), not only `subscriptions.userIds()`, and send the push only where a subscription exists. A reminder therefore shows in the centre whether or not push is on. Rows older than 30 days are pruned by the same tick, and a user keeps at most 200 (the oldest go first).
- **Routes**, under the existing authenticated API prefix, each with a zod schema and the repo's error body: `GET /api/notifications` (the newest 50, `{ items, unread }`), `POST /api/notifications/read` (`{ ids }` or `{ all: true }`), `DELETE /api/notifications` (clear all) and `DELETE /api/notifications/:id`. Everything scoped to the user; a foreign id answers 404 as the other features do.
- **The bell**: an icon button in the top bar beside the account menu ([layout/TopBar.tsx](../../../web/src/layout/TopBar.tsx)), `aria-label="Notifications"` with the unread count in the label ("Notifications, 3 unread"), and a badge (a pill with the count, `99+` above 99, hidden at 0) in `--color-accent` with `--color-on-accent`, which meets 4.5:1. It uses `ICON_BUTTON`. It is also in the phone top bar.
- **The panel** is a Base UI `Popover` (through [components/ui/Popover.tsx](../../../web/src/components/ui/Popover.tsx)), 360 px wide, max height 70 vh, scrolling inside; on a phone it is the existing `Sheet`. Content: a header "Notifications" with two text buttons, "Mark all as read" and "Clear all" (disabled when there is nothing to act on; "Clear all" asks no confirmation since a reminder is disposable); a list of items, newest first, each with the title, the body when there is one, a relative time ("5 min ago", "Yesterday"), and an unread dot with a tinted row. Activating an item marks it read and goes to its day (`navigate`), closing the panel. A trailing "x" button on each item removes it. The empty state reads "No notifications yet. Reminders you set on events show up here." Opening the panel does not mark everything read by itself.
- **Staying current**: the web store fetches on load, when the tab becomes visible, and every 60 seconds while visible (the timer's own tick is a minute); the badge updates from the same fetch. No websocket and no service-worker message: the cost is a small GET a minute, and a push the user has just received is in the list at the next tick.
- **Settings**: the card from brief 13 stays "Phone notifications" (the push switch). The bell is not hidden when push is off.
- **Not in this brief**: other kinds of notification, email, a "snooze". Keep the kind list ready for them.

## Files you OWN

- `server/src/features/notifications/` (new: store, routes, schema, tests), [server/src/features/reminders/](../../../server/src/features/reminders/) (the timer, its tests), [server/src/db/migrations.ts](../../../server/src/db/migrations.ts) and its test, the server's route registration
- `shared/src/` for the notification schema
- `web/src/notifications/` (new: the store, the bell, the panel, tests), [layout/TopBar.tsx](../../../web/src/layout/TopBar.tsx)
- `corpus/wiki/notifications.md`, `data-model.md`, `architecture.md` (the routes), `features.md`, `log.md`, this brief's outcome

## Files you must NOT touch

- The push sender and service worker beyond what the timer needs, the settings page cards (brief 13) except to rename the notifications card, the calendar views.

## Steps

1. Migration, store and routes with tests (list, mark read, clear, foreign id 404, the caps).
2. The timer: iterate users with reminders, write the row with the claim, send push only for subscribers; update its tests, including a user without a subscription.
3. The web store and the bell with its badge, then the panel (popover on desktop, sheet on phone).
4. A short walk with seed data: create an event with a reminder a minute ahead, wait for the tick, see the badge and the row; mark read; clear.
5. Shots at 1280x800 light and 390x844 dark: the bell with a badge, the open panel with three items (one unread), the empty panel.
6. Update the wiki pages named above.

## Acceptance

- [x] A due reminder creates one `notifications` row whether or not the user has a push subscription, and the push still goes only to subscribers. The claim-before-send rule still holds (no duplicate row on a second tick).
- [x] The bell shows the unread count; the panel lists, marks read (one and all), removes one and clears all; a foreign id answers 404.
- [x] The panel is operable by keyboard (Base UI focus handling; Esc closes) and has no contrast failure in light or dark, checked in the shots.
- [x] The server and web tests for the changed code pass; no new full-suite requirement.
- [x] `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts almanac all` from the vps-deploy checkout (server and web both change; the migration runs at start).

## Owner decisions

- Asked 2026-12-02 (owner): "Notifications should be a notification center component."
- The controller's calls: a stored list in a new table (the only way a centre can show what was sent), the poll rather than a push channel, the 30 day and 200 row caps, and no confirmation on "Clear all".

## Outcome (2026-12-02)

Built as specified, with the deviations below. Commits bc852e4, 39a97e7, 501bfd9, f6c4e2d, 371fc6d, 3cef9ca, edb3223. Ready for deploy with `node cli.ts almanac all`.

- **Server.** Migration 6 adds `notifications` as the brief lists it, indexed on (`user_id`, `created_at`) and on `created_at`. `server/src/features/notifications/` holds the store and the four routes, with their schemas in `shared/src/notifications.ts`. `GET` answers the newest 50 and the count of every unread row. An id that isn't the caller's answers 404 on `DELETE /:id`, and on `POST read` it makes the whole list a 404 that marks nothing. The API sends `createdAt` as an ISO instant and `read` as a boolean, and leaves `event_id` out since nothing reads it.
- **Timer.** It walks the users who have an event with a reminder (`reminders/users.ts`, one query). `SentLog.claim` takes the row write as a callback in the same transaction, so a second tick writes no second row and a failed write leaves no claim. The push goes only to subscribers. Each tick drops rows older than 30 days.
- **Web.** `web/src/notifications/` holds the store (`createResource`, reset on sign-out, changes applied before the request, a 404 taken as already gone), the poll (on mount, every 60 s while visible, on return to the tab), `NotificationBell` and `NotificationList`. The bell sits before `AccountMenu` in `TopBar`, on every layout and on the Settings page.
- **Walk.** A real server on a scratch data folder and account, push off. An event two minutes out with the reminder "at the start" showed on the bell at the next tick ("Walk check, 15:03", "Kitchen", "Just now"). Opening it marked it read, a reload agreed, and Clear all left the server's list empty.
- **Shots.** `corpus/verify/2026-12-02-notification-centre/` has the bell, the panel with three items (one unread) and the empty panel at 1280 light and 390 dark, plus one from the walk. Every text pair on the panel measures 5.77:1 or better; the lowest is the time on an unread row in light.
- **Checks.** `npm run check` exit 0 (942 tests). On the light project, the notifications, phone, focus, first-screen and settings specs passed (40). `bash corpus/lint.sh` exit 0.

Deviations:

- The timer used to start only with push on (`startReminders`). It now starts whenever `REMINDER_TIMER` isn't `off` (`server/src/features/reminders/index.ts:23`), or the centre would stay empty on a server without VAPID keys, as production is today.
- Migration 6 also adds a partial index, `events_user_reminder` on `events (user_id) WHERE reminder_minutes IS NOT NULL`, for the timer's per-minute user query (`server/src/db/migrations.ts:122`).
- The 200-row cap is trimmed on each insert, in the store (`server/src/features/notifications/store.ts:77`), not by the tick; the 30-day prune is the tick's.
- Files outside the owned list: `web/e2e/fixtures.ts` (the stub answers `/api/notifications`, empty unless a spec asks for the three fixture items; without it every spec would get a 404 from the bell), `web/e2e/notifications.spec.ts` (new) and `web/e2e/shots.spec.ts` (three shots).
- "Mark all as read" and "Clear all" are text buttons built from the Button's `danger` variant with the accent ink (`web/src/notifications/NotificationList.tsx:12`); the Button has no text variant.
- `account/Notifications.tsx` is the push switch and didn't fit the list, so the bell and panel are new components; the Settings card was already "Phone notifications" and stays, as the brief says.
- Closing the panel returns focus to the bell only when focus fell to the page (`web/src/notifications/NotificationBell.tsx:43`), so a click on another control keeps its focus.

Left: a real phone push (production push is still off). A second kind of notification needs a migration that rebuilds the table, since SQLite can't widen a CHECK.
