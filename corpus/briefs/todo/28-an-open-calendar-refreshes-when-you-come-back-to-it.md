# Brief 28: An open calendar refreshes when you come back to it

**Depends on:** none.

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

## Decisions

All settled. None is open.

- **One listener for the whole app.** When the page becomes visible, it calls `notifyOccurrencesChanged()`.
- **At most once a minute**, so switching between two apps doesn't fetch each time.
- **What is on screen stays until the new answer is there.** A failed fetch keeps the old events. An open editor and
  an unsaved draft don't close or lose text.
- **No polling and no live channel.**

## Files you OWN

- `web/src/data/occurrences.ts`, `web/src/data/occurrences.test.ts`, the one place that installs the listener

## Files you must NOT touch

- The server, `web/src/calendar/` beyond what the third decision needs

## What to do

1. Read the four listeners (`occurrence-span.ts`, `CalendarArea.tsx`, `YearView.tsx`, `SearchResults.tsx`) and see
   what each does while it fetches.
2. Add the listener and test it with a fake clock.

## Acceptance

- Coming back after a minute fetches once. Coming back within the minute fetches nothing.
- With the event editor open and text typed, coming back leaves the editor as it was.
- `npm run check` exits 0. Deploy step: web only, the owner's.
