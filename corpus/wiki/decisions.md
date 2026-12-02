---
summary: Locked calls for Almanac, each with date, rejected alternatives and reason. React + Fastify + SQLite on Shelfmark's layout; FullCalendar v7 for day, week and month with a year view of our own; several users, each with a private calendar and no sign-up; named calendars; common repeats with three edit scopes, expanded on the server; import by .ics file into one calendar, once (2026-12-02, was no import); Google calendars linked read-only by their secret address (2026-12-02); a read-only calendar feed out, with the secret in its URL and no alarms (2026-11-13; linked calendars left out since 2026-12-02); one reminder per event by Web Push (since 2026-10-27, none in v1); one display time zone per user, Bucharest by default; phone browser without offline; Google Calendar's layout, with a Light / Dark / System switch, light on a first visit; Base UI, the house style, the server's code structure and the deploy on the VPS are on decisions-conventions.md.
updated: 2026-12-02
---

# Decisions

Each entry passed three tests: hard to reverse, surprising without context, and
a real trade-off. Changing one needs an explicit revisit and a `log.md` entry.
All of these came out of the owner's grill on 2026-10-16.

The estate's conventions as Almanac adopted them (the house style, the
server's code structure, and since 2026-12-02 Base UI and the deploy on the VPS)
are on [decisions-conventions.md](decisions-conventions.md), split from this page
on 2026-11-13 when it passed 200 lines; they count as decisions the same way.

## React + Fastify + SQLite, on Shelfmark's layout
_2026-10-16_. The owner chose Fastify and React. The layout, the vendored Ward
auth library and the deploy pattern come from Shelfmark (`shelfmark`):
`shared`, `server` and `web` npm workspaces, better-sqlite3, Vite. Rejected:
Postgres, which none of the estate's small apps run, and a new layout, which
would throw away a working auth and deploy setup.

_2026-11-12_, revisited. The three workspaces, better-sqlite3, Vite and the
vendored auth library are unchanged. The server no longer splits by layer
(`server/src/routes/`, `server/src/store/`) as Shelfmark's does: it is grouped
by feature (entry below), by the owner's call of 2026-11-09. The choice
itself isn't reopened.

## FullCalendar v7 draws day, week and month; the year view is our own
_2026-10-16_. FullCalendar v7 (MIT) is the only maintained React library with
all four views and drag, drop and resize free. Its year view stacks 12 full
month grids, so Almanac builds a Google-style year view of 12 mini-months,
with a dot on days that have events. Rejected: Schedule-X, whose drag and
resize became paid in v4; react-big-calendar, which has no year view;
ilamy-calendar, which has one maintainer (it also needed Tailwind, which no
longer counts against it: see below); building every view ourselves, which is
several times the work. Survey: [research.md](research.md).

_2026-11-11_, revisited. Almanac's web app is on Tailwind now (the entry
below), so the "needs Tailwind" half of the ilamy-calendar rejection no longer
applies; the choice stands on the other half (one maintainer). The choice
itself isn't reopened.

