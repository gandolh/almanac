# Brief 33: A reminder only goes to events of its own kind

**Depends on:** none. 30 edits the same server file. Build them one after the other.

**Builder:** Sonnet: one rule in the server, a small migration and their tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by the second, deeper improvements sweep over the estate's repos. The code was read again before
filing. Line numbers are from that day.

## Context

In a repeating event where one day is all-day and another has a time, "All events" copies the reminder to both. The
day it doesn't fit can no longer be edited.

All-day events have their own reminders ("on the day at 09:00") and events with a time have theirs ("10 minutes
before"). `inherited`, `spreadFields`, `updateAll` and `updateFollowing` in
`server/src/features/events/service.ts:292-348` and `:370-432` copy the value without looking at the kind. Take an
all-day "Leave" every Monday, with one Monday changed to 10:00 to 12:00:

- **"On the day at 09:00" for all events.** The timed Monday shows "Reminder: -9 hours before" and no reminder comes
  for it. The form shows "None". Every later change to that Monday, even its title, fails with "reminderMinutes: must
  be null or one of 0, 5, 10, …".
- **"10 minutes before" for all events, set on the timed Monday.** All the all-day Mondays get it too. Their reminder
  comes at 23:50 the night before, and the series can't be renamed any more.

It also happens without a reminder being chosen. When a series is switched to all-day from a day whose own reminder is
"None", the series keeps its old "10 minutes before". A "This and following events" switch leaves a later day with its
own old reminder.

## Decisions

All settled. None is open.

- **A changed reminder goes to the event you edited and to the events of the same kind that had the old value.**
  Events of the other kind keep theirs.
- **An event that changes kind without a new reminder gets none.** That is today's rule for a single event
  (`corpus/wiki/notifications.md`, "Switching kind"). It now holds for the series and for the later days that switch
  with it.
- **A migration sets the reminders that don't fit to none.** Nobody chose them, and they block editing.
- **The check in `shared/src/event.ts` stays as strict as it is.**

## Files you OWN

- `server/src/features/events/service.ts`, `server/src/features/events/service.test.ts`
- `server/src/db/migrations.ts`, `server/src/db/migrations.test.ts`
- `corpus/wiki/notifications.md`, the "Edit scopes" line

## Files you must NOT touch

- `shared/src/event.ts`, the web app, `server/src/features/reminders/`

## What to do

1. Write the four cases from the Context as failing tests. After each one, change the title of every event in the
   series.
2. Fix the places that copy a reminder, with one helper on `remindersFor`.
3. Add the migration. An event without a reminder and one with a fitting reminder don't change.

## Acceptance

- After each of the four cases every reminder fits its event, and every title change answers 200.
- The existing tests under "a series' reminder" pass unchanged.
- A database with both kinds of misfit opens with those reminders set to none and the rest as they were.
- `npm run check` exits 0. Deploy step: server only, the owner's. It has a migration.

## Outcome (2026-12-22)

The commit ending `(brief 33)`. In the events service, `seriesReminder` decides the series row's reminder and
`inherited` the other exceptions', both by the kind of the edited event; `fitting` clears one that doesn't fit
`remindersFor`. A later day that changes kind with "This and following events" takes the new reminder when one was
chosen and it had the series' old value, and none otherwise.

The migration sets `reminder_minutes` to NULL on every row (one-off, series or exception) whose value isn't in its
kind's list. No row is removed and nothing else on a row changes.

**Checks run:** `npm run check` (exit 0). The migration test builds a database at the previous schema version with
both kinds of misfit and opens it. **Owner steps:** `node cli.ts almanac server` from the `vps-deploy` checkout; the
server migrates on start.
