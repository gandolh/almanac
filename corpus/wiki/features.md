---
summary: What Almanac v1 does, screen by screen, as settled with the owner on 2026-10-16. The familiar calendar layout in Almanac's own look (header band, left column with mini-month, calendars and the day's list; a phone's week strip), the four views with month as default, mouse interactions and keyboard shortcuts, event fields, search, the notification centre (a bell in the band since 2026-12-02), the account menu and the Settings page (with the calendar feed since 2026-11-13 and an .ics import since 2026-12-02), Google calendars linked read-only (the server since 2026-12-02), date and time format, and what is deliberately left out. Read before writing or promoting any brief.
updated: 2026-12-23
---

# Features

The layout is the familiar calendar's, in Almanac's own look since brief 05
(2026-11-13): olive greys, raised cards, a moss accent, Sofia Sans
([web/DESIGN.md](../../web/DESIGN.md)). A Light / Dark / System switch, light on
a first visit ([decisions.md](decisions.md)). Words follow [glossary.md](glossary.md).

## Layout

- Header band, 56 px and raised: the menu button (collapses the left column),
  the app name, Today, ‹ ›, the current range ("9 – 15 Nov 2026"), search, the
  Day / Week / Month / Year switch, the notification bell and the account
  button. The bell is on the phone's band and the Settings page too.
- Left column, from 1100 px, scrolling on its own: a Create button, a
  mini-month for jumping to a date (the shown week on the accent tint), My
  calendars (each with its colour and a show/hide checkbox), then the chosen
  day as a list, with a rule at the time now.
- From 768 to 1099 px the column is a drawer and the view switch a row under
  the band. On a phone the drawer stays; Week is a strip of seven day chips
  (a tick per event) over an agenda through Sunday, the time grid stays in Day,
  a bottom bar holds the four views and Create floats above it.

## Views

- Day, week, month and year. Month opens by default.
- Day, week and month are FullCalendar. Year is our own: 12 mini-months on one
  screen, a dot on days that have events, clicking a day shows its events with
  a link to that day.
- Weeks start on Monday. Times use a 24-hour clock, dates read "16 Oct 2026".
  The interface is English.
- A line marks the current time in day and week.

## Interactions

- Click or drag across empty time opens quick create. "More options" opens the
  event form. The selected interval stays drawn as a draft block after the
  popover closes; click it to reopen, click elsewhere or press Esc again to clear it.
- Click an event: a details popover with Edit and Delete.
- Day and week: drag an event to move it, drag its bottom edge to resize.
  Month: drag an event to another day.
- Moving, resizing or deleting an occurrence of a series asks for the edit
  scope.
- Shortcuts: `c` create, `t` today, `d` `w` `m` `y` switch views, ← → back and
  forward, `/` search.

## Events

- Title, start and end, all-day, calendar, location, notes.
- Links in location and notes are clickable.
- Repeats: does not repeat, daily, every weekday, weekly on chosen days,
  monthly, yearly; ends never, on a date, or after N times
  ([recurrence.md](recurrence.md)).

## Search

A field in the header band finds the user's events by title, location or notes and
lists the matches by date. Clicking one opens that day.

## Calendars

Create, rename, recolour and delete calendars from the left column. Deleting a
calendar deletes its events after a confirm, as in Google. A new user
starts with one calendar.

## Notification centre

