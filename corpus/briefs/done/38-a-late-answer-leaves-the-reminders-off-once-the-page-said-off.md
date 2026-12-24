# Brief 38: A late answer leaves the reminders off once the page said they are off

**Depends on:** none.

**Builder:** Opus: a sign-out, and a race between a time limit and an answer that comes after it.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

After a sign-out that failed, Almanac turns the reminders on again and counts that as failed after five seconds. The
notice then says "Notifications are off in this browser now." The attempt goes on behind the notice, and an answer
that comes later still counts, so the reminders can be on although the page said they are off. Only the card in
Settings shows it. This brief makes what the page said stay true.

`turnPushBackOn` in `web/src/account/actions.ts:110-115` races `restorePush()` against `PUSH_WAIT_MS` in
`falseWhenLate` (lines 66-72). The race decides only what `pushBack` answers. The attempt itself is stopped by nothing
but a sign-out that is under way (`stopWhenSigningOut`, lines 85-100). `web/src/layout/AccountMenu.tsx:49-50` adds the
sentence when `pushBack` is false.

A browser has one subscription for Almanac. The library gives a second turning on the one that is there
(`web/vendor/push/push.js:78-87`) and unsubscribes it when a save fails (`push.js:145-155`). So a late attempt that is
undone without looking would also take away the reminders that the person has turned on in Settings meanwhile. The
card calls the library itself (`web/src/account/Notifications.tsx:192`), so `actions.ts` doesn't know of it today.
Read in the code, not run.

## Decisions

All settled. None is open.

- **Show it first.** Step 1 forces the late answer in a test. A builder who can't force it stops, writes why, and
  repairs nothing on a guess.
- **A late answer is undone, not announced.** The page has already told the person that the reminders are off, and the
  card in Settings then agrees. Saying "on again" would need a new sentence after the first one has gone, so a
  drawing. The person can turn them on in Settings.
- **When the five seconds run out, the attempt stops at its next step,** the way it stops today for a sign-out that is
  under way. An attempt that still ends with "on", because its save had already left, is taken back with
  `forgetPush(push)`.
- **Only the newest turning on is undone.** When a newer one has begun, by the switch in Settings or after a second
  sign-out that failed, the late one goes through and undoes nothing: it saves the same subscription for the same
  person.
- **The card turns the reminders on through a function of `web/src/account/actions.ts`,** so that a newer turning on
  is known there. The function calls the library's `enablePush(push)` straight from the tap, with nothing awaited
  before it, because the browser may refuse to ask otherwise. The card's messages and what it catches stay as they
  are.
- **An attempt that answers within five seconds is as today.** So is the look for a subscription, with its own five
  seconds, and so is a sign-out that finds a turning on under way.
- **No word changes** and the account menu is not touched.
- **Stored data stays as it is:** the only row that can be removed is the one this attempt saved seconds before. Rows
  of the person's other browsers and of other people are not touched, and there is no migration.
- **No real push service.** The tests fake the browser's push manager, as the file does today.

## Files you OWN

- `web/src/account/actions.ts`, `web/src/account/Notifications.tsx` (the call in `turnOn` and its import)
- `web/src/account/sign-out.test.ts`
- `corpus/wiki/notifications.md` (the paragraph "A sign-out that fails"), `corpus/log.md`

## Files you must NOT touch

- `web/vendor/`, `web/src/push/`, `web/src/layout/AccountMenu.tsx`, `server/`

## What to do

1. The test first, in the group "a sign-out that fails", with the file's own `hold` and fake timers: the sign-out
   fails, the step "subscribe" is held, five seconds pass, `pushBack` answers false, the step is let through. Today
   the browser ends subscribed with a new row. Then the same with "key" and with "save" held.
2. The function the card calls, then the stop after five seconds and the taking back.
3. Two tests for the newer turning on, each with "subscribe" held past the five seconds. In one the card's function is
   called before the step is let through, in the other a second sign-out fails. Both end subscribed, with the row.
4. The paragraph in the wiki page. The page has 200 body lines, which is the lint's limit: write it in the lines it
   has.

## Acceptance

- The three tests of step 1 fail before and pass after: once the held step is let through, the browser has no
  subscription, the push store has no row of it, and the session is still there.
- The two tests of step 3 pass, and each fails when the rule about the newest turning on is taken out.
- A row saved before for another browser of the same person is still in the store after each of the five.
- The tests that are in `web/src/account/sign-out.test.ts`, `web/src/account/notifications-flow.test.tsx`,
  `web/src/account/notifications.test.ts` and `web/src/layout/AccountMenu.test.tsx` today pass unchanged.
- In Chromium with a throwaway server, an invented account and the browser's subscription replaced, as in brief 37's
  walk: the logout answers 503 and the subscribe is held for six seconds. The notice has the second sentence, and ten
  seconds later the card in Settings reads "Off in this browser."
- The browser specs pass (`npm run test:e2e`). They were not run after brief 37.
- `npm run check` exits 0.

## Outcome (2026-12-25)

The commit ending `(brief 38)`. When the five seconds of a turning on after a failed sign-out are over, it stops at its
next step. If its save had already left, `forgetPush` takes it back. Only the newest turning on is undone, and the card
in Settings turns the reminders on through `turnPushOn` in `web/src/account/actions.ts`, so a newer one is known there.

**Shown first.** With "key", "subscribe" or "save" held past the five seconds, the browser ended subscribed with a new
row before this change. All three tests failed, and pass now.

**Each new rule was taken out once, and a test failed:** the rule about the newest turning on (both tests of step 3),
the card's part in it, giving up after five seconds, stopping at the next step, and the taking back. So did a wait
without an end, which keeps a person from signing out, and a taking back that ends the session.

**In a real browser** (Chromium, a throwaway server, an invented account, the browser's subscription replaced): the
logout answers 503 and the subscribe is held for six seconds. The notice has the second sentence, and ten seconds later
the card reads "Off in this browser.", also after a reload. With the switch pressed meanwhile the reminders stay on.

**Left as it is:**

- While a save is still on its way after the five seconds, the browser has its subscription for that long, so the card,
  opened just then, can say "On" until it looks again.
- Turning the reminders on and off again in Settings while the late attempt still hangs leaves that attempt free to turn
  them on: a newer turning on had begun.

**Checks run:** `npm run check` exits 0, and `npm run test:e2e` passes (172 passed, 224 picture specs skipped). The tests
that were there pass unchanged. Not tried on a real phone or with a real push service.
**Owner steps:** `node cli.ts almanac deploy` from the `vps-deploy` checkout (web only).
