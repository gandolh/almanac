---
summary: How the web app shows a linked Google calendar. "Other calendars" in the sidebar, events read-only in every view (editable false, the lock line in the details), My calendars only in Quick create, the event form and the Import card, and the Settings card's status line and its rows (Sync now, 429 note, Replace address, Remove). Read before changing the calendar list, the details or the Google Calendar card.
updated: 2026-12-02
---

# Linked calendars in the web app

Since 2026-12-02 (the server and the words in
[google-calendar-sync.md](google-calendar-sync.md)).

- The sidebar draws `calendar.linked` calendars in a second card, "Other
  calendars", below My calendars (Google Calendar's own label). The rows keep
  show and hide, colour and Rename; the menu's last item reads "Remove" and
  opens the Settings card's dialog (`RemoveLinkedDialog`). "Only calendar"
  counts My calendars only. The card is absent while no calendar is linked.
- Read-only is decided by the calendar, not the occurrence: `toEventInputs`
  gives FullCalendar `editable: false` for a linked calendar's events (no
  drag, no resize), and `EventDetails` swaps Edit and Delete for a lock and
  "Read-only. Change it in Google Calendar." (popover and phone sheet alike).
  The year view and the phone's week agenda only open the details.
- Quick create, the event form and the Import card list `ownCalendars()`,
  My calendars only.
- The status line (`settings/link-status.ts`): "Synced just now" under a
  minute, "Synced N minutes ago" under an hour, then "Synced at HH:MM" today
  or "Synced on 16 Oct" (the year added from another year), all in the display
  time zone. A failed link shows the server's message for its error code first,
  then the last sync. A Sync now refused with 429 shows the server's message
  under that row's status with `role="alert"` and clears on the next attempt.
- Shots: `corpus/verify/2026-12-02-google-link/`.

