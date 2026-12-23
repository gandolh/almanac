# Brief 35: A linked event with no length shows, and a new end date keeps the deleted days

**Depends on:** none.

**Builder:** Sonnet: two small changes in the server and their tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from the owner's answers of that day to two questions of the improvements sweep. The code was read
again before filing. Line numbers are from that day.

## Context

Two things that vanish today will stay in the calendar.

**A Google event with no length.** Google lets an event end when it starts. In a linked calendar Almanac leaves such an
event out, and only the server's log counts it. `endOf` in `server/src/features/import/fields.ts` answers a problem for
a timed event that ends at its start (`:47`), has a length of zero (`:56`) or has no end at all (`:60`). `readBlock` in
`server/src/features/links/expand.ts:91` drops every event with a problem.

**A deleted day of a repeat.** A person deletes one Monday of a weekly event. Later they change only when the repeat
ends, for "All events", and the deleted Monday is back. `updateAll` in `server/src/features/events/service.ts:364`
removes every changed day and every deleted day (`:409-410`) whenever the repeat changed at all. "This and following"
keeps the ones that still fit (`:482`, `:487`).

## Decisions

All settled. None is open.

### The event with no length

- **It shows with a length of 15 minutes from its start.** This is the owner's answer, 2026-12-23. 15 minutes is also
  the step of the form's time list (`web/src/event/editor-state.ts:106`).
- **All three cases count as no length:** an end equal to the start, a length of zero, no end. A one-off event, every
  occurrence of a series and a changed occurrence are treated alike.
- **Only a linked calendar does this.** The import of a file keeps its line "malformed", because its review tells the
  person about the event before anything is saved. So `endOf` marks the three cases, and `links/expand.ts` decides.
- **An event that ends before it starts, one with an end nobody can read, and one that mixes a date and a time stay out**
  and stay counted. Those are faults in the file, not a missing length.
- **All-day events don't change.** One with no end already takes one day (`fields.ts:43`, `:59`).
- **No migration, and nothing forces a new sync.** A calendar that didn't change in Google is skipped until its window
  moves, which happens daily (`server/src/features/links/service.ts:187`), so these events appear by the next day.

### The deleted days

- **Changing only the end of a repeat for "All events" keeps the deleted days deleted.** This is the owner's answer,
  2026-12-23. The end is "never", a date or a number of times.
- **It keeps the changed days as well**, those the new rule still has. The wiki already promises it: "Exceptions stay
  unless the change moves the times" (`corpus/wiki/recurrence.md:43-44`). A changed day past the new end is removed.
- **A deleted day past the new end stays in the list of deleted days**, so a repeat that is shortened and later made
  longer again doesn't bring it back.
- **A change of the times, the days or the frequency works as today**, also when the end changes with it.
- **"Only the end changed" is decided on the rule**, not on what the browser sent: the two repeats without their end
  give the same RRULE. The new one is read at `next.start` and the old one at `target.key`. For a monthly occurrence
  that was moved to another day the two differ, and that stays a new repeat, as today.
- **An end that leaves no occurrence is refused** with the words the server already has: `repeat: ends before it first
  happens` (`service.ts:196`). Otherwise a series whose first days are all deleted could stay in the database with
  nothing to click.

## Files you OWN

- `server/src/features/import/fields.ts`: the `End` type and `endOf`
- `server/src/features/links/expand.ts`, `server/src/features/links/expand.test.ts`
- `server/src/features/events/service.ts`, `server/src/features/events/service.test.ts`
- `corpus/wiki/recurrence.md`, `corpus/wiki/status.md`, `corpus/wiki/features.md`: the lines named below

## Files you must NOT touch

- `server/src/features/import/parse.ts` and its test, `web/`, `shared/`

## What to do

1. In `fields.ts` give the problem side of `End` an optional `noLength?: true`, and set it in the three cases above.
   The sentences stay.
2. In `readBlock` turn a problem with `noLength` into an end 15 minutes after the start, through one named constant.
   Every other problem still returns `undefined`.
3. Test it in `links/expand.test.ts`: `DTEND` equal to `DTSTART`, no `DTEND`, `DURATION:PT0S`, a weekly series with no
   length, and a changed occurrence with no length. An event that ends before it starts is still skipped and counted.
4. In `service.ts` add a helper beside `sameRepeat` (`:140`) that compares two repeats with their end set to `never`.
5. In `updateAll`, after the fields-only branch (`:382`), add a branch for "the times didn't change, the repeat did, and
   only in its end":
   - The new repeat is `{ ...target.repeat, end: next.repeat.end }`, anchored on `series.start` through `seriesTiming`,
     which also refuses an end before the start.
   - Refuse it when `nextKey` finds no occurrence outside `series.exdates`.
   - Remove the exceptions `isGenerated` says no to. Leave `exdates` alone.
   - Write the rule and the changed title, location, notes, calendar and reminder, as the fields-only branch does.
     `spreadFields` must get only the exceptions that are left, because it writes to each of them.
6. Test it in `service.test.ts`, on a weekly series with one deleted day and one renamed day: an end date added, moved
   later, removed, and a count. Then: shortened before the deleted day and made longer again, a new title and a new end
   in one save, an end that leaves nothing, and "This and following" with a new end.
7. Correct the wiki. `status.md:176-177` says that changing the repeat of "all" or "following" drops exceptions and
   deleted dates. Make it: changing the times, the days or the frequency for "all" drops them; a new end keeps them;
   "following" keeps those that fit. Say the same in the "All events" bullet of `recurrence.md:43-44`. In
   `features.md`, where it describes the linked Google calendar, add that an event with no length shows as 15 minutes.

## Acceptance

- A linked calendar with a 10:00 event that ends at 10:00 shows it from 10:00 to 10:15, and nothing is counted as
  skipped for it.
- `server/src/features/import/parse.test.ts` passes unchanged. Its case "No length" is still "malformed".
- A weekly event with 12 October deleted and 19 October renamed gets an end date in December for "All events". 12
  October stays empty and 19 October keeps its name.
- The test "changes the repeat and drops the exceptions and deleted dates" (`service.test.ts:583`) passes unchanged, and
  so do the tests under "this and following events" (`:207`).
- A real run, in the outcome: with `npm run dev`, make a weekly event, delete one day, change only its end date for
  "All events" in the form, and take a screenshot of the month with the day still empty.
- `npm run check` exits 0. Deploy step: `node cli.ts almanac server` from the vps-deploy checkout, the owner's. Events
  with no length appear by the next day.

## Outcome (2026-12-23)

The commit ending `(brief 35)`. Both changes are in the server. `readEnd` in `links/expand.ts` gives a timed event with
no length 15 minutes; `updateEnd` in `events/service.ts` handles a new end alone.

- **A number of times counts the days of the rule, deleted ones included.** "5 times" on a weekly series with its first
  two Mondays deleted shows three events.
- A changed day past a new end is removed without a word, as decided.
- A cancelled occurrence written with no end is now read too, so it takes its day out of a linked series. Before, the
  whole block was skipped.

**Real run:** a throwaway app with invented events: a weekly event, its second Monday deleted, then an end date for
"All events" in the form. The month view showed 4, 18 and 25 January and an empty 11 January.

**Checks run:** `npm run check:fast`, the tests under `server/src/features/{links,events,import}` (270).
**Owner steps:** `node cli.ts almanac server` from the `vps-deploy` checkout. Events with no length appear by the next
day.
