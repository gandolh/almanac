# Brief 31: A week that is still loading doesn't say "No events"

**Depends on:** none. Brief 28 needs the same rule for a failed refresh, so build this one before it. 34 touches the
same two components. Build them one after the other.

**Builder:** Sonnet: one hook, two components and their tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by the second, deeper improvements sweep over the estate's repos. The code was read again before
filing. Line numbers are from that day.

## Context

On the phone, a swipe to another week shows "No events" under all seven days until the server answers. When the load
fails, it stays like that.

`useOccurrenceSpan` in `web/src/data/occurrence-span.ts:17-48` keeps the status `ready` and the rows of the old week
while it fetches the new one. The week list drops those rows, because they are from other days, and finds nothing for
the new ones. On a slow connection a full week looks free for seconds.

Two more things follow from it:

- **A failed load looks like a free week.** `web/src/layout/WeekAgenda.tsx:111-145` puts "Your events couldn't be
  loaded" above Monday and still writes "No events" under each day. The list has scrolled to the chosen day, so the
  message is above the top of the screen.
- **The chosen day slides away.** The list scrolls to the chosen day while the days are short. The events then push it
  down, and it doesn't scroll again. With ten events on Wednesday, Thursday's card went from 290 to 729 pixels from
  the top on an 844 pixel screen.

The day card beside the calendar on a computer (`web/src/layout/DayCard.tsx`) uses the same hook and says "No events"
while a newly chosen day loads.

## Decisions

All settled. None is open.

- **The hook remembers which range its rows are for.** When that isn't the range asked for, it returns the status
  `loading` and no rows.
- **A refresh of the same range keeps its rows and the status `ready`**, so a saved event doesn't make the list blink.
- **While it loads, both lists say "Loading…"**, the text the week list already has.
- **When a range has never loaded and the load fails, only the message with "Try again" shows.** The seven day cards
  don't. The strip with the days stays, so you can go to another week.
- **When a refresh of a range that is on the screen fails, its rows stay under the message**, in the week list and in
  the day card.
- **The list scrolls to the chosen day when its events have arrived.** The effect in `WeekAgenda.tsx` already does
  that once the status is right.

## Files you OWN

- `web/src/data/occurrence-span.ts` and a new test beside it
- `web/src/layout/WeekAgenda.tsx`, `web/src/layout/DayCard.tsx`

## Files you must NOT touch

- `web/src/data/occurrences.ts`, `web/src/calendar/`, the server

## What to do

1. Write a test of the hook in jsdom with a fetch you can hold back: another range, the same range again, a failure on
   each.
2. Change the hook, then the two components.
3. Look at the phone size with the request held for three seconds, and with the request failing.

## Acceptance

- After a swipe, "No events" shows under a day only when the server has answered for that week.
- With the request failing, the message is on the screen without scrolling and no day says "No events".
- After the answer, the chosen day's card is right under the strip.
- Saving an event in the week on the screen shows no "Loading…".
- `npm run check` exits 0. Deploy step: web only, the owner's.

## Outcome (2026-12-22)

The commit ending `(brief 31)`. `useOccurrenceSpan` remembers the range and time zone its rows answer and returns
`loaded` beside the status; the week list and the day card follow it. While a week isn't loaded, the strip's day
buttons are also labelled with the date alone, not "no events".

**Checks run:** `npm run check:fast` and the new hook test; at 390 by 844 with stubbed data, the request held three
seconds (seven "Loading…", then Thursday's card just under the strip) and failing (the message alone, at the top).
The full `npm run check` ran once after brief 28. **Owner steps:** `node cli.ts almanac deploy` from the `vps-deploy`
checkout.
