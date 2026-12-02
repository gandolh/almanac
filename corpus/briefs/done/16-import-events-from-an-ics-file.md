# Brief 16: Import events from an .ics file

**Depends on:** brief 13 (the import lives on the settings page).

**Builder:** Opus. It parses a foreign format and maps it onto Almanac's repeat model.

**Before you start:** run `brief-board guide` (the repo's `CLAUDE.md` says so).

Filed 2026-12-02. A one-time import of an iCalendar file into one of the user's calendars. It needs no Google account and works for any calendar app, Google's export included. Brief 17 researches the live Google link and ends by filing what it recommends.

## Context

The owner on 2026-12-02: "We should have some import functionality that let's you import or sync your events with google accounts (google calendars). I don't know how to do it yet, but do your research."

The research is brief 17. This brief is the part that is worth having whatever brief 17 finds: Google Calendar's Settings, Import and export, Export gives a zip of one `.ics` file per calendar, and every other calendar app can export the same format. It works today, with no OAuth, no client secret and no deploy-time setup.

What Almanac has: a feed going out ([wiki/calendar-feed.md](../../wiki/calendar-feed.md); [server/src/features/feed/ics.ts](../../../server/src/features/feed/ics.ts) writes VEVENTs, with `ical.js` 2.2.1 as a dev dependency used by its tests), events as one table with one-offs, series (one row with an RRULE) and exception rows ([wiki/data-model.md](../../wiki/data-model.md), [wiki/recurrence.md](../../wiki/recurrence.md)), and only the presets as repeats: daily, every weekday, weekly on chosen days, monthly on the same day, yearly, with an end of never, a date or a count. The decision "No import; events are typed in" ([wiki/decisions.md](../../wiki/decisions.md), 2026-10-16) is overridden by the owner's ask of 2026-12-02; this brief updates it.

## Decisions

All settled. None of them is open.

- **Where**: a card "Import" on the settings page (brief 13), after Calendar feed. A file picker for `.ics` (also `.ical`), a calendar to import into (a select of the user's calendars, plus "New calendar named after the file"), and the button "Review". A review step shows the counts before anything is written, then "Import N events".
- **Two server calls**, under the authenticated API prefix, one zod schema each: `POST /api/import/ics` with `{ calendarId | newCalendarName, ics, dryRun }`. `dryRun: true` parses and returns the counts and the skipped list and writes nothing; `false` writes in one transaction. The route takes a text body up to 5 MB (set the route's `bodyLimit`; the JSON parser plugin in `server/src/plugins/json-body.ts` is the model) and 2000 events per file; over either it answers a plain 413 or 422 with the repo's error body and a message that names the limit.
- **Parse with `ical.js`**, moved from `devDependencies` to `dependencies` in `server/package.json` (the version stays 2.2.1, pinned as the repo pins). The parser lives in `server/src/features/import/` and is a pure function from text to a list of Almanac event inputs plus a list of skipped items, so it is tested without the database.
- **What maps**:
  - One-off events with DTSTART and DTEND or DURATION, in UTC, with a `TZID` that is an IANA zone, or floating (read in the user's display time zone). All-day events (`VALUE=DATE`) map to all-day, with the end date exclusive handled as the feed writes it.
  - `SUMMARY` to title, `LOCATION` to location, `DESCRIPTION` to notes (clipped to the field's limit with the cut noted in the skipped list's reason).
  - `RRULE` only when it equals a preset: `FREQ=DAILY`, `WEEKLY` with `BYDAY`, weekdays Monday to Friday, `MONTHLY` on the same day of the month, `YEARLY`, each with the `UNTIL` or `COUNT` Almanac's end options can express. `EXDATE` carries over. A `RECURRENCE-ID` component becomes an exception row of the series it belongs to by `UID`, when that series was imported.
  - The first `VALARM` with a relative trigger becomes `reminder_minutes` when its minutes are one of the allowed choices for the event's kind (`remindersFor` in `shared/src/event.ts`), otherwise no reminder.
- **What does not map, and what happens**: a repeat that is not a preset (every two weeks, the third Friday, BYMONTHDAY lists) imports its first occurrence as a one-off and the item is listed as "repeat dropped"; an unknown time zone (a Windows name such as "W. Europe Standard Time") is read as the user's display zone and listed as "time zone assumed"; an event with no DTSTART, a malformed one, or a `VEVENT` whose exception has no imported series is skipped with the reason. `VTODO`, `VJOURNAL`, attendees, organiser, attachments and `X-` properties are ignored without a list entry. The review step shows the counts per kind and the first 20 of the list; the full list goes in the response.
- **Nothing is imported twice.** Add a nullable `source_uid` column to `events` (next migration) holding the file's `UID`; unique per (`calendar_id`, `source_uid`, `source_recurrence_id`) when set. A second import of the same file into the same calendar skips every event whose key exists and says "already imported: N". This is not a sync: nothing updates or deletes on a re-import. The calendar feed does not export `source_uid` back as the `UID` (it keeps its own UIDs); say so in `calendar-feed.md`.
- **The result** shows a toast, "Imported N events into <calendar>" with the skipped count, and the events appear without a reload through the existing occurrences-changed signal in `web/src/data/`.
- **Tests**: the parser against small fixtures written by hand in the test (a one-off, an all-day, a TZID event, a weekly series with BYDAY and one EXDATE, an exception, an unsupported rule, a Windows time zone, a malformed event); the route with an in-memory database (dry run writes nothing, a real run writes, a second run skips, the limits). Fixtures hold invented events only, no real calendar.
- **Docs**: update `decisions.md` (the "no import" entry becomes "Import by file; no Google link yet", dated 2026-12-02 with the owner's quote and the reason, the old text kept as history), `features.md`, `data-model.md`, `overview.md` and `glossary.md` (**Import**).

## Files you OWN

- `server/src/features/import/` (new), `server/package.json` and the lockfile (moving `ical.js`), [server/src/db/migrations.ts](../../../server/src/db/migrations.ts) and its test, the events store only to accept `source_uid`, the server's route registration
- `shared/src/` for the request and response schemas
- `web/src/settings/` for the Import card (brief 13 made the folder)
- `corpus/wiki/decisions.md`, `features.md`, `data-model.md`, `overview.md`, `glossary.md`, `calendar-feed.md`, `log.md`, this brief's outcome

## Files you must NOT touch

- The feed's writer, the recurrence expander, the other settings cards, the reminder timer.

## Steps

1. The parser and its tests.
2. The migration and the route, with the limits and the duplicate rule.
3. The Import card: pick, choose the calendar, review, import, the result toast.
4. A short walk on the seed data with a hand-made file of ten events (one weekly, one all-day, one unsupported repeat): review counts, import, the events appear, a second import skips.
5. Shots at 1280x800 light and 390x844 dark: the card, the review step.
6. The wiki pages named above.

## Acceptance

- [ ] A file with the mapped kinds imports into the chosen calendar; the dry run writes nothing; a second import of the same file writes nothing and says why.
- [ ] Each unmappable case in the fixtures lands in the skipped list with its reason; no case throws or leaves a half-written import (one transaction).
- [ ] A 5 MB or 2000-event limit answers with the message that names it.
- [ ] `ical.js` is a production dependency; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts almanac all` from the vps-deploy checkout (server and web both change; the migration runs at start).
- To try it: in Google Calendar, Settings, Import and export, Export, unzip, and import one of the `.ics` files.

## Owner decisions

- Asked 2026-12-02 (owner): "We should have some import functionality that let's you import or sync your events with google accounts (google calendars)."
- The controller's calls: this one-time file import is filed now because it works with no account setup; the live Google link is brief 17. Repeats outside the presets import as their first occurrence, and a re-import skips rather than updates.

## Outcome (2026-12-02)

Built with the deviations below. Commits 192d683, 1a48933, 7f9af3d, 2824e7a, c508675, 0965471, 558af46. Ready for deploy with `node cli.ts almanac all` (server and web; migration 7 runs at start). How it maps is in [wiki/features.md](../../wiki/features.md), "Import"; the columns in [wiki/data-model.md](../../wiki/data-model.md); the call in [wiki/decisions.md](../../wiki/decisions.md), "Import by file; no Google link yet".

- **Parser** (`server/src/features/import/`). The file is cut into `VEVENT` blocks by hand and each block goes through `ICAL.parse` alone, so one bad line, `FREQ` or date skips that event only; anything an event's reading throws (a `DURATION` past any date) lands it in the list too. Times come from the jCal strings, checked with Temporal (`overflow: "reject"`), never from `ICAL.Time` (which rolls 2026-13-01 into 2027) and never from the file's `VTIMEZONE`s (ical.js keeps those in a process-wide registry). The preset matcher is the import's own: `rruleToRepeat` throws on `INTERVAL=1` and `WKST`, which Outlook and Google write, and takes `BYMONTHDAY=1,15`. An `UNTIL` before that day's occurrence ends the repeat the day before. Every event passes `eventInputSchema` before it counts.
- **Route.** `POST /api/import/ics`, one schema each way, `dryRun` to review; the review and the write share one plan, and the write (the new calendar included) is one transaction. Series are stored as `repeatToRRule` writes them in the file's zone, on their first occurrence (`snapToFirst`), with their excluded dates.
- **Card.** Settings, after Calendar feed: Choose file, Import into (a new calendar first), Review, then the counts, the first 20 of the list and "Import N events"; the result as a toast and in the card. Focus moves to the review's first button and back.
- **Walk.** A real server on a scratch data folder and account, a hand-made file of ten events (a weekly series with an `EXDATE` and a reminder, an all-day, every two weeks, a London time, a Windows zone): the review said 10 to import (9 single, 1 with a repeat), one repeat dropped, one time zone assumed; the import made the calendar "Walk week" and the week view showed the series without its excluded Friday; a second import of the file into Walk week said already imported 10, nothing to import, and a forced real run wrote nothing.
- **Shots.** `corpus/verify/2026-12-02-import/`: the card with a file chosen and the review step at 1280 light and 390 dark (stubbed API, `shots.spec.ts`), plus the walk's review, its week and its second import.
- **Checks.** `npm run check` exit 0 after the last change (typecheck, lint, format, conventions, tests); `bash corpus/lint.sh` exit 0; `e2e/settings.spec.ts` on light, dark and system, 9 passed; the shots spec filtered to import on light and dark, 8 passed.

Deviations:

- The new calendar takes the file's `X-WR-CALNAME` before the file name (`web/src/settings/import-file.ts:40`): Google's export names each file after the calendar's id or the account's address, and `X-WR-CALNAME` holds the calendar's name.
- On a re-import, a changed occurrence the file gained since is listed ("Change without its event"), not added to the series imported before (`server/src/features/import/service.ts:84`): adding it would change what is there, and the brief makes a re-import add only new events.
- The 413 and 422 bodies carry the error code `validation`, the code the error plugin gives any 4xx it doesn't know (`server/src/features/import/limits.ts:3`); `ERROR_STATUS` stays as it is. The route's `bodyLimit` is 10 MB, twice the file limit, for the JSON around the text; a body over it answers the same 413 message through the feature's error handler (`server/src/features/import/routes.ts:25`).
- The route tests run the whole app on a temporary data folder (`startSignedInApp`, the repo's test rule) rather than an in-memory database; the one-transaction test and the schema tests use `featureApp`.
- The events store does more than accept `source_uid`: it takes `source_recurrence_id` too, lists a calendar's sources (`listSources`), and forgets the source when a row moves calendar (`server/src/features/events/store.ts:155`), or moving an event between two calendars that both imported the file would answer 500 on the unique index. `snapToFirst` and `EventSource` are exported from `server/src/features/events/index.ts:1`.
- A weekly rule whose `DTSTART` isn't on one of its days starts on the next day it names, without an entry (RFC 5545 leaves it undefined; `snapToFirst` does what it does for a typed series).
- Files outside the owned list: `server/src/testing/ics-fixtures.ts` (the Google and Outlook exports, written by hand), `server/src/app.ts` (the registration), `shared/src/calendar.ts:47` (`calendarNameSchema` exported), `web/e2e/settings.spec.ts:4` (the card order), `web/e2e/fixtures.ts` (the stub answers `/api/import/ics`), `web/e2e/shots.spec.ts` (two shots), `corpus/wiki/architecture.md` (the route) and `corpus/wiki/decisions-conventions.md`: the Base UI entry moved there unchanged, with a pointer left in `decisions.md`, since `decisions.md` passed 200 lines. `overview.md` lost "dark mode" from its left-out list along with "import", since dark mode shipped on 2026-11-11.

Left: no real Google or Outlook export has been imported; the fixtures are hand-written in their shape. After the deploy, export a Google calendar and import one of its files.
