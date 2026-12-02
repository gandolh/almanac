---
summary: Whether and how Almanac shows the owner's Google calendars, researched 2026-12-02 from Google's public pages, each limit quoted with its page and the date read. Compares a file import by hand, Google's secret iCal address fetched by the server, and the Calendar API with OAuth on what the user does, what Almanac stores, freshness, repeats and time zones, failure and revoke, owner setup, box cost and privacy. Answers Testing's 7-day refresh tokens and the new Personal mode, verification, read-only linked calendars and their schema, repeats as one row per occurrence over a window, time zones, where the secrets live, no two-way sync, and disconnecting. Recommends the secret address (briefs 18 and 19), with the API route and its click path kept as the fallback.
updated: 2026-12-02
---

# Google Calendar sync

Researched on 2026-12-02 for brief 17. Every Google limit below is quoted from a page in [Sources](#sources), read
that day without signing in anywhere. The poll interval, the window and the caps are Almanac's own choices and are
marked so. The code wins where this page and it disagree.

## The answer

Link a Google calendar by its secret address. The user copies "Secret address in iCal format" from Google Calendar's
settings and pastes it into Almanac's Settings. The server fetches it every 15 minutes and keeps a read-only copy of
the calendar's events from 12 months back to 24 months ahead, one row per occurrence (both numbers are Almanac's
choice). It needs no Google Cloud project, no client secret, no consent screen, no refresh token and no change in
`vps-deploy`. The one secret it holds is the address itself. Brief
[18](../briefs/done/18-the-server-keeps-a-read-only-copy-of-a-google-calendar.md) built the server side and brief
[19](../briefs/done/19-settings-links-a-google-calendar-and-the-views-show-it-read-only.md) the Settings card and the
read-only display.

