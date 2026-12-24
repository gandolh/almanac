# Brief 39: Turning the reminders on and signing out take turns

**Depends on:** 38, which gives the card and the sign-out one place to turn the reminders on.

**Builder:** Opus: a sign-out, and the order of requests that two tabs send.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A sign-out ends the reminders in its browser. That can fail when they are being turned on at the same moment, in
another tab or in Settings. Turning on and signing out get a turn that all tabs of the browser share, so that one has
ended before the other begins. No word and no screen changes.

Both are several requests, and two orders of them leave the subscription and its row after the sign-out:

1. **Two tabs.** One tab turns the reminders on in Settings (`web/src/account/Notifications.tsx:192`) while another
   signs out (`endPushAndSession`, `web/src/account/actions.ts:117-128`: `forgetPush`, then `logout()`). The first
   tab's save reaches the server between the other tab's delete and its logout. A row belongs to the user and not to a
   session (`server/src/features/push/store.ts:36-38`), so the logout doesn't remove it. Seen by the builder of brief
   37 in a walk with two tabs.
2. **One tab.** The sign-out waits only for the turning on that an earlier sign-out began (`turningOn`,
   `web/src/account/actions.ts:64` and `:120`), not for the card's. So turning the reminders on in Settings and
   pressing "Sign out" at once is the same race. Read in the code, not seen.

## Decisions

All settled. None is open.

- **Show it first.** Step 1 forces both orders in tests. A builder who can't force one stops for that one, writes why,
  and repairs nothing on a guess.
- **One Web Lock under one name** (`navigator.locks`), which all tabs of the site share. A turning on holds it in the
  mode `shared`, a sign-out holds it alone. So two turnings on never wait for each other, as today, a sign-out waits
  for those under way, and a turning on that comes later waits for the sign-out. One lock covers both cases, because
  requests from one tab queue as well. Tried on 2026-12-24 with the Web Locks of Node 26.15.0, on invented data.
- **Not while the browser's question is open.** The library asks for permission first (`web/vendor/push/push.js:136`)
  and must be called straight from the tap, so the lock is taken in the `key` step of the `PushApp` handed to it,
  before the key is asked for, where `pushUnlessSigningOut` hooks in today. It is held until the turning on has ended.
  A lock held during the question would hold up a sign-out for as long as the person leaves the question open.
- **A sign-out holds it from its look for a subscription until the logout is answered.** A turning on that waited then
  asks for the key. After a sign-out that worked, that is a 401 and nothing is subscribed.
- **A sign-out waits five seconds at most, in all** (`PUSH_WAIT_MS`): the wait for the lock and today's wait for
  `turningOn` run at the same time, not one after the other. Then it takes the lock away (`steal`). No tab can hold up
  a sign-out. The other way round, a turning on waits as long as the logout takes to be answered.
- **A turning on that lost the lock stops at its next step,** and one whose save had already left is taken back with
  `forgetPush(push)`. Until then the card's turning on may finish while the sign-out waits, so the card never shows a
  failure for something that worked. The attempt after a failed sign-out goes on stopping at once, as today.
- **The attempt after a failed sign-out lets go of the lock when its five seconds are over,** or a later sign-out
  would wait for it a second time.
- **What can still stay after a lost lock is a row without a subscription,** when the save arrives between the delete
  and the logout after more than five seconds. The browser has ended that subscription, so the push service refuses it
  and the server drops the row at its next message (`server/src/features/push/service.ts:30-34`), as today.
- **A browser without Web Locks goes on with today's wait inside one tab,** which now covers the card's turning on
  too. There is no message. Every iPhone that can take a push has Web Locks.
- **Turning off takes no lock:** it only removes. **The card's check on opening takes none either:** it saves a
  subscription that is there and makes no new one (`readPushState`, `web/vendor/push/push.js:113-129`).
- **Nobody is signed out who didn't ask, and nobody is kept from signing out.**
- **Stored data stays as it is:** no migration and no clean-up of rows that are there today. Rows of other browsers
  and other people are not touched.
- **No real push service.** The tests fake the browser's push manager, as `web/src/account/sign-out.test.ts` does.

## Files you OWN

- `web/src/account/actions.ts`, `web/src/account/sign-out.test.ts`, `web/src/account/notifications-flow.test.tsx`
- `corpus/wiki/notifications.md` (the paragraph "A sign-out that fails" and the one above it), `corpus/log.md`

