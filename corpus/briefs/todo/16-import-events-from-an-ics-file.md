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
