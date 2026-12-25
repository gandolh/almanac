# Almanac

A calendar for your own server that works the way Google Calendar does. It's for one person, or a few who each keep
their own.

<p align="center">
  <img src="docs/images/hero.webp" width="100%" alt="The month view for December 2026: a Create button, a small month, four coloured calendars and today's list on the left, and a grid of events such as Team stand-up, Swimming, Pay rent and a three-day Conference">
</p>

**Status:** Personal tool, live. The [status page](corpus/wiki/status.md) says what was built when, and what still waits
for a deploy or a try on a real phone.

## What it does

- Day, week, month and year views. You click or drag across empty time to make an event, drag it to move it and drag its
  edge to change its length. The keys are Google's: `c`, `t`, `d` `w` `m` `y`, the arrows and `/`.
- Events repeat daily, on weekdays, on the days you pick, monthly or yearly. When you change one of them it asks whether
  you mean this one, this and the ones after, or all of them.
- Calendars have names and colours, and you can hide each one.
- Every time shows in one zone you choose, whatever zone the device is in.
- Reminders land under the bell, and on your phone once you turn notifications on.
- Your phone's own calendar app can read your events from a private link.
- An `.ics` file can be imported, and importing it twice adds nothing. A Google calendar can be shown read-only from its
  secret address, refreshed every 15 minutes.

Nobody sees anyone else's calendars. There is no sharing, no guests, no attachments, no sign-up page and no offline use.
If you need those, Google Calendar has them.

## Screenshots

| The week | The year, with a dot on days that have something |
|---|---|
| ![The week of 21 to 27 December 2026: Friday marked as today with a red line at 11:31, and coloured blocks for stand-ups, a product demo, release notes, swimming and a haircut](docs/images/week.webp) | ![Twelve small months for 2026 with dots under the days that have events](docs/images/year.webp) |

| Changing an event that repeats | On a phone |
|---|---|
| <img src="docs/images/event-form.webp" width="420" alt="The Edit event form for Swimming, 18:30 to 19:30, repeating weekly on Tuesday and Thursday, in the Sport calendar at City pool"> | <img src="docs/images/phone-week.webp" width="190" alt="The week on a phone: seven days across the top, a card of events per day, a Create button and a bar with Day, Week, Month and Year"> <img src="docs/images/phone-month.webp" width="190" alt="The month on a phone, with the same bar at the bottom"> |

Every event is invented. [docs/images/shots.md](docs/images/shots.md) has the recipe.

## How it works

```mermaid
flowchart LR
  web["web/<br/>React + FullCalendar"] -- "/almanac-api/*" --> api["server/<br/>Fastify"]
  phone["Phone's calendar app"] -. "calendar feed (.ics)" .-> api
  api --> db[("SQLite<br/>one file")]
  api -. "Sign in with Ward (optional)" .-> ward["Ward"]
  api -. "linked calendars (.ics), every 15 min" .-> google["Google Calendar"]
```

A repeating event is stored once, as a rule, and the server works out its dates for whatever range a view asks for.
FullCalendar draws the day, week and month; the year and the phone's week are Almanac's own. The API contract sits in
`shared`, so the page and the server can't disagree about it. More in [docs/architecture.md](docs/architecture.md).

## Run it locally

You need Node 26 or later.

```bash
npm ci
cp .env.example .env              # optional, the defaults work
npm run seed -w @almanac/server   # makes your account, asks for a username and password
npm run dev
```

Open <http://localhost:5177/almanac/>. Phone notifications need a key pair that one command makes; the bell works without
it. [docs/getting-started.md](docs/getting-started.md) covers that, the settings, the tests and sign-in with Ward.

## Project layout

| Path | What lives there |
|---|---|
| `shared/` | The API contract, the repeat presets, date helpers |
| `server/` | The API, repeats, reminders, the feed, import and linked calendars |
| `web/` | The page, and its browser tests in `web/e2e/` |
| `infrastructure/` | The API's Dockerfile and compose file |
| `docs/` | Setup, architecture, the deploy steps and the images used here |
| `corpus/` | The project's wiki and the briefs that built it |

## Docs

- [docs/](docs/README.md): setup, architecture and the deploy steps
- [web/DESIGN.md](web/DESIGN.md): the look, in both themes
- [corpus/](corpus/index.md): features, decisions, where things stand

## License

No license yet; all rights reserved.
