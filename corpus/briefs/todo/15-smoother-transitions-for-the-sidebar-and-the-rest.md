# Brief 15: Smoother transitions for the sidebar and the other interactions

**Depends on:** brief 11 (it restyles the view switch this brief leaves alone) and brief 13 (the account menu changes). Neither blocks the sidebar work; run after them so the shots match.

**Builder:** Opus for the research step and the choices; the CSS itself is small.

**Before you start:** run `brief-board guide` (the repo's `CLAUDE.md` says so).

Filed 2026-12-02. A short look at how the well-known calendars move, then the specific transitions added, with durations and easings named.

## Context

The owner on 2026-12-02: "We should have some smoother transition for sidebar collapse and other interactions, research for a better ui/ux."

What moves today:

- **The sidebar column** (wide screens): [layout/AppShell.tsx](../../../web/src/layout/AppShell.tsx) renders `<aside id="sidebar" ... hidden={!columnOpen}>` and gives `main` a `pl-7` when it is closed. The `hidden` attribute removes the column in one frame and the calendar jumps wider. That is the abrupt part.
- **The phone drawer** ([components/ui/Drawer.tsx](../../../web/src/components/ui/Drawer.tsx)) animates in with `drawer-in` (240 ms) but has no exit animation.
- **Popovers, menus and dialogs** use entry keyframes from [styles/index.css](../../../web/src/styles/index.css): `float-in` (a 4 px translate, no fade), `dialog-in` (8 px), `sheet-in` (24 px), `scrim-in` (fade). They have no exit: a popover closing disappears in one frame. Tokens exist: `--duration-fast` 120 ms, `--duration` 180 ms, `--duration-sheet` 240 ms, `--ease-out` `cubic-bezier(0.22, 1, 0.36, 1)`.
- **View and range changes**: FullCalendar re-renders in place, so a click on Week, Month, Next or Today swaps the whole grid in one frame.
- **Reduced motion**: the base layer in `index.css` sets `animation-duration` and `transition-duration` to 1 ms under `prefers-reduced-motion`, and `web/e2e/motion.spec.ts` asserts that nothing keeps running with reduced motion on.

## Decisions

All settled. None of them is open.

- **Step 0, research, written into the outcome (not a wiki page; about ten lines).** Read the personal impeccable skill's animate guidance (the `animate` reference, if present; otherwise its motion rules in the main file) and look at how Google Calendar, Fantastical and Notion Calendar move on sidebar collapse, popovers and view change (their help or release notes, a public screen recording; do not sign in anywhere). Record: durations, easings, what they animate (width, opacity, transform) and what they leave still. The decisions below are the controller's starting set from the same sources; the research may only change a number, with the reason, never add an animation library.
- **No animation library.** CSS transitions and the existing keyframes, in the Tailwind layer. `grep` for `framer-motion`, `motion` and `react-spring` in `package.json` shows none today.
- **Sidebar collapse: width and opacity, 220 ms, `--ease-out`.** The column keeps its content mounted. On close: the `aside` width goes from `calc(var(--width-sidebar)+28px)` to 0 and its inner content fades to 0 over the first 120 ms; `main` takes the space through flex as it shrinks. On open, the reverse, with the content fading in over the last 120 ms. Implement the width with a wrapper whose width transitions and an inner element of fixed width with `overflow: hidden` on the wrapper, so the text never reflows mid-transition. When closed the wrapper is `inert` and `visibility: hidden` (after the transition, via `transition-behavior: allow-discrete` or a delayed `visibility`), so it leaves the tab order and the accessibility tree as `hidden` did. `aria-expanded` on the Main menu button stays.
- **If the width transition janks the calendar** (FullCalendar re-lays out on each resize frame), fall back in this order and say which in the outcome: (1) call `api.updateSize()` once at `transitionend` and set the calendar container to a fixed width during the tween; (2) animate `transform: translateX` and opacity of the column and snap the width at the start of closing or the end of opening. The check is a short walk with the week view open on the seed data and a performance trace of one collapse; "smooth" means no dropped frames visible in the trace at 1280x800, not a benchmark.
- **Popovers, menus, the account menu, the new notification panel:** enter `opacity 0 to 1` and a 4 px translate over 140 ms `--ease-out`; exit `opacity 1 to 0` over 100 ms `ease-in` (`cubic-bezier(0.4, 0, 1, 1)`, add `--ease-in`). Use Base UI's `data-starting-style` and `data-ending-style` hooks on the wrappers in `components/ui/` (Popover, Menu); the popups must stay mounted until the exit ends, which Base UI does when the ending style transitions.
- **Dialogs and sheets:** enter as today (180 ms, 240 ms for the phone sheet); add the exit: 120 ms fade and a 4 px translate for the dialog, the sheet sliding down 24 px over 180 ms, the scrim fading in step. The phone drawer gets its exit: slides out over 200 ms with `ease-in`.
- **View and range changes:** the calendar area fades in over 150 ms (`opacity 0.5 to 1`, `--ease-out`) when the view or the date range changes, by re-keying a CSS animation on the area, not by holding the old grid. No slide. A rapid second click restarts it. The year view and the phone week agenda get the same fade.
- **Hover and press** stay as they are (120 ms background transitions on buttons and rows). Add nothing there.
- **Reduced motion:** all of the above honour the existing 1 ms rule; `motion.spec.ts` must still pass. Under reduced motion the sidebar still opens and closes, only without the tween.
- **Never animate layout properties other than the sidebar's width**, and never a transition on `all`.
- **Not in this brief:** a sliding thumb on the view switch, the draft block (brief 12), page transitions between routes.

## Files you OWN

- [layout/AppShell.tsx](../../../web/src/layout/AppShell.tsx) (the aside and its wrapper), [components/ui/Popover.tsx](../../../web/src/components/ui/Popover.tsx), [Menu.tsx](../../../web/src/components/ui/Menu.tsx), [Dialog.tsx](../../../web/src/components/ui/Dialog.tsx), [Sheet.tsx](../../../web/src/components/ui/Sheet.tsx), [Drawer.tsx](../../../web/src/components/ui/Drawer.tsx), [Toast.tsx](../../../web/src/components/ui/Toast.tsx) only if its exit is abrupt
- [styles/index.css](../../../web/src/styles/index.css) (the new keyframes, `--ease-in`, the exit classes), [components/looks.ts](../../../web/src/components/looks.ts) (the `DIALOG` classes)
- [calendar/CalendarArea.tsx](../../../web/src/calendar/CalendarArea.tsx) and [year/YearView.tsx](../../../web/src/year/YearView.tsx) only for the fade key
- `web/e2e/motion.spec.ts` (add the new screens), the component tests that stub Base UI's overlays ([components/ui/dialog-stub.ts](../../../web/src/components/ui/dialog-stub.ts)) if an exit changes what they see
- `corpus/wiki/web-app.md` (a "Motion" paragraph: the durations and easings table), `corpus/wiki/overlays.md`, `corpus/log.md`, this brief's outcome

## Files you must NOT touch

- The server, the calendar's event drag and resize behaviour, the layout widths and breakpoints, the colours.

## Steps

1. Do step 0 and write the research into the outcome.
2. Sidebar: the wrapper, the width and opacity transition, `inert` and `visibility` when closed; walk it open and closed at 1280x800 with the week view, then the trace. Pick the fallback only if needed.
3. Overlay exits through `data-ending-style`; check each wrapper keeps the popup mounted until the exit ends and that Esc and outside clicks still close at once to the user (the animation is cosmetic).
4. The view fade.
5. Run the reduced-motion spec; add the sidebar and a popover to its screens.
6. Record a short before and after: two frame strips (or a recording) of the sidebar collapse, in `corpus/verify/2026-12-02-motion/`.

## Acceptance

- [ ] The sidebar tweens in 220 ms on open and close, with no text reflow and no focusable content while closed, and it works from the Main menu button.
- [ ] Popovers, menus, dialogs, the sheet and the drawer have an exit, and every duration and easing is the one named above or the research's recorded change.
- [ ] No `transition: all`, no new dependency, no layout property animated except the sidebar's width.
- [ ] With `prefers-reduced-motion`, nothing runs longer than 1 ms and `motion.spec.ts` passes.
- [ ] The component tests for the overlays pass.
- [ ] `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts almanac deploy` from the vps-deploy checkout (web only).

## Owner decisions

- Asked 2026-12-02 (owner): "We should have some smoother transition for sidebar collapse and other interactions, research for a better ui/ux."
- The controller's calls: the durations and easings above, the fade (not a slide) on view changes, and leaving the view switch without a sliding thumb.
