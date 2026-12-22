# Brief 30: A monthly event moved over a month border keeps its day

**Depends on:** none. 33 edits the same server file. Build them one after the other.

**Builder:** Sonnet: one function in the server and its tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by the second, deeper improvements sweep over the estate's repos. The code was read again before
filing. Line numbers are from that day.

## Context

A monthly event dragged from 1 May to 30 April with "All events" disappears from April, and from every other month
with fewer than 31 days.

`updateAll` in `server/src/features/events/service.ts:335-341` moves the first event of the series by as many days as
the drag, and takes the day of the month from that result. A rent series that starts on 1 January moves one day back
to 31 December. The rule becomes "on the 31st", so nothing is left on 30 April, where the event was dropped. The
answer is 200 and no message shows. Its reminders are gone in those months too.

A yearly event does the same. A birthday on 1 March since 2024, moved to 28 February in 2027, becomes "on 29 February"
and shows only in leap years.

"This and following events" gets this right, because it takes the day from the event that was moved.

## Decisions

All settled. None is open.

- **The day you move it to becomes the day of the series.** Moved to 30 April, the event repeats on the 30th. A yearly
  event takes both the day and the month.
- **The day comes from the occurrence's own slot, moved as far as the edit moved it.** For an occurrence that was
  already moved on its own, that keeps today's rule in `corpus/wiki/recurrence.md` ("moves the series by as far as the
  edit moved the occurrence").
- **The first month moves by as many months as the occurrence did.** 1 May to 30 April is one month back, so a series
  from 1 January starts on 30 December. A yearly series moves by years in the same way.
- **When the first month doesn't have that day, the series starts in the next month that does.**
- **Months without the day are still skipped**, as the wiki says today.
- **A move inside one month gives the same result as today.** So do daily and weekly repeats, a changed repeat, and
  "This and following events".

## Files you OWN

- `server/src/features/events/service.ts`, `server/src/features/events/service.test.ts`
- `corpus/wiki/recurrence.md`, one line under "As built"

## Files you must NOT touch

- `shared/src/repeat.ts`, `server/src/features/events/expand.ts`, the web app

## What to do

1. Write the failing tests first: monthly from 1 January with 1 May moved to 30 April, the same with a time and a
   count of 6, monthly with 1 March moved to 28 February, yearly since 1 March 2024 with 2027's moved to 28 February.
2. In `updateAll`, work out the start of a monthly or yearly series from the moved day when the repeat itself didn't
   change.
3. Add the rule to the wiki page.

## Acceptance

- In each of the four tests the event is on the day it was moved to, and in every later month or year that has that
  day.
- The series with a count still has 6 events.
- A move from 31 March to 1 April gives the 1st of every month, as today.
- No existing test changes.
- `npm run check` exits 0. Deploy step: server only, the owner's.

## Outcome (2026-12-22)

The commit ending `(brief 30)`. `movedStart` in the events service gives a monthly or yearly series its new first
start and the day its rule is made from, when the repeat itself didn't change. Besides the brief's four cases, one
test covers a series whose first month doesn't have the new day, and one the move from the 31st to the 1st.

A series already broken by the old code (moved over a month border before the deploy) keeps its rule; moving it
again with "All events" sets the day.

**Checks run:** `npm run check:fast`, the service tests (51). The full `npm run check` ran once after brief 33.
**Owner steps:** `node cli.ts almanac server` from the `vps-deploy` checkout.
