---
title: Unslop Almanac's UI text and look
created: 2026-12-01
status: promoted
tags: research, web
---

The findings and the reasons are in [the wiki page](../wiki/ai-tells.md). Promoted 2026-12-11 to [brief 20](../briefs/done/20-unslop-the-ui-text.md); the owner's go on the six owner calls
came on 2026-12-09 (recommended for all). Deploy: `node cli.ts almanac all` from vps-deploy.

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
| `web/src/account/CalendarFeed.tsx:22` | `It holds every event in all your calendars, read-only and without reminders: Almanac's notifications stay the reminder.` | `It holds every event in all your calendars, read-only and without reminders. Reminders stay with Almanac's notifications.` | 14, 27. Done 2026-12-02 in brief 13. |

### Failed loads

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `web/src/calendar/CalendarArea.tsx:315` | `label: "Retry"` | `label: "Try again"` | 11 |
| `web/src/year/YearView.tsx:141` | `label: "Retry"` | `label: "Try again"` | 11 |

## The look

### Web manifest

Fixed on 2026-12-01 outside this pass, as a follow-up to brief 09: `web/public/manifest.webmanifest` now has
`"theme_color"` and `"background_color"` at `#ECEEF1`. It ships with brief 09's deploy.