## Files you must NOT touch

- `web/vendor/`, `web/src/push/`, `web/src/account/Notifications.tsx`, `web/src/layout/AccountMenu.tsx`, `server/`

## What to do

1. The tests first, seen to fail. Two tabs are two loads of the module (`vi.resetModules`) over one faked browser, the
   file's real test server and Node's own Web Locks (`locks` from `node:worker_threads`) in the faked `navigator`.
   With the file's `hold`: the first tab's turning on is held at "subscribe" and the logout is held too. The second
   tab signs out and runs as far as it gets, then the subscribe is let through, and then the logout. Today the row and
   the subscription are left with no session. Then the same inside one tab, with a turning on from the card.
2. The lock, in the function the card calls, in `restorePush` and in `endPushAndSession`.
3. A test with fake timers: a first tab whose "subscribe" gets no answer holds a sign-out for five seconds and no
   longer, and ends with nothing subscribed and no row once the answer comes.
4. Run the file's groups a second time with Node's Web Locks in the faked `navigator`: it has none today, so the tests
   that are there hold only the way without them.
5. The two paragraphs of the wiki page. The page has 200 body lines, which is the lint's limit: write them in the
   lines they have.

## Acceptance

- The tests of step 1 fail before and pass after: after the sign-out the browser has no subscription, the push store
  no row of it, and the session is over.
- A row saved before for another browser of the same person is still in the store.
- The tests that are in `web/src/account/sign-out.test.ts`, `web/src/layout/AccountMenu.test.tsx`,
  `web/src/account/notifications-flow.test.tsx` and `web/src/account/notifications.test.ts` today pass unchanged, and
  those of the first file pass with Web Locks too.
- In Chromium with two tabs of a throwaway server, an invented account and the browser's subscription replaced, as in
  brief 37's walk: the first tab's save is held back, the second signs out, the save is let through. The push store
  has no row of the browser and the browser no subscription.
- The browser specs pass (`npm run test:e2e`).
- `npm run check` exits 0.

## Outcome (2026-12-25)

The commit ending `(brief 39)`. One Web Lock, `almanac-push`, for all tabs of the browser. A turning on takes it `shared`
in the `key` step and holds it until it has ended. A sign-out holds it alone, from its look for a subscription until the
logout is answered. It waits five seconds at most, together with the turnings on of its own tab, then takes the lock
away. A turning on that lost it stops at its next step, and one whose save had left is taken back and counts as failed.

**Shown first.** Both orders were forced, with "key", "subscribe" and "save" held: the row was left after the sign-out
from another tab, and from the same tab. All of them failed before and pass now. The groups of `sign-out.test.ts` run
twice, without Web Locks and with Node's own, each test under a lock name of its own.

**Small calls of this build:**

- A turning on in Settings that came after the sign-out began keeps its place, also when that sign-out had to take the
  lock from an older one.
- A turning on that lost its turn shows the card's own "Couldn't turn notifications on. Try again."
- When the browser refuses the lock itself, both go on without it, so a sign-out is never kept waiting for it.

**Each new rule was broken once, and a test failed.** Among them: no limit to the wait and a refused lock that is waited
for, which keep a person from signing out, and a lost turning on that ends the session. Two breaks passed at first: the
lock taken before the browser's question, and the attempt after a failed sign-out that doesn't stop at once. The first
one's test got a clock that stands still, the second got a test of its own.

**In a real browser** (Chromium, two tabs, a throwaway server, an invented account, the browser's subscription replaced):
the first tab's save is held back, the second signs out, the save is let through. Before, the store kept the browser's
row; now neither has anything. The same in one tab. With a subscribe that never answers the sign-out took 5.4 s and left
nothing. A switch pressed while another tab's logout is on its way waits for it.

**Left as it is:**

- A turning on in one tab that lost its turn, with its save on its way, takes back the browser's one subscription when
  the answer comes. If the other tab's sign-out failed meanwhile and turned push on again, that goes too.
- Without Web Locks a sign-out waits for a turning on in its tab, but one that starts during the logout isn't held back.

**Checks run:** `npm run check` exits 0, and `npm run test:e2e` passes (172 passed, 224 picture specs skipped). The tests that were there pass
unchanged. Not tried on a real phone or with a real push service.
**Owner steps:** `node cli.ts almanac deploy` from the `vps-deploy` checkout (web only).
