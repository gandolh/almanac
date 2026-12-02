# Brief 17: Research: Google Calendar import and sync

**Depends on:** brief 16 (the file import exists; this research decides what a live link adds on top).

**Builder:** Opus. Research only. It changes no code.

**Before you start:** run `brief-board guide` (the repo's `CLAUDE.md` says so).

Filed 2026-12-02. It ends in a wiki page and in the build briefs it recommends, each with no open question.

## Context

The owner on 2026-12-02: "We should have some import functionality that let's you import or sync your events with google accounts (google calendars). I don't know how to do it yet, but do your research."

Brief 16 covers the one-time file import. What is open is whether a live link to Google Calendar is worth building for one user, and if so which of three routes. Almanac is a personal app on a small VPS behind Caddy, signs in through Ward, keeps events in SQLite, expands repeats on the server from RRULEs (presets only, [wiki/recurrence.md](../../wiki/recurrence.md)), and is served under a path of the estate's domain with its API at the `/almanac-api` prefix. Secrets live in `.env` (gitignored) and the deploy writes the box's `.env` ([wiki/architecture.md](../../wiki/architecture.md), "secrets"). Almanac has no admin role; the owner is the only real user.

## Decisions

All settled. None of them is open.

- **The three routes to compare**, each answered on the same eight points (what the user does, what Almanac stores, freshness, repeats and time zones, failure and revoke, what the owner must set up, running cost on the box, privacy):
  1. **A file import only** (brief 16), repeated by hand. The baseline. Say what the user does each month and what stays stale.
  2. **Subscribing to Google's secret iCal address.** Google gives each calendar a private URL ("Secret address in iCal format") in its settings. Almanac's server would fetch it on a timer and apply it with brief 16's parser. Check: how stale Google's feed can be (Google documents delays of hours up to a day), whether the secret URL can be turned off by a Workspace admin, what a leaked URL gives, and how the URL is kept (it is a bearer secret the server must read back, so it cannot be hashed like the feed token; decide plain in the database with file permissions, or encrypted with a key from `.env`).
  3. **The Google Calendar API with OAuth.** Read-only scope `https://www.googleapis.com/auth/calendar.readonly` (and the narrower `calendar.events.readonly`, and `calendar.calendarlist.readonly` for the list); an initial `events.list` with `singleEvents=false` and then incremental sync with `syncToken` (including the 410 Gone full resync); push notification channels (`events.watch`: an HTTPS webhook with a valid certificate, channel expiry and renewal, the `X-Goog-Channel-Token` check) against plain polling every N minutes with the sync token. For a single user the research should say plainly which is simpler and whether the webhook buys anything over a 5 to 15 minute poll.
- **Read these, and quote the limits with the page and the date read:** Google's Calendar API guides for Events and Sync resources and for Push notifications; the OAuth 2.0 for Web Server Applications guide; "Manage App Audience" or "Configure OAuth consent screen" in the Google Auth Platform help (the publishing statuses Testing and In production, the test-user cap, the unverified-app cap and warning screen); the OAuth refresh token expiration notes (the 7-day expiry of refresh tokens for apps in Testing status with an external audience and non-basic scopes, and the 6-month inactivity and 100-token rules); the "sensitive scopes" and verification requirements (`calendar.readonly` is a sensitive scope; what verification asks of a personal app: a privacy policy URL, a verified domain, a demo video). Search terms: "Google Calendar API sync tokens", "Google Calendar push notifications watch", "OAuth consent screen testing mode refresh token 7 days", "unverified app 100 user cap", "Google Calendar secret address iCal format refresh". Do not rely on memory for any limit; read the page and write the date.
- **The questions the page must answer for the owner's case (one Google account, the owner's own, used by one Almanac user):**
  1. Does Testing mode's 7-day refresh-token expiry make route 3 unusable, and does publishing to "In production" without verification (the unverified-app screen, the 100-user cap) fix it for one user? What exactly does the owner click through?
  2. Is verification ever needed for a one-user personal app, and what would it cost in effort if it were?
  3. How do imported Google events live in Almanac: as a read-only linked calendar (events marked with Google's colour and a lock, not editable) or as copies the user can edit? The research recommends one and gives the schema change (columns on `calendars` and `events`, for example `source`, `source_id`, `etag`, `sync_token`), what happens when Google deletes or moves an event, and what happens to Almanac's reminders for linked events.
  4. How Google's repeats map: Google returns RRULEs that are often outside Almanac's presets. With `singleEvents=false` the same "first occurrence only" loss as brief 16 applies; with `singleEvents=true` over a window (for example 12 months back and 24 ahead) every instance is a plain one-off and the unsupported rules disappear, at the cost of many rows. Recommend one.
  5. Time zones: Google's `start.timeZone` and the floating cases, against the user's display zone.
  6. Where the OAuth client secret and the refresh token live: the client id and secret as `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET` in the box's `.env` as the Ward values are (name the vps-deploy step that would write them; read-only look), the refresh token in the database encrypted with a key from `.env`, the redirect URI at Almanac's API prefix, and nothing in the repo or the corpus.
  7. Two-way sync (Almanac writing to Google) is out: say what it would add (a read-write scope, which is restricted for some uses, conflict handling) and recommend leaving it out.
  8. Disconnecting: revoking the token at Google and deleting the linked calendar's rows in Almanac.
- **Creating the Google Cloud project, enabling the Calendar API, the consent screen, adding the owner as a test user or publishing, and creating the OAuth client (type Web application, with the redirect URI) are OWNER STEPS.** The research writes them as an exact click path, current to the date read, so the follow-up brief can hand them over verbatim. Nothing in the research needs the owner to do them first.
- **Choose by these rules:** prefer the route with no secret to hold and no consent screen to maintain if its staleness is acceptable; prefer the API route only if the secret-address staleness or revocation behaviour is a real problem for the owner; count the owner steps and the box cost (memory, a timer, a public webhook) as the estate does ("optimize memory, not caps").

## Files you OWN

- `corpus/wiki/google-calendar-sync.md` (new; under the corpus page-size limit, with the two-key frontmatter), a row in `corpus/index.md` by `bash corpus/lint.sh --index`
- the follow-up briefs in `corpus/briefs/todo/` (numbers 18 and up, after the `ls` and board checks), their board tickets
- `corpus/wiki/decisions.md` (a short "Google Calendar" entry pointing at the wiki page and the chosen route), `corpus/wiki/open-questions.md` only if it must hold a real question, `corpus/log.md`, this brief's outcome

## Files you must NOT touch

- Any code, `.env` files, the Google Cloud console (read the public docs only; no sign-in anywhere), the vps-deploy checkout (read only).

## Steps

1. Read the sources above and take notes with page names and dates.
2. Write `google-calendar-sync.md`: the three routes compared on the eight points, the answers to the eight questions, the recommendation with its reasons, and what is left out.
3. Write the follow-up briefs the recommendation needs, in the repo's brief shape: for the likely route, one brief for the owner's Google setup and the server connection (the OAuth flow, the encrypted token, the first sync), one for the sync job and the linked calendar's schema, one for the settings card ("Google Calendar", connect, last synced, disconnect) and its display of linked events. If the research recommends the secret-address route or no live link, file the matching one or two briefs instead, or none with a clear reason in the page. Each has no open question, names its owner steps, and ends with the deploy command (`node cli.ts almanac all`).
4. Create the board tickets for them; run `bash corpus/lint.sh`; add the log entry.

## Acceptance

- [ ] The page quotes each Google limit with its source page and the date it was read; none comes from memory.
- [ ] The page answers all eight questions and states one recommendation with its reasons.
- [ ] The follow-up briefs are in `briefs/todo/` with their tickets, each with the owner's Google steps as an exact list where they apply, and no open question.
- [ ] No secret, client id, token or the production domain appears in the corpus.
- [ ] `bash corpus/lint.sh` passes.

## Owner steps

- None for the research. The follow-up briefs list the Google Cloud steps and the deploy.

## Owner decisions

- Asked 2026-12-02 (owner): "We should have some import functionality that let's you import or sync your events with google accounts (google calendars). I don't know how to do it yet, but do your research."
- The controller's calls: the file import is built first (brief 16) because it needs no setup; the live link stays read-only; which route to build is this research's output, not the owner's to pick now.

## Outcome (2026-12-02)

Researched, no code changed. Commits 3e88bc5 and b388557. The page is [wiki/google-calendar-sync.md](../../wiki/google-calendar-sync.md); the call is in [wiki/decisions.md](../../wiki/decisions.md), "Google calendars linked by their secret address".

- **Recommendation.** Link a Google calendar by its "Secret address in iCal format": the server fetches it every 15 minutes and keeps a read-only copy, one row per occurrence from 12 months back to 24 ahead. No Google Cloud project, client secret, consent screen or `vps-deploy` change. The address is the one secret, stored plain beside the copy it unlocks.
- **Filed.** [Brief 18](../todo/18-the-server-keeps-a-read-only-copy-of-a-google-calendar.md), the server (migration 8, the fetch, the expansion, the tick, the routes, the write guards, the feed and search), and [brief 19](../todo/19-settings-links-a-google-calendar-and-the-views-show-it-read-only.md), the Settings card, Other calendars in the sidebar and the read-only display. Both on the board, both end with `node cli.ts almanac all`.
- **New since the brief was written.** Google's Auth Platform has a Personal mode: for the creator's own account it needs no verification, has no user cap, no 7-day token expiry and no warning screen. It answers questions 1 and 2 and makes the API route the cheap fallback; its click path is on the page. No brief is filed for it.
- **The brief's premises not confirmed.** No Google page read documents a delay of hours to a day for the secret address; the reports of that are third-party and about Google reading other apps' links. No public page labels `calendar.readonly` sensitive (Google says the console shows it); the verification page's example of a sensitive scope is reading Calendar events. No page names a Calendar scope restricted.
- **Untested.** A private secret address (no sign-in was allowed): its freshness, whether it redirects, the key's shape. A public Google calendar's address was fetched twice instead: built per request, no `ETag`, gzip, the copies differing only in `DTSTAMP`. Brief 19's owner check asks both questions after the deploy; a stale address switches to the API route.

Deviations:

- `wiki/decisions-conventions.md` (the deploy entry moved there unchanged, to keep `decisions.md` under 200 lines) and `wiki/status.md` (a Google calendars line) were changed outside the owned list.
- The public holiday calendar's `.ics` was fetched with `curl` to read its headers; it is data, not a documentation page, and needed no account.
- `npm run check` was not run: no code changed.
