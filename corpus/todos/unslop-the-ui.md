---
title: Unslop Almanac's UI text and look
created: 2026-12-01
status: open
tags: research, web
---

The findings and the reasons are in [the wiki page](../wiki/ai-tells.md). This todo waits for the owner's go on it
and on its six owner calls. No brief is filed yet. Deploy: `node cli.ts almanac all` from vps-deploy.

## The words

### Account and sign-in

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `web/src/api.ts:97` | `You're signed out. Sign in to carry on.` | `Your session ended. Sign in again.` | 11 (`web/src/auth/messages.ts:56,101` already say it this way) |

### Calendars

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `web/src/calendars/CalendarRow.tsx:13` | `You can't delete your only calendar. Almanac needs at least one.` | `You can't delete your only calendar. Almanac needs at least one, so make another first.` | 11 |
| `server/src/features/calendars/store.ts:93` | `This is your only calendar. Make another one before deleting it.` | `You can't delete your only calendar. Almanac needs at least one, so make another first.` | 11 (`web/src/calendars/calendars.test.ts:140-141` still matches) |

### Calendar feed

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `web/src/account/CalendarFeed.tsx:22` | `It holds every event in all your calendars, read-only and without reminders: Almanac's notifications stay the reminder.` | `It holds every event in all your calendars, read-only and without reminders. Reminders stay with Almanac's notifications.` | 14, 27 |

### Failed loads

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `web/src/calendar/CalendarArea.tsx:315` | `label: "Retry"` | `label: "Try again"` | 11 |
| `web/src/year/YearView.tsx:141` | `label: "Retry"` | `label: "Try again"` | 11 |

## The look

### Web manifest

| File and line | Today | Fix | Rule |
|---|---|---|---|
| `web/public/manifest.webmanifest:9` | `"theme_color": "#EDEDE8"` | `"theme_color": "#ECEEF1"` | Drift from the 2026-11-29 gray ruling (`corpus/wiki/decisions.md`) |
| `web/public/manifest.webmanifest:10` | `"background_color": "#EDEDE8"` | `"background_color": "#ECEEF1"` | Same |
