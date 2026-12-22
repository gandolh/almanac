# Brief 32: Back on Android closes what is open

**Depends on:** none.

**Builder:** Sonnet: one hook in the shared popup code, with a fake in the tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by the second, deeper improvements sweep over the estate's repos. The code was read again before
filing. Line numbers are from that day.

## Context

On an Android phone, Back with the event form open leaves the page behind the form. On the first page of the app it
closes the app, and what you typed is gone.

The form fills the phone's screen, so it looks like a page of its own and Back is the natural way out. But the form,
the event details, the confirm dialogs and the menus add nothing to the browser's history, and none of them listens
for Back. When there is an earlier page, the calendar moves to it and the form stays open on top.

The side drawer does close on Back. Its library uses the browser's `CloseWatcher` for that, on Android only. The
library's dialog, popover and menu don't.

## Decisions

All settled. None is open.

- **Back closes the topmost open thing and nothing else.** The page behind it doesn't move.
- **It closes the same way as its own Close or Cancel button**, with the same exit.
- **`CloseWatcher`, on Android only**, as in the library's drawer. No made-up history entries, because they would
  break Back and Forward between the calendar's pages.
- **One hook in `web/src/components/ui/exit.ts`.** `Dialog`, `ConfirmDialog`, `Popover`, `Sheet` and `Menu` use it.
- **The list of times in the form counts as an open thing.** Back closes the list first and the form second.
- **A confirm dialog that is still working stays open**, as it does for Esc today.
- **A browser without `CloseWatcher` behaves as today.**

## Files you OWN

- `web/src/components/ui/exit.ts`, `exit.test.ts`, `Dialog.tsx`, `ConfirmDialog.tsx`, `Popover.tsx`, `Sheet.tsx` and
  `Menu.tsx` in the same folder
- `web/src/event/TimeField.tsx`
- `corpus/wiki/overlays.md`, one paragraph

## Files you must NOT touch

- `web/src/router.ts`, `web/src/components/ui/Drawer.tsx`

## What to do

1. Read how the library's drawer does it (`drawer/root/DrawerRoot.js` in `@base-ui/react`), with its notes on `cancel`
   and `close`.
2. Write the hook and test it with a fake `CloseWatcher`: open, close, two on top of each other, a confirm dialog that
   is working.
3. Use it in the five wrappers and in the list of times.

## Acceptance

- With a fake `CloseWatcher` and an Android browser name, a close request closes the topmost popup and calls its
  `onClose` once.
- With a confirm dialog open over the form, the first request closes the confirm dialog and the second closes the
  form.
- On a computer no `CloseWatcher` is made, and Esc works as before.
- `npm run check` exits 0. Deploy step: web only, the owner's. After the deploy the owner presses Back on the phone
  with the form open, with the details open and with a menu open.

## Outcome (2026-12-22)

The commit ending `(brief 32)`. `useCloseRequest` in `components/ui/exit.ts` is used by the five wrappers and the list
of times; see `corpus/wiki/overlays.md`, "Back on Android". One thing the brief didn't foresee: when the browser won't
let a request be refused, it ends the watcher, so a working confirm dialog gets a new one. In Chromium with an Android
user agent, a native close request closed one thing at a time: the list of times then the form, a row menu and the
delete question before the side drawer. Not tried on a real phone.

**Checks run:** `npm run check` (exit 0), `exit.test.ts` (14).
**Owner steps:** `node cli.ts almanac deploy` from the `vps-deploy` checkout, then on the Android phone press Back with
the list of times open in the form, with the form, with an event's details, with the account menu and with the delete
question over the side menu.
