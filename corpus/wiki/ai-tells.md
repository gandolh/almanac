---
summary: What an unslop pass would change in Almanac's UI text and look, researched 2026-12-01 (brief 10, nothing changed). The words are mostly clean (4 Change, 5 Owner, 15 Keep of 24 findings; no AI vocabulary, no em dash, no exclamation mark, no emoji). The look is clean too (detector 0 hits on 128 files, with and without config; 11 judged findings, 1 Change, 10 Keep, 0 Owner). The Change rows were built in brief 20 (2026-12-11); the six owner calls all stayed as they were.
updated: 2026-12-11
---

# AI tells in Almanac's text and look

Research for [brief 10](../briefs/done/10-find-the-ai-tells-in-the-ui-text.md). Nothing outside `corpus/` changed then; [brief 20](../briefs/done/20-unslop-the-ui-text.md) built the word rows on 2026-12-11 (owner, 2026-12-09: recommended for all six calls, so every one keeps today's text). The
Change findings (four for the words, one for the look) are in [the todo](../todos/unslop-the-ui.md), which waits for
the owner's go. Quoted strings are copied from the source as of 2026-12-01.

## Summary

| Part | Measure | Count |
|---|---|---|
| Words | UI strings read (hand count; each ternary branch and template literal once, each name list once) | about 360 |
| Words | Files read | 75 non-test `.ts` and `.tsx` files in `web/src/` (the 11 in `components/ui/` by grep only), `web/index.html`, the manifest; the server and shared files at their message sites |
| Words | Findings | 24: 4 Change, 5 Owner, 15 Keep |
| Words | Change and Owner, by pattern | 11 (one thing, two wordings): 4. 14 and 27 (colon connector, a feeling in place of a fact): 1. 13 and 19 (en dash, curly apostrophe): 1. Not a numbered pattern (drift from the board, a separator, developer-style errors): 3 |
| Look | Files given to the detector, all of kinds it scans | 128 (62 `.tsx`, 63 `.ts`, 2 `.css`, 1 `.html`; 39 are tests) |
| Look | Detector hits, by rule | 0 (none in any rule), with config and with `--no-config` |
| Look | Judged findings | 11: 1 Change, 10 Keep, 0 Owner |

Almanac has little slop. The words say a cause and a next step, and the tells that remain are one message worded two
ways, one colon used as a connector and a few edges the board never drew. The look follows the approved board, and its
only drift is the web manifest's colour, which still holds the beige the owner replaced with gray on 2026-11-29.

## What was searched

- **Words.** `web/src/` (layout, calendar, calendars, event, year, account, search, auth, data, push),
  `web/index.html`, `web/public/manifest.webmanifest`, `server/src/features/` (the push title and body, the reminder
  text, errors that reach the page) and `shared/src/` (validation messages). Not searched: tests, comments, the corpus,
  `vendor/` copies, seed data, event titles and calendar names (data).
- **Greps.** `—`, `–`, `…`, `“ ” ‘ ’`, `!` inside strings, emoji ranges, the AI vocabulary (the skill's lists plus
  additionally, crucial, delve, enhance, seamless, robust, leverage, utilize, empower, elevate, unlock, journey,
  vibrant, effortless, powerful, streamline, comprehensive, ensure) and the UI phrases (`Oops`, `Whoops`, `Uh oh`,
  `Successfully`, `Something went wrong`, `Please `, `Welcome to`, `Get started`, `Let's`, `Click here`). The AI
  vocabulary matched only `ensureLoaded` and `ensureDefault` (function names). The UI phrases, exclamation marks and
  emoji matched nothing; no string has an em dash. `–` and `’` match only in `web/src/dates.ts`. Then every UI file was
  read for puffery, feelings, hedging and passive errors, and every thing the interface names was listed with its names.
- **Look.** On 2026-12-01, from the repo root: `node <run folder>/impeccable/scripts/detect.mjs --json web/src
  web/index.html`. Stderr was empty, so it did not run degraded. Result `[]`. Again with `--no-config --no-design-system
  --no-inline-ignores`: `[]`. The repo has no `.impeccable/config.json` and no `DESIGN.md`, so both runs loaded the same
  rules. The detector reads `.html .css .jsx .tsx .js .ts` here, so all 128 files were in scope (the manifest is JSON
  and was read by hand). Almanac has no PHP or other template. The JSON stayed in the session scratchpad. Then the
  stylesheet `web/src/styles/index.css`, the shared class strings and the screens' components were read against the
  product slop test, and `design/estate-redesign/` (README, directions, critiques, board notes, twins) for rulings.
  Searched and not found: gradient text, glows or halos, a purple-to-blue palette (the accent is moss), eyebrow chips,
  numbered section labels, side-border accents, bounce or pulse (every animation is ease-out and `motion-safe`),
  all-caps body text, emoji used as icons (`web/src/components/icons.tsx` is custom SVG).
- **Left out.** Rendered checks (contrast at real sizes, overflow, motion) need a running app. Whether the phone event
  form's card (`web/src/event/EventForm.tsx:209`) reads as a card inside the dialog's own surface is one of them.

## The words, before and after

Change findings (all four are in the todo):

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `web/src/api.ts:97` | `You're signed out. Sign in to carry on.` | `Your session ended. Sign in again.` | 11 |
| `web/src/calendars/CalendarRow.tsx:13` and `server/src/features/calendars/store.ts:93` | `You can't delete your only calendar. Almanac needs at least one.` and `This is your only calendar. Make another one before deleting it.` | both: `You can't delete your only calendar. Almanac needs at least one, so make another first.` | 11 |
| `web/src/account/CalendarFeed.tsx:22` | `It holds every event in all your calendars, read-only and without reminders: Almanac's notifications stay the reminder.` | `It holds every event in all your calendars, read-only and without reminders. Reminders stay with Almanac's notifications.` | 14, 27 |
| `web/src/calendar/CalendarArea.tsx:315` and `web/src/year/YearView.tsx:141` | toast action `Retry` | `Try again` | 11 |

Why each one:

- **One session end, two wordings.** `web/src/auth/messages.ts:56` and `:101` say `Your session ended. Sign in again.`
  for the same event. The api's own message names it twice differently ("signed out", "carry on"). The toasts ignore
  a signed-out error (`CalendarArea.tsx:312`), so it shows on few screens, but one fact gets one wording.
- **One refusal, two sources.** The page blocks the delete first. The server's text shows only when two tabs race. The
  proposal joins the reason and the next step, so neither drops what the other says. `web/src/calendars/calendars.test.ts:140-141`
  asserts only `can&#x27;t delete your only calendar` and `only calendar`, which the new text keeps.
- **A colon as a connector, then a feeling.** "Almanac's notifications stay the reminder" is the app's own claim in
  its own sentence; the colon adds nothing. The proposal puts the fact in its own sentence. `calendar-feed.test.ts:56`
  asserts only that no message says "alarm".
- **Retry or Try again.** Every inline error button says `Try again` (`WeekAgenda.tsx:110`, `DayCard.tsx:49`,
  `CalendarList.tsx:65`, `SearchResults.tsx:66`, `AuthGate.tsx:66`, `CalendarFeed.tsx:118`, `Notifications.tsx:109`).
  The two toasts say `Retry`. `Toast.test.tsx:51-52` uses `Retry` as its own sample label, so no test moves.

Keep rows (each with its reason):

| File and line | Text | Reason |
|---|---|---|
| `web/src/dates.ts:170`, `occurrence-text.ts:20` | `RANGE_DASH`, an en dash with spaces: `9 – 15 Nov 2026`, `10:00 – 11:00` | The controller's ruling 0 over the critic: date and time ranges are data in the app's format ([critique](../../design/estate-redesign/critiques/almanac-controller.md)). Pattern 13's en dash is waived by it. The board notes say U+2012; the code writes U+2013 and the code wins |
| `web/src/auth/messages.ts:3-105` | 28 sign-in and account messages | Plain, each names the cause and a next step. `Ward isn't set up right on this server. Check the WARD_OIDC settings.` (line 93) is for the owner and says where to look |
| `web/src/event/editor-state.ts:309`, `EventForm.tsx:149` | `The end must be after the start.`, `The event couldn't be saved. Try again.` | Word for word on the direction sheet (`direction-light.html:361,396`) |
| `EventForm.tsx:162`, `DetailsPopover.tsx:51` | `Event deleted` | Word for word on the sheet (line 365) |
| `web/src/layout/AccountMenu.tsx:66-83` | `Change username…`, `Time zone…`, `Theme…`, `Calendar feed…`, `Notifications`, `Sign out` | `Time zone…`, `Theme…`, `Notifications` and `Sign out` are drawn (sheet line 364). The ellipsis means a dialog opens |
| `editor-state.ts:421-427`, `scope.tsx:13-23`, `CalendarList.tsx:55`, `scope.tsx:47` | `Does not repeat`, `Every weekday (Monday to Friday)`, `Annually`, `This and following events`, `Edit recurring event`, `My calendars`, `OK` | Google Calendar's own words, used on purpose (`decisions.md`, "Google Calendar's layout"). `Does not repeat` and `My calendars` are also drawn. The glossary's `_Avoid_` on recurring event covers code and docs, not this label |
| 20 wait strings, such as `Loading…`, `Searching…`, `Saving…`, `Opening Ward…`, `Checking this browser…` | Short, each names a real wait | One form, an ellipsis for something in progress |
| `web/src/auth/LoginPage.tsx:68`, `web/index.html:7`, `manifest.webmanifest:4` | `Sign in to your calendar.`, `A personal calendar.` | Say what the app does |
| `shared/src/push.ts:57`, `push/routes.ts:64`, `reminders/message.ts:34` | `Almanac notifications are on`, `Reminders for your events will show like this.`, `${occurrence.title}, ${when}` | Plain; the reminder title assembles to `Standup, 10:00` or `Dentist, tomorrow at 14:00` |
| `messages.ts:105`, `AccountMenu.tsx:58` | `That didn't work. Try again.` | The fallback for a code the app does not know; no cause exists to name |
| `messages.ts:71,75,77`, `ChangePassword.tsx:39` | `Use 1 to 256 characters`, `at least 8`, `at most 1,024` | Ward's rules (`web/vendor/ward/ward-auth.js:16`); hard-coded here, so a change in Ward moves these lines |
| `LoginPage.tsx:161`, `AppShell.tsx:50,51` | `Sign in · Almanac`, `Search · Almanac` | A separator in a page title |
| aria and title labels | `Skip to the calendar`, `Previous month`, `Options for ${calendar.name}`, `Days of the week` and the rest | Short, one name for one thing |
| `Notifications.tsx:30,41`, `CalendarFeed.tsx:26` | The iPhone Home Screen steps, `ICSx⁵` | Instructions with Apple's and the app's proper names |
| `api.ts:89,105,114` | `Almanac can't be reached. Check your connection and try again.` and two more | Same words as `messages.ts:3`; each names the cause and the step |

## The look, before and after

The detector had nothing to rule on, so these are hand-read findings.

| File and line | What is there | Verdict | Rule or test point |
|---|---|---|---|
| `web/public/manifest.webmanifest:9,10` | `theme_color` and `background_color` are `#EDEDE8`, the old olive beige; `web/index.html:8,22` and `web/src/styles/index.css:35` use `#ECEEF1` | Change: set both to `#ECEEF1` | Drift from the 2026-11-29 ruling ([decisions](decisions.md), "Gray neutrals instead of olive-tinted ones") |
| `web/src/styles/index.css:35,128` | The gray ground, and cards with a hairline plus `shadow-card` (a 14 px soft shadow in light, none in dark at line 185) on `DayCard.tsx:30`, `MiniMonth.tsx:19`, `CalendarList.tsx:49`, `WeekAgenda.tsx:61`, `YearView.tsx:63`, `CalendarArea.tsx:161` | Keep: the board draws "Card, light: a hairline and a soft shadow" (`direction-light.html`, components row), and the gray ground is the owner's recorded override | Thin border with a wide soft shadow |
| `web/src/styles/index.css:130` | `--shadow-float`, a 28 px blur on menus, popovers and dialogs | Keep: the critique's `gpt-thin-border-wide-shadow` hit on the twins was dismissed, "a floating layer gets a hairline and a 28 px blur" | Border and shadow |
| `web/src/layout/DayCard.tsx:30`, `MiniMonth.tsx:19`, `CalendarList.tsx:49` | Three cards stacked in the left column | Keep: drawn as islands (the controller's ruling 4 sets their order); none sits inside another | Cards in cards |
| `web/src/layout/ViewSwitcher.tsx:67-78` | The phone bottom bar, an icon over a label | Keep: drawn; the board's bottom view bar replaces the Week menu | Icon tile over heading |
| `web/src/layout/TopBar.tsx:57`, `auth/LoginPage.tsx:65`, `auth/AuthGate.tsx:52` | The wordmark in the condensed face (`font-num`) | Keep: the tokens map sets `font-num` for "every date and time, the wordmark" | Display font in labels |
| `web/src/layout/AppShell.tsx:237` | A moss Create button over the content, round under 380 px | Keep: drawn (`.fab` in the twins) and ruled by the controller (item 5) | Gratuitous motion or affordance |
| `web/src/event/EventForm.tsx:221-352` | A small icon left of each field | Keep: one icon per row beside the label, not a tile over a heading; the form is drawn that way | Icon tile over heading |
| `web/src/styles/index.css:199-205` | Seven animations, all ease-out, all `motion-safe`; the wait text fades in after 400 ms | Keep: no bounce, pulse or glow | Bounce easing, pulsing dots |
| `web/src/event/EventForm.tsx:209` | On the phone, the fields sit in a bordered card with a shadow inside the full-screen dialog | Keep: the 390 twin draws the fields in a card; whether it nests visibly needs a render | Cards in cards |
| `web/src/components/ui/Switch.tsx:7`, `RadioGroup.tsx`, `ToggleGroup.tsx` | One switch, one radio and one toggle style across the dialogs | Keep: each control is styled once | One control styled three ways |

## Owner calls

1. **Curly apostrophes.** 1 line in 1 file (`web/src/dates.ts:201`, the `’26` in a week title; `dates.test.ts:122`
   asserts it); estate-wide call, recommend keep (the approved board chose them). Every other apostrophe in Almanac's
   text is straight (`can't`, `doesn't`), so the app has no board-set curly strings.
2. **Short week title.** `dates.ts:201,202` joins months with an unspaced `–` (`Dec ’26–Jan ’27`) while the long title
   at `dates.ts:180-184` spaces it (`Dec 2026 – Jan 2027`).
   - Keep the tight form: it fits the phone top bar, and the board draws no phone title.
   - Use `RANGE_DASH` in both: one form, and the board's ruling on ranges then covers both; `dates.test.ts:122` moves.
   - Recommendation: keep. The width is the reason and the short title is a different surface.
3. **The feed's names.** `CalendarFeed.tsx:67` labels the switch `Feed for a calendar app`; the dialog title (`:152`) is
   `Calendar feed`, the glossary's term, and the thing you copy is "the link" (`:86`, `:96`, `:118`). One thing, three
   names.
   - Keep: the switch says what the feed is for, and the link is the part you can copy.
   - Rename the switch to `Calendar feed`: the dialog then says it twice. `web/e2e/feed.spec.ts:12,44,65,88` select the
     switch by this name and move too.
   - Recommendation: keep. Renaming gives a doubled word and moves four selectors.
4. **The quick-create date line.** `QuickCreate.tsx:116` shows `Friday, 16 October · 10:00 – 11:00` with a middle dot;
   the board dropped the dot from the details popover (`whenLines` splits it into two lines), and quick create is not
   drawn.
   - Keep the dot: one line fits the small popover.
   - Show the date and the time on two lines as the popover does: `whenText` and its dot go, and `details.test.ts:57-71`
     move.
   - Recommendation: keep. Nothing here is an AI tell; the board's gate was about its own sheet.
5. **The states the board proposed.** The direction sheet draws `The week didn't load` with `Check your connection and
   try again.` (`direction-light.html:384`) and `Nothing this week` (line 382). The code says `Your events couldn't be
   loaded.` at `WeekAgenda.tsx:108`, `DayCard.tsx:47`, `CalendarArea.tsx:314` and `YearView.tsx:140`, and `No events` per
   day. The board's notes call these states "proposals, not today's strings".
   - Keep the code's wording: it is the same on five surfaces and the button says what to do.
   - Adopt the sheet's text for the week only, and add the cause line.
   - Recommendation: keep. The sheet's text fits the week only, and the day, year and toast would need their own.
6. **Server validation text.** `server/src/plugins/errors.ts:36-43` sends `title: an event needs a title` style
   messages (`path: text`) and the web shows `error.message` (`EventForm.tsx:149`). The form checks first, so they reach
   the screen only on a client bug or a stale tab.
   - Keep: they name the field and the rule, and the owner reads them.
   - Reword to plain sentences: about 30 messages in `shared/src` and `events/service.ts` would change.
   - Recommendation: keep.

## What the pass would do

- **Files.** Words: `web/src/api.ts`, `web/src/calendars/CalendarRow.tsx`, `server/src/features/calendars/store.ts`,
  `web/src/account/CalendarFeed.tsx`, `web/src/calendar/CalendarArea.tsx`, `web/src/year/YearView.tsx`. Look:
  `web/public/manifest.webmanifest`. Owner calls, if taken, add `dates.ts`, `CalendarFeed.tsx` or `QuickCreate.tsx`.
- **Tests and selectors.** None moves for the Change rows: `calendars.test.ts:140-141` still matches, no test asserts the
  other strings (greps over `web/src`, `web/e2e` and `server/src` for each). `web/src/layout/theme.test.ts:27` sets the
  old `#EDEDE8` in its own fixture and never reads the manifest.
- **Deploy.** The server file changes, so `node cli.ts almanac all` from vps-deploy (`server` alone would leave the
  manifest on the old build). Re-installing the phone app picks up the manifest colour.
- **Size.** Sonnet, one commit for the five Change rows. `npm run check` once at the end.
