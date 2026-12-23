# Brief 37: A sign-out that fails keeps the reminders in that browser

**Depends on:** none.

**Builder:** Opus: sign-out, and a race between turning the reminders on again and a second sign-out.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from the owner's answer of that day. Satchel has the same rule since its sign-out was moved to push
1.1.0. The code was read again before filing. Line numbers are from that day.

## Context

A person whose sign-out fails stays signed in, and their reminders will go on coming.

Signing out ends the reminders first, because the server's delete needs the session: `signOut` in
`web/src/account/actions.ts:52` calls `forgetPush`, then `logout()`. When the logout fails, for example with the
connection gone, the page says so and the person is still signed in. The reminders are off by then, nothing says it, and
the next one doesn't come.

Satchel solves it in `SignOutButton` (`web/src/auth/AuthGate.tsx`) with `hasPush` and `restorePush`
(`web/src/push/account.ts`): it looks whether this browser had notifications, and turns them on again after a failed
logout. When that fails too, it says that they are off.

## Decisions

All settled. None is open.

- **After a failed sign-out the reminders are turned on again, if this browser had them.** When that fails, the page says
  they are off. This is the owner's answer, 2026-12-23: as Satchel.
- **"Had them"** means that the permission is granted and the service worker registered for exactly `push.scope` has a
  subscription. It never asks for permission. The library compares the scope the same way (`web/vendor/push/push.js:88`),
  because a browser may answer with the registration of a wider scope.
- **Turning on again is the library's `enablePush(push)`**, and only its answer `on` counts as success.
- **No question of its own about the session.** `enablePush` asks the server for the key first. If the session is over,
  that call answers 401 and the app goes to the sign-in page, before anything is subscribed.
- **The failure shows at once, as today.** Turning on again runs behind it. When it fails, the notice becomes the same
  message with one sentence more: `Notifications are off in this browser now.` Its six seconds
  (`web/src/layout/AccountMenu.tsx:9`) start again. When it works, the page says nothing about it.
- **A second "Sign out" waits until the first turning on has ended.** Otherwise the browser could be subscribed again
  just after the second sign-out looked, and its reminders would go on after the person has signed out. The wait is no
  longer than the network makes the sign-out itself wait.

## Files you OWN

- `web/src/account/actions.ts`, `web/src/account/sign-out.test.ts`
- `web/src/layout/AccountMenu.tsx`, a new `web/src/layout/AccountMenu.test.tsx`
- `corpus/wiki/notifications.md`: the paragraph about signing out (`:75-78`)

## Files you must NOT touch

- `web/vendor/`, `web/src/push/`, `web/src/account/Notifications.tsx`, `server/`

## What to do

1. In `actions.ts` write `hasPush` and `restorePush`. Both answer `false` instead of throwing.
2. In `signOut`: wait for a turning on that is still running, look whether this browser has a subscription, then
   `forgetPush` and `logout()` as today. When the logout fails, start `restorePush` if it had one, keep its promise in
   the module until it ends, and throw an error with today's message that also carries that promise, as `pushBack`.
   Without a subscription the error carries no promise.
3. In `AccountMenu` show the message as today. If the error has `pushBack` and it ends with `false`, set the longer
   notice and start its time again. Drop that answer when the person pressed "Sign out" again meanwhile, or when the
   menu is gone.
4. Test in `sign-out.test.ts`, against the real server as the file does today: after a failed logout the browser is
   subscribed and its row is back in the push store; a failed turning on ends with `false`; a browser without
   notifications isn't subscribed and isn't asked; a second sign-out during the turning on ends with no subscription, no
   row and no session.
5. Test in `AccountMenu.test.tsx`: the message alone, then with the second sentence, and neither after a new press.
6. Say in `notifications.md` what happens when the sign-out fails.

## Acceptance

- With reminders on and the logout answering 503, the browser is subscribed again and the server has its row.
- With the connection gone, the notice reads: "Almanac can't be reached. Check your connection and try again.
  Notifications are off in this browser now."
- The three tests `sign-out.test.ts` has today pass unchanged, and so do the sign-out tests in
  `web/src/account/account.test.ts:73-93`.
- The new test with two sign-outs fails when the wait in `signOut` is taken out. Say in the outcome that it was tried.
- A screenshot of the longer notice at 390x844, in light and in dark: it is inside the screen.
- `npm run check` exits 0. Deploy step: `node cli.ts almanac deploy` from the vps-deploy checkout (web only), the
  owner's.

## Outcome (2026-12-24)

The commit ending `(brief 37)`. `signOut` in `web/src/account/actions.ts` looks whether this browser had push, and after a
failed logout turns it on again behind the error, whose `pushBack` tells the account menu how that ended. The menu says
the message at once and adds the sentence when push stayed off.

**The five seconds are this build's choice.** The brief limits the wait by what the network makes the sign-out wait, and
the logout has no limit of its own. A turning on that hasn't ended after five seconds counts as failed, so the second
"Sign out" waits no longer than that, and the sentence comes while the first notice, six seconds long, still shows.

**More than the brief asked, all in the same race:**

- A turning on that a sign-out finds under way stops at its next step. After the five seconds this is what keeps a late
  answer from subscribing the browser during the second sign-out.
- When the second sign-out interrupts a turning on and fails too, push is turned on again. The menu drops the first
  answer at a new press, so otherwise nobody would hear that push is off.
- Pressing "Sign out" twice before the first is answered is one sign-out. Two would turn push on again under the second.
- The look for a subscription has the same five seconds, so a browser that never answers it can't hold up the sign-out.

**Where it differs from Satchel:** Satchel compares no scope when it looks for a subscription, has no limit, and its
button is disabled while the logout runs but not while push is turned on again. It keeps its line until a later try gets
push back; here the notice goes after six seconds, and a second failed sign-out in a browser that is off already says
only its own message.

**The waits, tried without them.** With the wait in `signOut` taken out, three tests fail: a second sign-out while the
browser subscribes, one while the server is being told, and the one with the push service that never answers. While the
key is being asked for, stopping at the next step is enough; with that taken out too, all three steps fail. Each other
new rule was taken out once and a test failed.

**In a real browser** (Chromium, a throwaway server, invented account, the browser's subscription replaced): after a 503
push is on again with a new row; offline the notice reads as in the Acceptance and lies inside 390x844 in light and dark.

**Left as it is:**

- Two tabs. A tab that signs out while another turns push on ends it: the server refuses the save and the browser is
  unsubscribed. But a save that reaches the server between the other tab's delete and its logout stays, with the
  subscription. It takes a lock shared by the tabs, in the notifications card too.
- A page closed or reloaded in the middle leaves push off with the person signed in. Only the card in Settings says so.

**Checks run:** typecheck, lint, format and conventions pass. Of 1224 tests one failed, so `npm run check` exited 1: a test
of linked calendars (`server/src/features/links/routes.test.ts:147`) takes today in UTC and the server takes it in
Bucharest time, so it fails between 00:00 and 02:00. It fails the same on the commit before. Not tried on a real phone or
with a real push service.
**Owner steps:** `node cli.ts almanac deploy` from the `vps-deploy` checkout (web only).
