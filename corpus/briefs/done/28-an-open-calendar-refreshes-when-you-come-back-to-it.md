# Brief 28: An open calendar refreshes when you come back to it

**Depends on:** brief 31, which gives the week and the day card their rule for a failed refresh.

**Builder:** Sonnet: one listener.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by an improvements sweep over the estate's repos. The code was read again before filing. Line numbers
are from that day.

## Context

Almanac stays open on the phone for days. When you come back to it, it should show today's events and not the ones
from when you left.

The views fetch again only after `notifyOccurrencesChanged()` (`web/src/data/occurrences.ts`), and every caller of
that is a change made in this same tab. The server syncs a linked Google calendar every 15 minutes, and an event can
be added on another device. Neither shows until you change the range or reload. Settings and the clock already listen
for `visibilitychange` (`web/src/data/settings.ts:62`).

What a failed fetch does differs. The day card and the search results replace their rows by the error. The month and
the year view keep theirs and show a message that stays until it is closed.

## Decisions

All settled. None is open.

- **One listener for the whole app.** When the page becomes visible, it calls `notifyOccurrencesChanged()`.
- **At most once a minute**, so switching between two apps doesn't fetch each time.
- **What is on screen stays until the new answer is there.** A failed fetch keeps the old events. An open editor and
  an unsaved draft don't close or lose text.
- **A refresh that nobody asked for says nothing when it fails.** Without a network, every return to the page would
  otherwise leave a message. The next return tries again. A change that the person made still says when it failed.
- **No polling and no live channel.**

## Files you OWN

- `web/src/data/occurrences.ts`, `web/src/data/occurrences.test.ts`, the one place that installs the
  listener
- `SearchResults.tsx`, so that its old rows stay after a failed refresh. Brief 31 does the same for the day card

## Files you must NOT touch

- The server, `web/src/calendar/` beyond what the third decision needs

## What to do

1. Read the four listeners (`occurrence-span.ts`, `CalendarArea.tsx`, `YearView.tsx`, `SearchResults.tsx`) and see
   what each does while it fetches.
2. Add the listener and test it with a fake clock.

## Acceptance

- Coming back after a minute fetches once. Coming back within the minute fetches nothing.
- Without a network, coming back keeps the rows in the week, the day card, the month, the year and the search results, and
  shows no message.
- With the event editor open and text typed, coming back leaves the editor as it was.
- `npm run check` exits 0. Deploy step: web only, the owner's.

## Outcome (2026-12-22)

The commit ending `(brief 28)`. `refreshOnReturn()` in `data/occurrences.ts` is the one listener; the minute counts
from the page load, then from the last refresh. The change signal carries `quiet`, and the week and day card, the
calendar, the year and the search keep their rows on a failed quiet fetch. The calendar gives FullCalendar the last
answer for the same range back. In the search results a failed refresh after a change keeps the rows and shows a toast
with "Try again". Besides the files the brief lists, `occurrence-span.ts`, `CalendarArea.tsx` and `YearView.tsx`
changed: their listeners are where a failure is shown.

**Checks run:** `npm run check` exits 0. In a browser with stubbed data and requests aborted after the first load, the
week (phone and desktop), day, month, year and search kept what they showed with no message; typed text in the new and
edit forms stayed. **Owner steps:** `node cli.ts almanac deploy` from the `vps-deploy` checkout.