Since 2026-12-02 the bell beside the account button lists the reminders
Almanac has sent, whether or not push is on in any browser. Its label says the
unread count ("Notifications, 3 unread") and a pill badge shows it (99+ past
99, none at 0). It opens a 360 px popover on a computer and the bottom sheet on
a phone: "Notifications" with Mark all as read and Clear all (each off when
there is nothing to act on; Clear all asks nothing, a reminder is disposable),
then the newest 50, each with its title, its place, a relative time ("5 min
ago", "Yesterday", "Monday", "4 Nov") and, while unread, a dot on a tinted
row. Choosing one marks it read, closes the panel and opens its day; the x
removes it. Opening the panel marks nothing read. With nothing in it: "No
notifications yet. Reminders you set on events show up here." The list
refreshes on load, when the tab comes back and every minute while it is
visible. How it is stored and fed: [notifications.md](notifications.md).

## Account menu and Settings

The avatar menu holds the username (a heading, not clickable), Settings and
Sign out. Settings is the page at `/settings` (brief 13, 2026-12-02): one
column of cards, `max-w-[640px]`, sections rather than tabs. The top bar stays
with a back control in place of the main menu (it returns to the last calendar
view); the search box, view switch, Today and the sidebar are not drawn there.

1. **Account.** Change username (an inline field and Save username; a refusal
   shows beside it), change password (current, new, again; "Set a password"
   after a Ward confirmation for a Ward-only account), and Sign in with Ward,
   Linked or Not linked with a Link or Unlink button that opens a small dialog
   asking for the Almanac password again.
2. **Time zone.** The current zone and a Change button that opens the searchable
   zone list in a dialog (starts at Europe/Bucharest).
3. **Appearance.** Light, Dark or System, applied at once, kept on this device.
4. **Phone notifications.** Turn push on in this browser, send a test
   ([notifications.md](notifications.md)). The bell is not hidden when push is
   off.
5. **Calendar feed.** A private link a phone's calendar app subscribes to, shown
   once when made, with New link and off ([calendar-feed.md](calendar-feed.md)).
6. **Import.** The events of an `.ics` or `.ical` file, once, into a calendar
   (below).
7. **Google Calendar.** Paste a calendar's secret address and press Link
   calendar; one row per linked calendar with its colour, name and status line,
   Sync now, Remove (a dialog, then "Removed <name>") and, when Google no longer
   answers the address, Replace address (see "Google calendars").

The account is Almanac's own (`auth_users`), so the page changes the username
and password itself and never links out to Ward. A return from Ward (a link, a
confirmation or a failure) lands on the app's root and is sent on to `/settings`.

## Import

Since 2026-12-02 ([decisions.md](decisions.md), "Import by file"). The Import
card takes a file of at most 5 MB and 2000 events and a calendar to import
into, or a new one named after the file (its `X-WR-CALNAME`, Google's calendar
name, else the file name). Review asks the server for a dry run: the events to
import by kind (single, with a repeat, changed occurrences), how many were
already imported, a count per reason, and the first 20 items of the list.
"Import N events" writes them in one transaction; the toast and the card say
"Imported N events into <calendar>" with the skipped count, and the views
reload through the occurrences-changed signal.

What maps (`server/src/features/import/`): `SUMMARY`, `LOCATION` and
`DESCRIPTION` to title, location and notes (cut to the field's limit, listed);
times in UTC, in an IANA `TZID`, or floating (read in the display time zone);
all-day dates with the end exclusive; `DURATION` for a missing `DTEND`; a
`RRULE` that is a preset (`INTERVAL=1` and `WKST` are fine), with an `UNTIL`
or a `COUNT` up to 730; `EXDATE`; a `RECURRENCE-ID` as an exception of its
series, or as an excluded date when it is cancelled; the first relative
`VALARM` as the reminder when it is one of the choices. A series starts on
its first occurrence, as a typed one does, so a weekly rule whose `DTSTART`
isn't on one of its days (RFC 5545 leaves that undefined) starts on the next
day it names, without an entry.

What is listed: "Repeat dropped" (every 2 weeks, the third Friday, a list of
month days; its first occurrence imports), "Time zone assumed" (a Windows name
such as "W. Europe Standard Time"), "Text cut to fit", and the skipped ones:
"No start", "Can't be read" (a malformed event, an end not after the start or
past any date, a UID twice) and "Change without its event". To-dos, attendees, the organiser,
attachments and `X-` properties are ignored without an entry. A second import
into the same calendar skips every event it already holds, and a changed
occurrence the file gained since is listed rather than added: nothing already
there is updated or deleted.

## Google calendars

Since 2026-12-02 ([decisions.md](decisions.md), "Google calendars linked by
their secret address"; the why in
[google-calendar-sync.md](google-calendar-sync.md)). A Google calendar is
linked by its secret address, or a public calendar's address on
`calendar.google.com`: Almanac makes a calendar named after it (its
`X-WR-CALNAME`, else "Google Calendar") and copies its events, one row per
occurrence from 12 months back to 24 ahead, every 15 minutes and on Sync now,
at most once a minute. The calendar is read-only: adding, changing, moving or
deleting its events, and importing into it, answer "This calendar shows a
Google calendar. Change its events in Google Calendar." It renames, recolours,
hides and deletes like any other, and deleting it ends the link. Its events
have no reminders and stay out of the calendar feed, and search shows a
repeating one once. A timed event with no length shows as 15 minutes. Up to 10
links per user and 10,000 events per calendar.
Built since 2026-12-02: the Settings card above, linked calendars under
"Other calendars" in the sidebar, and their events read-only in every view,
with a lock and "Read-only. Change it in Google Calendar." where Edit and
Delete were ([linked-calendars-ui.md](linked-calendars-ui.md)).

## Left out of v1

Import of any kind (a one-time `.ics` import came on 2026-12-02, above, and a
read-only copy of a Google calendar the same day, "Google calendars"), reminders (the first follow-up, built after v1 on
2026-10-27, [notifications.md](notifications.md)), sharing, guests and
invitations, attachments, per-event time zones, a custom repeat editor, dark
mode, offline use.
