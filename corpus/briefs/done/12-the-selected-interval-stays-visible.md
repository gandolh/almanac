# Brief 12: A selected interval stays visible on the calendar

**Depends on:** nothing.

**Builder:** Sonnet.

**Before you start:** run `brief-board guide` (the repo's `CLAUDE.md` says so).

Filed 2026-12-02. After dragging an interval, the draft stays drawn on the grid like Google Calendar's draft event block, until the event is created or the user clicks elsewhere.

## Context

The owner on 2026-12-02: "When selecting an interval, it should stay visible on the calendar view, not just show the popup and then dissapear."

What the code does today:

- [calendar/CalendarArea.tsx](../../../web/src/calendar/CalendarArea.tsx) sets `selectable: true`, `selectMirror: true`, `highlightClass: "cal-highlight"` and `unselectCancel: "[role=dialog], dialog"`. A drag fires `select`, and `selectionMade` calls `latest.editor.openQuickCreate({ ...span, anchor })` with the mirror or highlight element as the popover's anchor.
- [event/EventEditor.tsx](../../../web/src/event/EventEditor.tsx) calls `releaseSelection()` (which runs FullCalendar's `unselect()` through [calendar/selection.ts](../../../web/src/calendar/selection.ts)) in `closeQuick`, in `openCreate`, `openEdit`, `moreOptions`, on every route change, and at the start of `openQuickCreate` on a phone. So closing the quick-create popover by Esc, an outside click or Save always drops the selection, and a selection that the popover did not outlive is gone.
- The highlight colour is `--fc-monarch-highlight: color-mix(in srgb, var(--color-accent-tint) 60%, transparent)` in [calendar/fullcalendar.css](../../../web/src/calendar/fullcalendar.css): a faint tint with no edge, easy to miss, and the mirror (`cal-mirror shadow-raised`) is the dragged block, which FullCalendar removes on `unselect`.
- Whether the popover itself counts as "inside" for `unselectCancel` depends on its role: Base UI gives a popover popup `role="dialog"` (wrapped in [components/ui/Popover.tsx](../../../web/src/components/ui/Popover.tsx); confirm it in step 1), so clicking inside it keeps the selection.

So the premise holds in part: the highlight does stay while the popover is open, but it is faint, and it is dropped the moment the popover closes. The owner wants a draft block that stays until the event is made or the user clicks elsewhere.

## Decisions

All settled. None of them is open.

- **The selection is a draft block**, not a faint tint: a tinted fill in the accent with a 2 px accent left edge, the same radius as events, drawn over the time grid (`timeGrid`) and over the day cells in the month grid (`dayGridMonth`). Style it through `highlightClass` and the `cal-highlight` rule in `fullcalendar.css`, using `--color-accent-tint` at full strength with `--color-accent` for the edge. Contrast: the edge is a boundary, so 3:1 against both the ground and the day cell in light and dark; compute it in the outcome.
- **The block stays after the popover closes.** Esc or a click outside the popover closes the popover and keeps the selection. `closeQuick` takes an argument saying why it closed: `saved` or `more options` release the selection (the event now draws itself, or the full form opens); `dismissed` keeps it.
- **The selection ends** when (1) the user clicks a calendar cell outside it (FullCalendar's own `unselectAuto`, which `unselectCancel` already limits to outside dialogs), (2) a new drag starts, (3) an event is created from it, (4) the date or view changes (the existing `releaseSelection` on route change stays), (5) the user presses Esc a second time with no popover open: a key handler on the calendar area calls `unselect()`.
- **Clicking the kept block reopens the popover** with the same span, anchored on the block: that is how Google's draft works and it needs no new control. `onSelection` in `CalendarArea.tsx` already finds a pointer inside `.cal-highlight` and stops the swipe handler; extend it to open `openQuickCreate` for the current selection (keep the last `span` in a ref).
- **On a phone** the quick-create popover is replaced by the full form sheet (`openQuickCreate` on a phone goes to `openCreate`), so the selection is released there as today; the draft block is a desktop behaviour. Say so in the outcome.
- **Reduced motion and dark**: the block has no animation; in dark the tint uses the dark `--color-accent-tint`, as the tokens already define.
- Not part of this brief: the view switch, the transitions (brief 15).

## Files you OWN

- [calendar/CalendarArea.tsx](../../../web/src/calendar/CalendarArea.tsx), [calendar/selection.ts](../../../web/src/calendar/selection.ts), [calendar/fullcalendar.css](../../../web/src/calendar/fullcalendar.css)
- [event/EventEditor.tsx](../../../web/src/event/EventEditor.tsx) and [event/editor-session.ts](../../../web/src/event/editor-session.ts) (the close reason), their tests
- an e2e spec in `web/e2e/` for the behaviour, using the existing fixtures
- `corpus/wiki/features.md` (mouse interactions), `corpus/wiki/web-app.md` (the selection paragraph), `corpus/log.md`, this brief's outcome

## Files you must NOT touch

- The view switch and the controls (brief 11), the server, `components/ui/Popover.tsx` unless the role check shows the popover is not a dialog (then say so and fix only that).

## Steps

1. Confirm by reading and with one short walk which actions drop the selection today (Esc, outside click, Save), and write the list in the outcome.
2. Add the close reason and keep the selection on `dismissed`.
3. Restyle the highlight, week and month, light and dark.
4. Reopen on a click of the kept block; Esc with no popover clears it.
5. Tests: the close-reason logic as a plain function; the e2e: drag in the week view, press Esc, the block is still there; click an empty cell, it is gone; drag again and save, the block gives way to the event.
6. Shots at 1280x800 light and dark: the draft with the popover open, the draft with the popover closed, the month view's draft.

## Acceptance

- [ ] After a drag and Esc, the draft block is still drawn; a click on another cell clears it; saving replaces it with the event.
- [ ] Clicking the draft reopens quick create with the same time.
- [ ] The edge meets 3:1 in light and dark, listed in the outcome. Nothing animates under `prefers-reduced-motion`.
- [ ] The existing editor and selection tests pass; the new e2e spec passes.
- [ ] Shots are in `corpus/verify/2026-12-02-draft-block/`.
- [ ] `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts almanac deploy` from the vps-deploy checkout (web only).

## Owner decisions

- Asked 2026-12-02 (owner): "When selecting an interval, it should stay visible on the calendar view, not just show the popup and then dissapear."
- The controller's calls: the accent edge on the draft, the second Esc clearing it, a click reopening the popover, and phones keeping today's sheet.

## Outcome (2026-12-02)

Built as specified. Commit 7027232.

- **Before:** the highlight stayed while the popover was open (a click inside it keeps the selection because the Base UI popup is `role="dialog"`), but `closeQuick` released the selection on every close, so Esc, an outside click, Close and Save all dropped it. The highlight was a faint 60% tint with no edge.
- **Now:** `closeQuick(reason)` takes `saved`, `more options` or `dismissed` (`releasesSelection` in `event/editor-session.ts`, unit-tested); only `dismissed` keeps the block. The draft is `cal-highlight` (month and time grid fill) plus `cal-mirror` (the time grid's block), both styled in `fullcalendar.css` with `--color-accent-tint`, a 2 px `--color-accent` left edge and the event radius; the mirror's opacity and text colour are overridden. No animation was added.
- **Ends on:** a click on another cell (FullCalendar's `unselectAuto`), a new drag, a save, More options, a route change, and a second Esc with no dialog open (a capture-phase document key handler in `CalendarArea.tsx`, not a handler on the area, because focus is not in the area after the popover closes).
- **Reopen:** a pointerdown on the kept block (capture phase, also on the mirror, which is a `role=button`) calls `openQuickCreate` with the span kept in a ref, anchored on the block. Clicking another cell opens a fresh quick create for that cell, since a click selects an hour.
- **Phone:** quick create is the full form sheet there, so the selection is released as before; the draft block is desktop only.
- **Edge contrast** (accent edge against the cell it sits on): light 6.68 on surface, 5.29 on field, 5.58 on the tint; dark 9.87 on surface, 11.82 on field, 7.02 on the tint. All above 3:1.
- **Tests:** `editor-session.test.ts` (close reasons); `web/e2e/draft.spec.ts` (Esc keeps, second Esc clears, other cell clears, reopen with the same time, save clears, month draft), light and dark. Phone and motion specs still pass.
- **Shots:** `corpus/verify/2026-12-02-draft-block/` (week popover open and closed, month; light and dark).
- Left: with a phone-width window the draft is never drawn; unchanged.
