# Brief 36: The event form asks before it drops what you typed

**Depends on:** none.

**Builder:** Sonnet: one question in one form, on wrappers that exist.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from the owner's answer of that day to a question of the improvements sweep. The code was read again
before filing. Line numbers are from that day.

## Context

A person who has typed into the event form and presses Esc by accident will be asked before the text is gone.

Today Esc, the ✕, Cancel and Android's Back close the form at once, and everything typed is lost. A press outside the
form is already ignored (`dismissOnBackdrop={false}`, `web/src/event/EventForm.tsx:182`). All four ways end in
`exit.dismiss` in `web/src/components/ui/Dialog.tsx`: Back at `:37`, Esc and the ✕ at `:43-44`, Cancel through
`DismissContext` at `:60`. The form's draft is one state (`EventForm.tsx:73`), so it can be compared with what the form
opened with.

## Decisions

All settled. None is open.

- **The form asks when something in it changed, and closes at once when nothing did.** This is the owner's answer,
  2026-12-23. It goes for a new event and for an edit, and for all four ways out.
- **"Changed" is by value.** A field that is changed and changed back asks nothing. Compared are the title, location,
  notes, the dates, all-day, the times when the event isn't all-day, the calendar, the reminder and the repeat.
- **The calendar is compared as the form shows it**, through `pickCalendar` (`EventForm.tsx:96`), so a calendar list that
  loads late changes nothing. The repeat goes through `sameRepeat` and `currentRepeat` in
  `web/src/event/editor-state.ts:482` and `:403`.
- **A title typed in the small popover counts as typed.** "More options" carries it into the form, so for a new event the
  form compares the title with an empty one.
- **The question is the existing `ConfirmDialog`.** Its words:

  | | New event | Edit |
  |---|---|---|
  | Title | `Discard this event?` | `Discard your changes?` |
  | Message | `It hasn't been saved.` | `They haven't been saved.` |

  The buttons are `Keep editing`, which has the focus, and `Discard`. Both words are from Postern. "Cancel" would be
  unclear right after someone pressed Cancel, so `ConfirmDialog` gets an optional `cancelLabel`, "Cancel" by default.
- **Esc, the ✕ and Back on the question mean `Keep editing`.** The form is still there with everything in it.
- **While a save or a delete runs, closing works as today**, with no question.
- **`Discard` closes the form the way Save does**, by `onClose()`.
- **Only the form asks.** The small popover, a reload and a closed tab stay as they are.

## Files you OWN

- `web/src/components/ui/Dialog.tsx`, `web/src/components/ui/ConfirmDialog.tsx`,
  `web/src/components/ui/ConfirmDialog.test.tsx`
- `web/src/event/EventForm.tsx`, a new `web/src/event/EventForm.test.tsx`
- `web/src/event/editor-state.ts`, `web/src/event/editor-state.test.ts`
- `corpus/wiki/overlays.md`: the `Dialog` and `ConfirmDialog` bullets

## Files you must NOT touch

- `web/src/components/ui/exit.ts`, `web/src/event/QuickCreate.tsx`, `web/src/event/EventEditor.tsx`, `server/`,
  `shared/`

## What to do

1. In `editor-state.ts` add a function that takes the opening draft, the draft now and the calendar each of them shows,
   and says whether they differ. It ignores `repeatTouched` and `origin`. Test each field, a change that is taken back,
   and a time that differs under an all-day event.
2. Give `Dialog` an optional `mayDismiss?: () => boolean`. Make one function that asks it and then calls
   `exit.dismiss`, and use that one for Back, `onOpenChange` and `DismissContext`. For Back it returns `false` when the
   form stays, which `useCloseRequest` takes as a refusal.
3. In `ConfirmDialog` add `cancelLabel`, and give its backdrop `forceRender`: Base UI draws no backdrop for a dialog
   inside another one, and the form behind the question must be dimmed.
4. In `EventFormDialog` keep the opening draft in a state of its own. When `mayDismiss` finds a change and nothing is
   running, set `asking` and return `false`.
5. Render the question only while `asking`, inside `Dialog`'s children, after `</form>` (`:368`). There Base UI knows it
   is inside the form's dialog, so Esc reaches only the question. `pendingLabel` is `Discarding…`; it is never seen.
6. Test in jsdom, with the real wrappers: each of the four ways with a changed title asks, `Keep editing` leaves the
   title in its field, `Discard` calls `onClose` once, an untouched form closes with no question, and a title from "More
   options" asks. For Back use the watcher that `web/src/components/ui/exit.test.ts:72` has.
7. Say in `overlays.md` what `mayDismiss`, `cancelLabel` and the backdrop are for.

## Acceptance

- Type a title in a new event and press Esc: "Discard this event?" with the focus on `Keep editing`. Esc again brings
  the form back with the title in it.
- Open an event and press Esc: it closes with no question.
- These pass unchanged: `web/src/components/ui/exit.test.ts`, `web/src/event/editor.test.ts`, the tests
  `ConfirmDialog.test.tsx` has today, `web/e2e/draft.spec.ts`, `web/e2e/focus.spec.ts` and `web/e2e/motion.spec.ts`.
- Two screenshots of the question over the form, at 1280x800 and 390x844, in light and in dark. The form behind it is
  dimmed on the computer, and nothing overflows on the phone.
- `npm run check` exits 0. Deploy step: `node cli.ts almanac deploy` from the vps-deploy checkout (web only), the
  owner's.

## Outcome (2026-12-23)

The commit ending `(brief 36)`. The form compares its draft with the one it opened with (`draftChanged` in
`editor-state.ts`) and asks through `ConfirmDialog`; `Dialog` has `mayDismiss`.

One thing the brief didn't foresee: Chrome ends a Back watcher whose request it won't let be refused, the form arms a
new one at once, and that one was newer than the question's. The next Back then did nothing. The question now renders a
moment later.

**In a real browser** (Chromium, invented events): Esc, the ✕, Cancel and Back ask after typing and close at once
without. `Keep editing` returns the focus to the title, the ✕ or Cancel, whichever had it. Esc in the list of times, in
the Repeat and Reminder lists and in the date picker closes only that. Back was tried as a close request with no key
event, under an Android user agent: eleven in a row with no press between alternated between the question and the form,
and the form never closed by itself, also when Chrome didn't let the request be refused. Not tried on a real phone.

On the phone the question takes the whole screen, as every `ConfirmDialog` does, so nothing is left to dim there.

A calendar chosen in the small popover and carried over by "More options" doesn't count as a change; only the title
does, as decided.

**Checks run:** `npm run check` (exit 0), the browser tests (`npm run test:e2e`) before and after.
**Owner steps:** `node cli.ts almanac deploy` from the `vps-deploy` checkout, then on the Android phone type a title and
press Back twice.
