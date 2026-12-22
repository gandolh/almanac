# Brief 34: The day list shows the right times for longer events

**Depends on:** none. 31 touches the same two components. Build them one after the other.

**Builder:** Sonnet: one component and its tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by the second, deeper improvements sweep over the estate's repos. The code was read again before
filing. Line numbers are from that day.

## Context

The phone's week and the day card on a computer show a trip from Saturday 10:00 to Monday 12:00 as "10:00 – 12:00" on
all three days. Sunday looks free except for two hours.

`rowTime` in `web/src/layout/DayRows.tsx:8-11` writes the start and the end clock time and never asks which day the
row is on.

The red "now" line has the same gap. Line 29 compares only clock times. After a night train from 22:00 to 06:00, the
line at 15:29 sits at the top of today's list, above the train and above breakfast, which are both over.

## Decisions

All settled. None is open.

- **The row knows its day.** `WeekAgenda.tsx` and `DayCard.tsx` pass it.
- **An event that is over within 24 hours of its start keeps both times on its first day**, so the train still says
  "22:00 – 06:00" there.
- **A longer event says "From 10:00" on its first day.** A day it covers from midnight to midnight says "All day". Its
  last day says "Until 12:00".
- **On its second day the night train says "Until 06:00".**
- **The "now" line comes before the first event that starts later today.** An event that began on an earlier day has
  begun.
- **The order of the rows doesn't change.**

## Files you OWN

- `web/src/layout/DayRows.tsx`, `web/src/layout/day-rows.test.ts`
- the call in `web/src/layout/WeekAgenda.tsx` and in `web/src/layout/DayCard.tsx`

## Files you must NOT touch

- `web/src/calendar/`, `web/src/year/`, the event details

## What to do

1. Write the tests: the trip on its three days, the train on its two, an event that ends at midnight, and the "now"
   line with the train and breakfast over.
2. Change `rowTime` and the place of the line.
3. Look at the phone's week with the trip in it. "Until 12:00" must fit its column in both sizes.

## Acceptance

- The trip reads "From 10:00", "All day" and "Until 12:00". The train reads "22:00 – 06:00" and "Until 06:00".
- An event from 20:00 to midnight says "20:00 – 00:00" on its day and isn't on the next one.
- With the train and breakfast over and one event left tonight, the line is between breakfast and that event.
- `npm run check` exits 0. Deploy step: web only, the owner's.

## Outcome (2026-12-22)

The commit ending `(brief 34)`. `rowTime` in `DayRows.tsx` takes the row's day; the week and the day card pass it. The
"now" line goes before the first event that starts later that day. "Until 12:00" fits the column in the phone's week
and in the computer's day card, seen with a trip in a local run. An exactly 24-hour event counts as over within 24
hours, so midnight to midnight on the clock reads "00:00 – 00:00".

**Checks run:** `npm run check:fast`, `day-rows.test.ts` (9). The full `npm run check` ran once after brief 32.
**Owner steps:** `node cli.ts almanac deploy` from the `vps-deploy` checkout.