## Several users, each with a private calendar, no sign-up
_2026-10-16_. Every calendar belongs to one user and nobody else can see it.
The first user is seeded; anyone else gets in only when the owner grants them
the app in Ward, and they start with an empty calendar. There is no sign-up
page, no sharing and no invitations. Rejected: one user with no owner on rows
(Shelfmark's choice), because letting a second person in later would mean a
migration.

## Events belong to named calendars
_2026-10-16_. A user has calendars (Work, University, Gym…), each with a name,
a colour and a show/hide checkbox, like Google's left column. Every event
belongs to exactly one, and its colour comes from it. Rejected: a colour per
event with nothing to hide, because the owner collects schedules from several
places and wants to hide one at a time.

## Common repeats, three edit scopes, expanded on the server
_2026-10-16_. Repeats are daily, every weekday, weekly on chosen days, monthly
and yearly, ending never, on a date or after N times. Editing one occurrence
asks "this event", "this and following events" or "all events". The server
expands series into occurrences for the requested range with rrule-temporal.
Rejected: Google's custom-rule editor (rare and the fiddliest screen);
expanding in the browser with FullCalendar's rrule plugin, which depends on
rrule.js (no release since 2023, time-zone quirks). Model: [recurrence.md](recurrence.md).

## Import by file; no Google link yet
_2026-12-02_. The owner: "We should have some import functionality that let's
you import or sync your events with google accounts (google calendars). I
don't know how to do it yet, but do your research." The live Google link is
brief 17's research. Built now is the part worth having whatever that finds:
a one-time import of an `.ics` file into one calendar, from the Settings page.
Google Calendar's Settings, Import and export, Export gives one such file per
calendar, and every other calendar app writes the same format, so it needs no
OAuth, no client secret and no deploy-time setup.

A review (a dry run) shows what the file holds before anything is written,
and the write is one transaction. A repeat that isn't one of the presets
imports as its first occurrence and is listed; a time zone Almanac doesn't
know (a Windows name from Outlook) is read in the display time zone and
listed. Each imported row keeps the file's `UID`, so a second import of the
same file into the same calendar adds nothing and says so. It is not a sync:
a re-import never updates or deletes.

Rejected: a Google sync now (OAuth and a client secret before the research
says how); a repeat outside the presets as one row per occurrence (rows that
can't be edited as one series); updating events on a re-import (that is a
sync, and would overwrite edits made in Almanac). How it works:
[features.md](features.md) ("Import") and [data-model.md](data-model.md).

_Was, 2026-10-16 to 2026-12-02_: "No import; events are typed in. The owner
creates every event by hand. Rejected: one-off `.ics` import and subscribed
ICS feeds, both offered and turned down." The owner's ask of 2026-12-02
overrode it.

## Google calendars linked by their secret address
_2026-12-02_, brief 17's research, by the controller's delegation (the route was the research's to choose). A
Google calendar is linked by its "Secret address in iCal format": the server fetches it every 15 minutes and keeps a
read-only copy, one row per occurrence from 12 months back to 24 ahead, with no reminders and left out of the feed.
It needs no Google Cloud project, client secret, consent screen or `vps-deploy` change; the address is the one
secret, kept plain beside the copy it unlocks. Rejected: the Calendar API with OAuth (a project, a client secret, a
refresh token and a deploy change; the fallback, in Personal mode, if the address proves stale); editable copies,
which the next sync would overwrite or double; two-way sync. Why: [google-calendar-sync.md](google-calendar-sync.md);
built by briefs 18 and 19.

## A calendar feed out: read-only, every calendar but the linked ones, no alarms, the secret in the URL
_2026-11-13_, the owner's answer to the backlog grill ("go with recommended"; the questions are in the todo the brief
came from). Each user can turn on one private `.ics` link that a phone's calendar app (ICSx⁵ on Android) subscribes
to. It holds every event of every one of the user's calendars but the linked ones, the hidden ones too, as stored: a
series as its `RRULE` in its own zone, deleted occurrences as `EXDATE`, exceptions as `RECURRENCE-ID`s. It writes no
`VALARM`: the reminder stays Web Push's, so a phone never alerts twice. Edits happen in Almanac and reach the phone at
the app's next refresh. This sends events out; it didn't reopen import (that came by file on 2026-12-02,
"Import by file" above).

The secret is in the URL because a calendar app can't do Almanac's cookie
sign-in and Google Calendar's "From URL" can't send a password; Google's own
"secret address in iCal format" works the same way. It is 256 bits from the
CSPRNG, kept only as its SHA-256 (looked up by the hash, compared with
`timingSafeEqual`), so a copy of the database opens no feed, and the link is
shown once, when it is made. A new link replaces the hash and ends the old one;
off deletes it; a wrong, old or malformed token is the same plain 404 as a
route that doesn't exist. The link is limited to 30 requests a minute per
address and kept out of the request log. Changing the password doesn't end it.

Rejected: CalDAV, which would make Almanac a two-way CalDAV server, far bigger
work for edits the owner can make in Almanac; only the ticked calendars, since
hiding one tidies the web view and would empty the phone's copy; alarms in the
feed (two alerts per reminder) and dropping Web Push; HTTP Basic (Google can't
send it, and it is a second password); a readable stored token, which would
show the link again at the cost of every link in a database copy;
ical-generator, which needs another package for `VTIMEZONE` and whose folding
would need checking anyway (the writer is Almanac's own, in
`server/src/features/feed/`). How it works: [calendar-feed.md](calendar-feed.md).

_Was, 2026-11-13 to 2026-12-02_: "every calendar" in the heading, and "every event of every one of the user's
calendars, the hidden ones too". Changed by the controller's call in brief 18 (the owner may overrule it): the phone
already has the Google account, so the feed would show a linked calendar's events twice.

## Reminders by Web Push, one per event
_2026-10-16_, v1: no reminders, to keep v1 small; Web Push (Satchel's code)
was named the first follow-up.
_2026-10-27_: each event has one reminder, none by default, from
the choices phone calendars offer (at the start, 5, 10, 15 or 30 minutes, 1 or
2 hours or a day before; an all-day event on the day or the day before at
09:00 in the user's display time zone). The API process looks once a minute
for what fell due, sends it once through Web Push to every browser the user
turned notifications on in, and drops anything more than 15 minutes late, so a
server down overnight sends no stack of stale alerts. Rejected: several
reminders per event, email, and a timer of its own per reminder; the minute
tick works from the rows as they are, so a deleted, moved or changed event
needs no clean-up. The choices are a list in `shared/src/event.ts` the owner
can change. On an iPhone it needs Almanac on the Home Screen.
_2026-10-27_, owner, after the build: `DELETE /api/push/subscriptions` answers
204 with push turned off, as Satchel's does, so a browser can always drop its
subscription; the spec's literal 404 for every push route was turned down.
`VAPID_SUBJECT` stays the `.env.example` placeholder until the owner picks an
address; production push is off anyway until the deploy passes the keys.

## One display time zone per user, Bucharest by default
_2026-10-16_. All times show in the user's chosen time zone, a setting in the
account menu that starts at Europe/Bucharest. The device's zone is ignored, so
a 10:00 meeting shows at 10:00 in London too. This is a deliberate difference
from Google, which follows the device. Rejected: following the device
(recommended, turned down), and a fixed Bucharest with no setting. Events have
no time zone of their own.

## Phone browser with a home-screen icon, no offline
_2026-10-16_. The layout works on a phone and a web manifest gives it a
home-screen icon. There is no service worker and no offline mode. Rejected:
desktop only; a full offline PWA like Shelfmark's, which would need caching and
syncing edits made offline.
_2026-10-27_: a service worker now exists for Web Push only. It has
no fetch handler and caches nothing, so there is still no offline mode.

## Google Calendar's layout, with a Light / Dark / System switch
_2026-10-16_. The owner asked for something that works like Google Calendar
and always light. The UI copies Google's layout straight, with no design
direction round and no dark mode. Rejected: themed directions, which the owner
turned down for showcase and Shelfmark. Layout: [features.md](features.md).

_2026-11-11_, revisited (the owner's call of 2026-11-10, Q18). The layout
stays; "light only" ends. Account menu, Theme…, offers Light, Dark and System,
and a first visit is light whatever the system says. The choice is kept on the
device (`localStorage`, beside the sidebar's preference), not on the server,
since `user_settings` holds only the time zone. The colour tokens are
`light-dark()` pairs; the dark values are a first pass in Google's dark
palette that the redesign (brief 05) refines. The calendar colours are data
and look the same in both themes, so the text on an event is fixed.

_2026-11-13_, revisited by brief 05: the look becomes Almanac's own, the calendar colours differ by theme, and the shell changes at three widths. The old lines are kept as history in [redesign.md](redesign.md).

## Gray neutrals instead of olive-tinted ones
_2026-11-29_, brief 09. The owner asked for gray backgrounds instead of beige. The ground, surface, field,
hairline and divider take the same cool grays as the estate's other gray apps. Control and outline sit
between those roles, so each became a gray at its old WCAG luminance, which keeps every pairing's contrast.
The scrim and the light shadows use `rgb(17 19 22)` instead of the olive `rgb(26 27 20)`. This overrides
the approved redesign's olive neutrals ([redesign.md](redesign.md)). Text, the moss accent, the now line
and the calendar colours stay.

## Inputs are white in light
_2026-12-02_, brief 11. The owner: "The inputs should have white background i think", and the double border on the Day/Week/Month/Year switch "looks kind of bad". In light, the field role for inputs, selects and the search field is now the surface fill (`--color-input`); dark keeps the sunk fill. The edge became `--color-input-edge` (`#848990` in light, the lightest gray at 3:1 on both white and the ground). The reason: dialogs are white, so a gray well read as dull. Rejected: keeping the gray well with a lighter edge. `--color-field` stays for wells that are not inputs. The view switch is one segmented control: sunk track, raised selected segment, no ring. This overrides brief 09's "field = sunk fill (inputs, wells)" for light inputs.
