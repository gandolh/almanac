---
summary: What Almanac v1 does, screen by screen, as settled with the owner on 2026-10-16. The familiar calendar layout in Almanac's own look (header band, left column with mini-month, calendars and the day's list; a phone's week strip), the four views with month as default, mouse interactions and keyboard shortcuts, event fields, search, the account menu and the Settings page (with the calendar feed since 2026-11-13), date and time format, and what is deliberately left out. Read before writing or promoting any brief.
updated: 2026-12-02
---

# Features

The layout is the familiar calendar's, in Almanac's own look since brief 05
(2026-11-13): olive greys, raised cards, a moss accent, Sofia Sans
([web/DESIGN.md](../../web/DESIGN.md)). A Light / Dark / System switch, light on
a first visit ([decisions.md](decisions.md)). Words follow [glossary.md](glossary.md).

## Layout

- Header band, 56 px and raised: the menu button (collapses the left column),
  the app name, Today, ‹ ›, the current range ("9 – 15 Nov 2026"), search, the
  Day / Week / Month / Year switch and the account button.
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
   ([notifications.md](notifications.md)).
5. **Calendar feed.** A private link a phone's calendar app subscribes to, shown
   once when made, with New link and off ([calendar-feed.md](calendar-feed.md)).

The account is Almanac's own (`auth_users`), so the page changes the username
and password itself and never links out to Ward. A return from Ward (a link, a
confirmation or a failure) lands on the app's root and is sent on to `/settings`.

## Left out of v1

Import of any kind, reminders (the first follow-up, built after v1 on
2026-10-27, [notifications.md](notifications.md)), sharing, guests and
invitations, attachments, per-event time zones, a custom repeat editor, dark
mode, offline use.
