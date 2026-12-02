# Brief 19: Settings links a Google calendar, and the views show it read-only

**Depends on:** brief 18 (the `/api/links` routes and `linked` on a calendar), brief 13 (the settings page), brief 16 (the Import card, which this card follows).

**Builder:** Sonnet. Screen-level work on routes brief 18 settles.

**Before you start:** run `brief-board guide` (the repo's `CLAUDE.md` says so).

Filed 2026-12-02 by brief 17. The web half of a linked calendar: a "Google Calendar" card on the settings page, linked calendars in the sidebar, and their events read-only in every view.

## Context

The owner on 2026-12-02: "We should have some import functionality that let's you import or sync your events with google accounts (google calendars). I don't know how to do it yet, but do your research."

Brief 17's research ([wiki/google-calendar-sync.md](../../wiki/google-calendar-sync.md)) recommends linking a Google calendar by its "Secret address in iCal format"; brief 18 builds the server: `GET`, `POST /api/links`, `PUT /api/links/:calendarId`, `POST /api/links/:calendarId/sync`, the error codes with their messages in `shared/src/link.ts`, and `linked` on each calendar. Writes to a linked calendar's events answer 409, so the web app only has to stop offering them.

What exists:

- The settings page, [web/src/settings/SettingsPage.tsx](../../../web/src/settings/SettingsPage.tsx), with its cards; the Import card, [web/src/settings/ImportCard.tsx](../../../web/src/settings/ImportCard.tsx), shows its busy label ("Importing…"), its errors and a toast.
- The sidebar's list, [web/src/calendars/CalendarList.tsx](../../../web/src/calendars/CalendarList.tsx), under "My calendars", and [web/src/calendars/CalendarRow.tsx](../../../web/src/calendars/CalendarRow.tsx) with its menu (Rename, colour, Delete) and `DeleteCalendarDialog` on `ConfirmDialog`.
- The details popover, [web/src/event/DetailsPopover.tsx](../../../web/src/event/DetailsPopover.tsx), with Edit and Delete, and the phone's sheet.
- FullCalendar's options in [web/src/calendar/CalendarArea.tsx](../../../web/src/calendar/CalendarArea.tsx) (`editable: true`).
- `CalendarSelect` in [web/src/event/EventForm.tsx](../../../web/src/event/EventForm.tsx), used by `QuickCreate.tsx`, and the Import card's own select.
- The icons in [web/src/components/icons.tsx](../../../web/src/components/icons.tsx) (no lock yet).

## Decisions

All settled. None of them is open.

- **The card** "Google Calendar" comes after Import on the settings page, in the page's `Card`.
  - The lead: "Show a Google calendar in Almanac, read-only. Almanac checks it for changes every 15 minutes."
  - The steps as an ordered list, Google's labels as Google writes them: "In Google Calendar on a computer, open Settings." "Under Settings for my calendars, pick the calendar." "Open Integrate calendar and copy the Secret address in iCal format."
  - A field labelled "Secret address" (type `url`, `autocomplete="off"`, no placeholder) and the button "Link calendar", "Linking…" while busy, as the Import card does. The server's 422 or 409 message shows under the field with `role="alert"`.
  - Below, one row per linked calendar: its colour dot, its name, and a status line: "Synced just now" under a minute, "Synced N minutes ago" under an hour, else "Synced at HH:MM" today or "Synced on 16 Oct" before; with an error, the error's message from `shared/src/link.ts` instead, followed by the last sync. Two buttons, "Sync now" and "Remove". A row whose error is `not_found` also has "Replace address", which opens the same field and button ("Save address") inside the row and calls `PUT`.
  - Remove opens `ConfirmDialog`: title "Remove calendar", body "<name> and its events leave Almanac. Google Calendar keeps them. The secret address works until you press Reset beside it in Google Calendar.", buttons Cancel and Remove. Then the toast "Removed <name>".
  - After linking, the toast "Linked <name>, N events", the field empties, and the calendar and its events appear without a reload through the calendars and occurrences signals in `web/src/data/`.
- **The sidebar.** Linked calendars sit under a second heading, "Other calendars", below "My calendars": Google Calendar's own label, as "My calendars" is ([wiki/decisions.md](../../wiki/decisions.md), "Google Calendar's layout"). Their rows keep show and hide, colour and Rename; the menu's Delete reads "Remove" and opens the card's dialog. The "Only calendar" state counts My calendars only.
- **Read-only everywhere.**
  - FullCalendar gets `editable: false` on a linked calendar's events: no drag, no resize. A click opens the details as today.
  - The details (the popover and the phone's sheet) show no Edit and no Delete for them. In their place: a lock icon (a new `LockIcon` in `icons.tsx` in the set's style, 16 px, `aria-hidden`) and the line "Read-only. Change it in Google Calendar."
  - Quick create, the event form's calendar select and the Import card's select list My calendars only.
  - The year view and the phone's week agenda only open the details, so nothing else changes there.
- **Words** follow [wiki/ai-tells.md](../../wiki/ai-tells.md): no colon joining two thoughts, `Try again` for a retry, an ellipsis only on a busy label or a menu item that opens a dialog. **Linked calendar** is the glossary's word for code and docs; the screen says "Other calendars", "Link calendar" and "Remove".
- **Tests.** Component tests for the card (link, a 422 message, the `not_found` row and Replace address, the Remove dialog), the read-only details, and the selects without linked calendars. `web/e2e/settings.spec.ts` for the card order; the e2e stub ([web/e2e/fixtures.ts](../../../web/e2e/fixtures.ts)) answers `/api/links`.
- **Shots** at 1280x800 light and 390x844 dark with the stubbed API, added to [web/e2e/shots.spec.ts](../../../web/e2e/shots.spec.ts) as brief 16 did: the card with one calendar synced and one with `not_found`; the week view with a linked calendar's events and Other calendars in the sidebar; a linked event's details. Saved under `corpus/verify/<date>-google-link/`.

## Files you OWN

- `web/src/settings/` (the new card and its test), `web/src/calendars/` (Other calendars, Remove), `web/src/event/` (read-only details, the select), `web/src/calendar/CalendarArea.tsx` (`editable` per event), `web/src/components/icons.tsx` (`LockIcon`), `web/src/data/` (the links calls)
- `web/e2e/settings.spec.ts`, `web/e2e/fixtures.ts`, `web/e2e/shots.spec.ts`
- `corpus/wiki/web-app.md`, `corpus/wiki/features.md` (the card and the read-only display), `corpus/log.md`, this brief's outcome

## Files you must NOT touch

- `server/`, `shared/` (brief 18 owns the routes and messages), `vendor/`, `web/vendor/`, any `.env` file.

## Steps

1. The links calls in `web/src/data/` and the card, with its tests.
2. Other calendars in the sidebar and Remove.
3. Read-only events: FullCalendar, the details, the selects.
4. A short walk on the dev server with the scratch account: link the public holiday address brief 18's walk used, see Other calendars and the holidays, open one (no Edit, no Delete, the lock line), try to drag it, Sync now, Remove.
5. Shots at 1280x800 light and 390x844 dark.
6. The wiki pages named above.

## Acceptance

- [ ] Linking an address from the card adds the calendar under Other calendars and its events to the views without a reload; an error shows the server's message under the field.
- [ ] A linked calendar's events can't be dragged, resized, edited or deleted from any view, and their details show the lock line.
- [ ] Quick create, the event form and the Import card offer My calendars only.
- [ ] The shots exist at both sizes; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts almanac all` from the vps-deploy checkout, with brief 18 if it isn't deployed yet.
- Then the check the research asks for. In Google Calendar on a computer, copy one calendar's secret address and link it in Almanac's Settings; its events show. If the link fails, note the message the card shows (no private address was tried while writing this, so its shape and any redirect are unproven). Change an event's time in Google Calendar, wait a minute and press Sync now. If the change hasn't reached Almanac 15 minutes after the edit, the secret address is stale, and the API route in [wiki/google-calendar-sync.md](../../wiki/google-calendar-sync.md) ("If the API route is needed") replaces it. The end move asks both as board questions: did the first link work, and did the edit arrive within 15 minutes.

## Owner decisions

- Asked 2026-12-02 (owner): "We should have some import functionality that let's you import or sync your events with google accounts (google calendars). I don't know how to do it yet, but do your research."
- Controller's calls (owner may overrule): the heading "Other calendars" for linked calendars, taken from Google Calendar; the line "Read-only. Change it in Google Calendar." with a lock where Edit and Delete were; Remove rather than Delete for a linked calendar, since its events stay in Google.
