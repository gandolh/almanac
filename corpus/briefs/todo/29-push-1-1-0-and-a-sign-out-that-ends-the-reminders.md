# Brief 29: push 1.1.0, and a sign-out that ends the reminders

**Depends on:** my-personal-skills' task 82 (push 1.1.0).

**Builder:** Sonnet: a swap onto library functions.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by an improvements sweep over the estate's repos. The code was read again before filing. Line numbers
are from that day.

## Context

The notifications dialog moves to the shared push library, and signing out ends the reminders in that browser.

`web/src/account/Notifications.tsx:125-285` holds this app's copy of a flow that Satchel and Orangery also have. And
`signOut` in `web/src/account/actions.ts:42-46` leaves the browser's subscription with the account. After a sign-out
on a shared computer, reminders with the event's title and place keep arriving there, until the next person opens the
dialog.

## Decisions

All settled. None is open.

- **Vendor push 1.1.0** with the libraries repo's script, web and server copies both.
- **The dialog keeps its look and words.** Only the reading, turning on and turning off go to the library.
- **`signOut` calls the library's `forgetPush` before `logout()`.** It gives up after two seconds, so signing out
  works offline and with notifications off.

## Files you OWN

- `server/vendor/push/`, `web/vendor/push/`, `web/src/account/Notifications.tsx`, `web/src/account/actions.ts` and
  their tests

## Files you must NOT touch

- The server's push routes and store

## What to do

1. Vendor the library and read its changelog entry.
2. Swap the three functions, delete the local copies.
3. Test the sign-out with a subscription, without one, and with a server that never answers.

## Acceptance

- `Notifications.tsx` calls no `pushManager` itself.
- After a sign-out no row for this browser is left in the push store, and the browser has no subscription.
- `npm run check` exits 0. Deploy step: web only, the owner's.