The condition: Google documents no delay for its own secret address, and the private address could not be tried here.
If, after the deploy, an edit made in Google Calendar has not reached Almanac 15 minutes later with "Sync now"
pressed, the address is stale, and the API route ([below](#if-the-api-route-is-needed)) replaces it. Its Personal mode
removes what used to make that route costly for one user: no verification, no 7-day token expiry and no warning
screen.

## Sources

All read on 2026-12-02.

| Page | URL | What it settles |
|---|---|---|
| Sync your calendar with another computer application (Calendar Help) | [support.google.com/calendar/answer/37648](https://support.google.com/calendar/answer/37648) | the secret address, Reset, the admin note |
| Using OAuth 2.0 to Access Google APIs | [developers.google.com/identity/protocols/oauth2](https://developers.google.com/identity/protocols/oauth2) | refresh token expiration |
| Using OAuth 2.0 for Web Server Applications | [developers.google.com/identity/protocols/oauth2/web-server](https://developers.google.com/identity/protocols/oauth2/web-server) | the flow, `access_type`, revoke |
| Manage App Audience (Cloud Console Help) | [support.google.com/cloud/answer/15549945](https://support.google.com/cloud/answer/15549945) | Testing, In production, Personal |
| Get started with the Google Auth Platform | [support.google.com/cloud/answer/15544987](https://support.google.com/cloud/answer/15544987) | the Personal mode setup steps |
| Unverified apps | [support.google.com/cloud/answer/7454865](https://support.google.com/cloud/answer/7454865) | the warning screen, the user cap |
| When is verification not needed | [support.google.com/cloud/answer/13464323](https://support.google.com/cloud/answer/13464323) | the exceptions |
| Manage OAuth Clients | [support.google.com/cloud/answer/15549257](https://support.google.com/cloud/answer/15549257) | the client, the secret shown once, deletion |
| OAuth 2.0 Policies | [developers.google.com/identity/protocols/oauth2/policies](https://developers.google.com/identity/protocols/oauth2/policies) | "personal use", home page, privacy policy |
| Sensitive scope verification | [developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification) | what verification asks |
| Frequently Asked Questions (OAuth app verification) | [support.google.com/cloud/answer/13463817](https://support.google.com/cloud/answer/13463817) | review times |
| OAuth 2.0 Scopes for Google APIs | [developers.google.com/identity/protocols/oauth2/scopes](https://developers.google.com/identity/protocols/oauth2/scopes) | where sensitivity is shown |
| Choose Google Calendar API scopes | [developers.google.com/workspace/calendar/api/auth](https://developers.google.com/workspace/calendar/api/auth) | the Calendar scopes |
| Synchronize resources efficiently | [developers.google.com/workspace/calendar/api/guides/sync](https://developers.google.com/workspace/calendar/api/guides/sync) | sync tokens, 410 |
| Events: list | [developers.google.com/workspace/calendar/api/v3/reference/events/list](https://developers.google.com/workspace/calendar/api/v3/reference/events/list) | parameters that exclude `syncToken` |
| Events (the resource) | [developers.google.com/workspace/calendar/api/v3/reference/events](https://developers.google.com/workspace/calendar/api/v3/reference/events) | `start.timeZone`, `recurrence` |
| Push notifications | [developers.google.com/workspace/calendar/api/guides/push](https://developers.google.com/workspace/calendar/api/guides/push) | channels, renewal, the token header |
| Calendar API and MCP server quotas | [developers.google.com/workspace/calendar/api/guides/quota](https://developers.google.com/workspace/calendar/api/guides/quota) | rate limits, charges |
| Google sign in warning (AppSheet Help) | [support.google.com/appsheet/answer/10104802](https://support.google.com/appsheet/answer/10104802) | getting past the warning |

Also observed on 2026-12-02: a public Google calendar's address (Holidays in Romania, `.../public/basic.ics`) fetched
twice, 8 seconds apart.

## The three routes

| | 1. File import by hand (brief 16) | 2. Secret address, fetched by the server | 3. Calendar API with OAuth |
|---|---|---|---|
| The user | Export in Google (Settings, Import and export, Export), unzip, import each file in Almanac, again each month | Per calendar, once: copy the secret address (Settings, under "Settings for my calendars" the calendar, Integrate calendar) and paste it into Almanac | Once: Connect, Google's sign-in and consent, pick calendars from the account's list |
| Almanac stores | editable copies with the file's `UID` | the address, the last file's hash, read-only rows | an encrypted refresh token, a sync token per calendar, read-only rows |
| Freshness | as old as the last export; a re-import adds new events only, so moves and deletions never arrive | Almanac's 15-minute poll plus Google's own delay, which no page documents (below) | Almanac's poll; a sync token makes a quiet poll cheap |
| Repeats, time zones | presets only, other rules import their first occurrence | every rule, expanded by Almanac in the event's zone | every rule; Google can expand, but not together with a sync token (question 4) |
| Failure, revoke | nothing linked | Reset in Google ends the address; Almanac keeps the last copy and says so | `410` means a full resync; a revoked token means Connect again |
| Owner setup | none | none besides the deploy | a Google Cloud project and client, then two secrets and a key declared in `vps-deploy`'s almanac stack, setup, and the deploy |
| Box cost | none between imports | one HTTPS GET per calendar per poll, parsed only when the file changed | one small request per calendar per poll; push would add a public route and renewals |
| Privacy | only what the user uploads | whoever has the address reads that calendar until Reset | the token reads every calendar of the account until revoked |

Freshness of route 2, as far as public sources go:

- The help page names no delay for the secret address. The brief expected "delays of hours up to a day"; no Google
  page read says so. The hours-to-a-day reports found are third-party and about Google Calendar reading other apps'
  links, the other direction.
- The public holiday address answered `Cache-Control: no-cache, no-store, max-age=0, must-revalidate`, with no `ETag`
  and no `Last-Modified`, and every `DTSTAMP` equal to the response's time on both fetches. That file is built per
  request, and the two copies differed only in their `DTSTAMP` lines. Whether a private address reads live data is
  untested.
- With no `ETag`, every poll downloads the whole file. Google sends gzip (the 155 KB holiday file came as 15 KB).
  Almanac hashes the file without its `DTSTAMP` lines and parses only when the hash or the window's first day changed.

## The eight questions

**1. Testing's 7-day expiry.** Yes, Testing makes route 3 unusable for an unattended sync. Google: a project
"configured for an external user type and a publishing status of 'Testing' is issued a refresh token expiring in 7
days" (Using OAuth 2.0), and "Authorizations by a test user will expire seven days from the time of consent" (Manage
App Audience). Publishing fixes it for one user: "A project's publishing status is considered In production after
selecting the Publish app button", the 7-day rule is stated for Testing only, and the price is the warning: "Google
will display an Unverified apps warning message if your project's OAuth clients request authorization of scopes
considered sensitive or restricted before your project has completed verification", with a cap of "100 new users in
total, after the app presents the unverified app screen" that "applies over the entire lifetime of the project". The
owner would click Google Auth Platform, Branding (app name, support email, contact), Audience (External, then Publish
app), Clients (Create client, Web application, the redirect URI), then on each Connect get past the warning ("If the
warning screen has an Advanced option, you can click it and proceed with your sign in", AppSheet Help; the link's
exact words aren't on a Google page read). Production tokens still stop when "The refresh token has not been used for
six months" or past "a limit of 100 refresh tokens per Google Account per OAuth 2.0 client ID".

Personal mode replaces all of that (Manage App Audience): "Personal mode apps do not require OAuth app verification,
are not subject to the OAuth user cap or 7-day test user token expiration, and do not display the unverified app
screen." It limits authorization "exclusively to the single Google Account that created the application", and
"Personal mode is a one-time selection". The project must be made while signed in as the account whose calendars
Almanac reads.

**2. Verification.** Never needed here: not in Personal mode (above), and "Apps in development/testing/staging mode
are not subject to verification" (When is verification not needed). If it were: a home page "on a verified domain
under your ownership" with "terms of service and a privacy policy" (OAuth 2.0 Policies), "a detailed justification for
each requested sensitive scope" and a demo video on YouTube (Sensitive scope verification), "2-3 Business days" for
the brand and "10 Business days" for sensitive scopes (FAQ). Estimated here: a day of the owner's work and two weeks
of waiting. Which Calendar scopes are sensitive: Google's scope list says "Sensitive scopes, indicated in the Google
Cloud Console, require review by Google", no public page read labels each one, and the verification page's example of
a sensitive scope is "reading events stored in Google Calendar".

**3. Read-only linked calendar.** Recommended over editable copies: a copy edited in Almanac would be overwritten or
doubled by the next sync, and nothing goes back to Google. Brief 18's schema: a table `calendar_links`, one row per
linked calendar (`calendar_id` as its key, the address, the last file's hash, the window's first day, the next and
last sync times, the last error); the events keep migration 7's `source_uid` (the `UID`) and `source_recurrence_id`
(the occurrence's key), whose unique index then holds one row per occurrence; the API's calendar gains `linked`. When
Google deletes an event, the next sync deletes its rows. A moved one-off or a moved occurrence keeps its key, so its
row changes in place; a series whose times change gets new keys, so its old rows go and new ones come. Linked rows
carry no reminder: the file's alarms are ignored and Almanac's form can't open them. Google Calendar on the Android
phone already notifies, and a second alert would double it.

**4. Repeats.** One row per occurrence over the window. The read path calls `rruleToRepeat` on every stored series
(`seriesRepeat` in [expand.ts](../../server/src/features/events/expand.ts)) and an occurrence's `repeat` must be a
preset ([event.ts](../../shared/src/event.ts)), so a series row holding Google's own rule would fail on read. Almanac
expands each rule itself at sync time with rrule-temporal 2.2.8, already the server's expander, whose README calls it
fully RFC 5545 compliant. The 2026-12-02 import decision rejected one row per occurrence because such rows can't be
edited as one series; linked rows aren't edited, so that reason doesn't apply. Search shows one result per Google
series, as for Almanac's own. On the API route, `singleEvents=true` would let Google expand, but `timeMin` and
`timeMax` are among the parameters that "cannot be specified together with nextSyncToken" (Events: list), so a window
and incremental sync exclude each other. Route 3 would use `singleEvents=false` with a sync token and the same
expansion.

**5. Time zones.** A series expands in its own `TZID`, so 09:00 stays 09:00 across a clock change, and each occurrence
is stored in UTC like any timed row. All-day events stay dates. A floating time or a zone Almanac doesn't know is read
in the user's display time zone, brief 16's rule. The views show linked rows in the display time zone like the rest.
On the API, `start.timeZone` "For recurring events ... specifies the time zone in which the recurrence is expanded";
single events carry an offset in `dateTime`, and the end is "The (exclusive) end time".

**6. Where secrets live.** Route 2: the address sits plain in SQLite (the decision below). Route 3, if ever built:
`GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` and a 32-byte key in the box's `.env`. In `vps-deploy`,
`stacks/almanac.ts` declares each with `estate.secret("almanac", …)` in `service.environment` (as `stacks/satchel.ts`
does its VAPID keys); `npm run setup -- --stack almanac` asks for missing values, can generate the key once an entry
for it is added to the script's `GENERATED` list, and writes `secrets/almanac.env`; and `node cli.ts almanac server`
writes the container's env file on the box, mode 0600. The refresh token is stored encrypted with that key
(AES-256-GCM). The redirect URI is `<origin>/almanac-api/api/google/callback`, behind the session like every `/api/*`
route. Nothing goes in the repo or the corpus.

The address at rest: plain, with no key. The linked rows, which are that calendar's content, sit in the same database,
so encrypting the address would hide only what changes after a theft. A key costs a new `vps-deploy` secret and a
setup step, and losing it means pasting every address again. After saving, the address never leaves the server: the
API answers with a masked form, the logs and error messages name the host only, and the feed doesn't carry it. The
remedy for a leak is the same either way: Reset in Google.

**7. Two-way sync.** Left out. It would need the write scope (`calendar.events`, "View and edit events on all your
calendars."), conflict handling for edits made on both sides between two syncs, a mapping from Almanac's edit scopes
onto Google's occurrences, and care with "Operational limits ... if you attempt to write to a single calendar in quick
succession" (quotas). The brief called the write scope "restricted for some uses"; no page read names a Calendar scope
as restricted. A secret address is read-only anyway.

**8. Disconnecting.** Route 2: Remove deletes the calendar, its link and its rows in one transaction. There is nothing
to revoke at Google, so the card says the address keeps working until Reset ("If you accidentally share your
calendar's secret address, click Reset to create a new address"). Route 3: a `POST` to
`https://oauth2.googleapis.com/revoke` with the token, and "Revocation removes all OAuth 2.0 scopes previously granted
to a project", then the rows go. Revoke answers 400 on an error; Remove deletes the rows whatever it answers.

## If the API route is needed

The owner's steps, current on 2026-12-02 (Get started with the Google Auth Platform, "Quick setup for personal use"):

1. Signed in to Google as the account whose calendars Almanac will read, open the Personal mode onboarding page,
   `https://console.cloud.google.com/auth/overview/personal`.
2. Continue with the new project (named `personal-mode-app` by default), or pick Create a new project.
3. Application type: Web application. Authorized redirect URI: `<origin>/almanac-api/api/google/callback`.
4. Tick the Terms of Service box, then Continue.
5. In "OAuth client created", copy the Client ID and the Client secret: "after you close this dialog, the full client
   secret will not be visible or downloadable again". Give both to `npm run setup -- --stack almanac`.
6. Enable "Google Calendar API" in the API Library if the page warned "Some requested APIs could not be auto-enabled".

The design: scopes `calendar.events.readonly` ("View events on all your calendars.") and
`calendar.calendarlist.readonly` ("See the list of Google calendars you're subscribed to."), `access_type=offline`;
`events.list` with `singleEvents=false` and a sync token every 15 minutes, and on `410` "clear its storage and perform
a full synchronization without any syncToken". No push channels: they need a public HTTPS route, an
`X-Goog-Channel-Token` check, and a renewal job, since "there's no automatic way to renew a notification channel"; for
one user a poll arrives within the same 15 minutes. The limits are far off: "600 requests" per minute per user per
project, and the Standard Tier "never produces charges on a Google Cloud bill". A client idle for six months is
deleted ("inactive for six months are automatically deleted"); a running sync keeps it in use.

## Left out

- Two-way sync (question 7) and push channels (above).
- Calendars not listed under "Settings for my calendars": the help page's steps cover only those. A Google address
  ending in `public/basic.ics`, a public calendar's, links the same way.
- Google's colours, guests, Meet links as fields, event types and alarms: the file gives title, place, notes and
  times, and that is what Almanac keeps.
- Other providers' addresses (Outlook, iCloud): brief 18 accepts Google's host only. A wider list is a later brief.
- The file import stays for a one-time copy into an editable calendar.

## What the build learned

Brief 18, 2026-12-02: the holidays address linked in 0.6 s with 111 events in the window, each year its own `UID` (so
search lists every year), and a second sync wrote nothing. rrule-temporal refuses a floating `UNTIL` on a zoned series
(the expander reads it in the series' zone) and stops past 10,000 steps (skipped as unreadable).
