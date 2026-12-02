# Brief 13: A settings page, reached from the account menu

**Depends on:** nothing. Brief 14 (the notification centre) and brief 16 (the .ics import) build on it.

**Builder:** Sonnet. It moves existing dialogs onto one page; the server does not change.

**Before you start:** run `brief-board guide` (the repo's `CLAUDE.md` says so).

Filed 2026-12-02. One Settings page holds what the account menu opens as five separate dialogs today.

## Context

The owner on 2026-12-02: "For change username and change password there should be a settings options which opens a page with username and password change functionalities. On that settings page we should also have time zone and theme. [...] Calendar feed should be in settings page too."

What the code does today, in [layout/AccountMenu.tsx](../../../web/src/layout/AccountMenu.tsx): the avatar menu lists "Change username…", "Change password", "Sign in with Ward" (Linked / Not linked), "Time zone…", "Theme…", "Notifications", "Calendar feed…" and "Sign out". Each opens its own dialog: [account/ChangeUsername.tsx](../../../web/src/account/ChangeUsername.tsx), [account/ChangePassword.tsx](../../../web/src/account/ChangePassword.tsx) (a module-level open flag, `openChangePassword`), [account/WardLinkDialog.tsx](../../../web/src/account/WardLinkDialog.tsx), [account/TimeZoneDialog.tsx](../../../web/src/account/TimeZoneDialog.tsx), `account/ThemeDialog.tsx`, [account/Notifications.tsx](../../../web/src/account/Notifications.tsx) and [account/CalendarFeed.tsx](../../../web/src/account/CalendarFeed.tsx). The routes are a hand-rolled table in [router.ts](../../../web/src/router.ts) (`home`, `login`, the four views, `search`), and [layout/AppShell.tsx](../../../web/src/layout/AppShell.tsx) draws the page for `place.kind` `view` or `search`.

Who owns the username and password? Almanac does. Sign-in is the vendored Ward auth library (`web/vendor/ward`, `server/vendor/ward`) running inside Almanac's own server: the local account, its username and its password sit in Almanac's database (`auth_users`), and `useChangePassword`, `useSetLocalPassword` and `useRenameUser` call Almanac's own `/auth/*` routes. Linking Ward only adds a second way in; it does not move the password to Ward. So the settings page changes both itself and does not link out to Ward's console.

## Decisions

All settled. None of them is open.

- **A new route `settings` at `/settings`**, added to `ROUTES` in `router.ts` and drawn by `AppShell` like the search page: the top bar stays, the title reads "Settings", and a back control returns to `lastViewRoute()` (the existing helper search uses). The Search box and view switch are hidden on this page as they are on the login page; the sidebar column is not drawn (the page is a column of cards, nothing to pick a date from).
- **Reached from the avatar menu.** The menu becomes: a header line with the username (not clickable), "Settings", then "Sign out". All the other items leave the menu. On a phone the page is full width under the same top bar.
- **One page, cards in one column, `max-w-[640px]`**, each card a surface (`bg-surface`, hairline, `shadow-card`) with a heading, in this order. A familiar page like Google's settings: sections, not tabs.
  1. **Account**: Change username (inline field with a Save button; refusals beside it as `ChangeUsernameDialog` words them), Change password (current, new, repeat; or "Set a password" for a Ward-only account, as `ChangePasswordDialog` does today), and "Sign in with Ward" with its Linked / Not linked state and a Link / Unlink button that still opens `WardLinkDialog` (it asks for the password again, by the estate's rule; a dialog is right for that).
  2. **Time zone**: the current zone and a "Change" button that opens `TimeZoneDialog` (a long searchable list is a dialog, not inline).
  3. **Appearance**: Light / Dark / System as the existing radio rows, inline, applied at once (the `useTheme` store).
  4. **Notifications**: the existing `NotificationsPanel` (the push switch, the iOS and blocked help, "Send a test") inline. The bell and its list come in brief 14; this card keeps only the phone-push switch and is renamed "Phone notifications" then.
  5. **Calendar feed**: the existing `CalendarFeedDialog` content inline (turn on, the one-time link, copy, new link, turn off).
- **Reuse, do not copy**: split each dialog into a content component and a thin dialog wrapper only where the dialog stays (`TimeZoneDialog`, `WardLinkDialog`); for the ones that move onto the page, the content component is drawn inline and the dialog and its menu entry are deleted. `ChangePassword.tsx`'s module-level `openChangePassword` goes away with the dialog. Keep every message string and every test that covers the logic (`actions`, `checkPasswords`, `calendar-feed`, `notifications` tests); change only what draws.
- **Field look**: the controls follow brief 11's tokens if it has landed, otherwise today's; do not wait for it.
- **Unslop todo row folded** (`corpus/todos/unslop-the-ui.md`, "Calendar feed"): the line in `CalendarFeed.tsx` (`FEED_MESSAGES.what`) becomes `It holds every event in all your calendars, read-only and without reminders. Reminders stay with Almanac's notifications.` The page has the same words in its own test. The todo's row for it is marked done. Other rows are not touched.
- **Controller's call (owner may overrule):** time zone keeps its dialog, since the zone list is long and searchable; the owner asked for the option on the page, and it is on the page as a row with a Change button. Alternative: an inline searchable list.

## Files you OWN

- [router.ts](../../../web/src/router.ts) and its test, [layout/AppShell.tsx](../../../web/src/layout/AppShell.tsx), [layout/AccountMenu.tsx](../../../web/src/layout/AccountMenu.tsx), [layout/TopBar.tsx](../../../web/src/layout/TopBar.tsx) (hide the search and view switch on this page)
- everything in [web/src/account/](../../../web/src/account/), plus a new `web/src/settings/` folder for the page and its cards
- `web/e2e/` specs that open the account menu items (update them to the new path) and one new spec for the page
- `corpus/wiki/features.md` (the account menu section), `corpus/wiki/web-app.md` (the routes), `corpus/wiki/calendar-feed.md` and `notifications.md` (where the dialog was named), `corpus/todos/unslop-the-ui.md` (the one row), `corpus/log.md`, this brief's outcome

## Files you must NOT touch

- `server/`, `shared/`, `web/vendor/`, the calendar view and the event editor.

## Steps

1. Before shots (1280x800 light, 390x844 dark): the account menu open and each of its dialogs.
2. Add the `settings` route, its page shell in `AppShell`, and the back control; route tests.
3. Build the five cards from the content components; delete the dialogs that moved and their menu entries; keep `TimeZoneDialog` and `WardLinkDialog`.
4. Shrink the account menu to the header, "Settings" and "Sign out"; keep its notice line for failed sign-out.
5. Tests: the card logic that has tests today still passes; a static render of the page shows the five headings; a rename and a password change reach the same `/auth/*` calls as before (the existing action tests).
6. After shots: the page at 1280 light and 390 dark; the menu. Read them for clipping and for the card widths.
7. Update the wiki pages named above, and mark the unslop row.

## Acceptance

- [x] `/settings` shows Account, Time zone, Appearance, Phone notifications and Calendar feed; every function the five old dialogs had still works from it (username, password, Ward link and unlink, zone, theme, push switch, feed).
- [x] The avatar menu holds only the username line, Settings and Sign out; no dead entry remains and `grep -rn "openChangePassword"` finds nothing.
- [x] A reload on `/settings` stays on it; Back and the back control return to the last view.
- [x] No sign-in or password text changed apart from the one unslop row.
- [x] Shots are in `corpus/verify/2026-12-02-settings/`.
- [x] `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts almanac deploy` from the vps-deploy checkout (web only; the server does not change).

## Owner decisions

- Asked 2026-12-02 (owner): "For change username and change password there should be a settings options which opens a page with username and password change functionalities. On that settings page we should also have time zone and theme. [...] Calendar feed should be in settings page too."
- The controller's calls: both changes stay inside Almanac (the account is Almanac's, not Ward's), the zone list stays a dialog opened from the page, the card order, and the avatar menu shrinking to Settings and Sign out.

## Outcome (2026-12-02)

Built as specified. Commit 25be99f.

- **Route and shell:** `/settings` (`SETTINGS` in `router.ts`), `placeOf` and `documentTitle` know it, `AppShell` draws `SettingsPage` in `main`. `TopBar` takes `onBack`: a Back control replaces the main menu, and Today, the step arrows, the search box and the view switch are not drawn; the sidebar, the phone's Create button and view bar are left out too. Back is `goBack(lastViewRoute())`.
- **Menu:** the username as a group heading, Settings, Sign out; the notice line stays for a failed sign-out. `zoneCity` moved to `account/time-zones.ts`.
- **Cards** (`web/src/settings/SettingsPage.tsx`): Account (`UsernameForm`, `PasswordSection`, Ward row), Time zone (row and Change, `TimeZoneDialog` stays), Appearance (`ThemeChoice`, was `ThemeDialog`), Phone notifications (`Notifications`), Calendar feed (`CalendarFeed`). The username, password, notifications, theme and feed dialogs and their menu entries are gone; `openChangePassword` and `changePassword` are deleted. Every message string is unchanged except the feed line (the unslop row, marked done).
- **Ward return:** Ward sends the person back to the app's root, where the old password dialog used to open itself from `useWardResult`. `AppShell` now replaces the route with `/settings` once, when a Ward result or error is present. The link notice shows in the Ward row instead of the menu.
- **Tests:** `settings/settings.test.tsx` (the five headings in order, the account card, the zone row), router and `placeOf` cases, `UsernameForm` and `ThemeChoice` tests; `web/e2e/settings.spec.ts` (menu items, reload, back, zone dialog); the theme, feed and focus specs and `OPEN` helpers moved to the page.
- **Shots:** `corpus/verify/2026-12-02-settings/` (before: the menu and six dialogs; after: the page at 1280 light and 390 dark, upper and lower, the menu, the zone dialog).
- **Known failures, not from this brief:** three `theme.spec.ts` tests (first visit, the project's theme, System follows) still expect the old beige ground `rgb(237, 237, 232)`; the gray palette made it `rgb(236, 238, 241)`.
- **Left:** the Phone notifications card heading is as brief 14 will keep it; the notification centre is brief 14.
