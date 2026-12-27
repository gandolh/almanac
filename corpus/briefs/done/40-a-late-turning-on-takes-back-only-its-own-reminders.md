# Brief 40: A turning on that comes too late takes back only the reminders it turned on itself

**Depends on:** none.

**Builder:** Opus: races between two tabs, and a wrong step takes somebody's reminders away.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Two slow answers at once can leave the reminders of a browser wrong: off after a sign-out that failed, or on after the
switch was turned off. The card shows the truth at its next look, and no data is lost. After this brief each answer
that comes late undoes its own work and nothing else.

Both cases are in `web/src/account/actions.ts`, read in the code by the builder of brief 39 and read again now, not
run:

1. **A failed sign-out in another tab loses its reminders.** Tab A turns the reminders on, and its save is on its way.
   Tab B signs out, waits five seconds and takes A's turn (`takeSignOutTurn`, `:194-204`), so A's attempt is given up
   (`:150`). B removes the browser's subscription, its sign-out fails, and it turns the reminders on again with a new
   subscription (`turnPushBackOn`, `:186-192`). Now A's answer comes. `turnOnInTurn` (`:163-172`) sees an attempt that
   was given up and calls `forgetPush(push)`, which removes whatever subscription the browser has: B's.
2. **A switch pressed on and off again can end on.** An older attempt hangs and was given up. The person turns the
   switch on, which makes a newer attempt (`startAttempt`, `:86-89`), and then off (`disablePush(push)` in
   `web/src/account/Notifications.tsx:210`). The older answer comes. `isToUndo` (`:139`) asks for the newest attempt,
   and the older one is not that, so nothing takes it back.

## Decisions

All settled. None is open.

- **An attempt remembers the address of the subscription it handed to `save`,** and takes back only that one. Before
  `forgetPush` it compares it with the subscription the browser has now. Another one stays, and the attempt ends as
  "on", which is true. With none, it ends as given up, as today.
- **Turning off goes through `actions.ts` too,** as turning on does: a function beside `turnPushOn` gives up every
  attempt under way in this tab, then calls `disablePush(push)`. After a turning off no older attempt counts as
  replaced by a newer one, so each is undone at its next step.
- **A turning off in another tab is left out.** The two tabs share no list of attempts, and the next look puts it
  right.
- **No new key in the browser's storage and no new lock.** The names of the attempts live in the tab, as they do now.
- **The case without Web Locks is not touched.** Brief 39 settled it: such a browser goes on with the wait inside one
  tab.
- **Stored data stays as it is.** The only row on the server that can go is the one this attempt saved seconds before.
  A row for an address the browser no longer has stays until the push service refuses it, as brief 39 decided.
- **A person sees no new word and no new control.**

## Files you OWN

- `web/src/account/actions.ts`, `web/src/account/Notifications.tsx` (the one call that turns off)
- `web/src/account/sign-out.test.ts`, `web/src/account/notifications-flow.test.tsx`
- `corpus/wiki/notifications.md` (its paragraph about a sign-out that fails), `corpus/log.md`

## Files you must NOT touch

- `web/vendor/`, `server/`, `web/src/layout/AccountMenu.tsx`

## What to do

1. Force case 1 in `web/src/account/sign-out.test.ts`, with its second tab and its held save. The fake browser there
   gives one and the same new address to every subscription, so give each a new one, and hold only the first save. See
   B's subscription go on today's code.
2. Force case 2 in the same file: an attempt that hangs and is given up, then on, then off, then the old answer. See
   the reminders end on.
3. If one of the two can't be forced, stop there, write why, and repair nothing for it.
4. The two changes. Break each rule once by hand and see its test fail.
5. Rewrite the wiki paragraph in place: that page is at the lint's limit of 200 lines.

## Acceptance

- Case 1 ends with B's subscription in the browser and its row on the server. Case 2 ends with neither.
- On a throwaway copy with an invented account that has a second browser, that browser's row is the same before and
  after both cases.
- Every test that is in `web/src/account/sign-out.test.ts` and `web/src/layout/AccountMenu.test.tsx` today passes
  unchanged, with and without Web Locks.
- Walked in a real Chromium with two tabs and a server on this machine that holds the first save: the switch, the
  browser's own subscription and the server's row agree at the end. No real push service is asked.
- `npm run test:e2e` passes, and `npm run check` exits 0.

## Outcome (2026-12-27)

The commit ending `(brief 40)`. A turning on remembers the address it hands to `save`. When its answer comes late, it is
taken back only if the browser still has that address; another one stays and the attempt ends as "on". The switch turns
off through `turnPushOff` in `web/src/account/actions.ts`, which gives up every attempt under way in the tab, and no
attempt from before counts as replaced any more.

**Shown first.** Case 1 was forced with two tabs, the first one's save held before it reached the server and after: the
second tab's subscription went. Case 2 was forced with the old attempt held at "key" and at "subscribe", with and without
Web Locks, and through the card: the reminders ended on. All failed before and pass now.

**One more late answer, forced and mended the same way: a save that fails.** The library answers a failed save with
`unsubscribe()`, and in Chromium that ends the subscription the browser has now, not the one it was called on (read in
Chromium's source). So a late save that failed took away the other tab's reminders, or what the switch had turned on
meanwhile in the same tab. Now the failure is passed on only when what the browser has is the attempt's own, or nothing.

**Each rule was broken once, fifteen breaks, and a test failed each time.**

**In a real browser** (Chromium, two tabs, a throwaway server that holds the first save, an invented account, the
browser's push manager replaced): in case 1 the switch, the subscription and its row agree on the second tab's address,
at once and after a reload, with the save held before the server, after it, and failing. In case 2 all three are off. The
row of the account's second browser was the same before and after every one.

**Left as it is:**

- A save that reaches the server after its subscription ended leaves a row for an address the browser no longer has, as
  brief 39 decided. The walk showed one beside the second tab's row.
- A first tab held at "subscribe", not at the save, while the second tab's failed sign-out turns the reminders on again:
  the browser gives both tabs one subscription, so the first can't tell it is the other's and takes it back. Read in the
  code, not run. The tabs share no list of attempts.

**Checks run:** `npm run check` exits 0, and `npm run test:e2e` passes (172 passed, 224 picture specs skipped). The tests that were there
pass unchanged. Not tried on a real phone or with a real push service.
**Owner steps:** `node cli.ts almanac deploy` from the `vps-deploy` checkout (web only).
