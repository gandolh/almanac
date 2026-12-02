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

## Outcome (2026-12-02)

Built with the deviations below. Commits 88fdd02, 9327a06, 1ca0079, feb330e, 7970806, e6a0d78. Ready for deploy with `node cli.ts almanac deploy` (web only). The durations and easings are in [wiki/web-app.md](../../wiki/web-app.md), "Motion"; how the exits work in [wiki/overlays.md](../../wiki/overlays.md), "Exits".

**Step 0, research.** Searches of Google Calendar's help, Fantastical's release notes (Mac, iOS, Windows) and Notion Calendar's help and shortcut pages found no published duration or easing for any of the three, and nothing was measured from the apps themselves (no sign-in, no recording watched), so no product timing is recorded here. The nearest published system is Material 3, which Google Calendar is built on: durations in 50 ms steps (short 50-200, medium 250-400), a fade enters in 150 ms and leaves faster, enters decelerate and exits accelerate (`cubic-bezier(0.3, 0, 1, 1)` for a utility exit), and a duration grows with the area that moves. Fantastical on a Mac uses the system's split-view sidebar, whose timing Apple doesn't document (0.25 s is the common hand-picked value). The impeccable skill's animate guide agrees: 100-150 ms for feedback, 150-300 ms for a state change, exits faster than enters, transform and opacity first, a reduced-motion path for each. The brief's numbers sit inside all of that (popover enter 140 ms against Material's 150 ms fade, the 220 ms column against 250 ms), so none changed.

- **Sidebar.** A wrapper tweens its width over 220 ms on `--ease-out` around an aside of fixed width; the content fades out over the first 120 ms and in over the last 120 ms. Closed, the wrapper is `inert` and `invisible` once the width has run, so the column leaves the tab order and the accessibility tree; `aria-expanded` on Main menu still says it. FullCalendar re-lays out on each frame within budget, so neither fallback was needed: four untraced toggles at 1280x800 (headless Chromium on WSL, real clock) ran every frame at 16.7 ms with no long animation frame; a light trace of one collapse showed no dropped frame, 17 layouts of at most 1.7 ms and one 19 ms task at the click. A first trace with heavier categories on showed a few 33 ms frames, which the untraced runs didn't.
- **Exits.** Popovers, menus (the account and row menus), the notification panel, dialogs, the confirm, the phone's sheet and full-screen form, the drawer and toasts all play one; every duration and easing was read back in the browser (popover 100 ms and the dialog 120 ms on `cubic-bezier(0.4, 0, 1, 1)`, phone form and sheet 180 ms ending 24 px down, drawer 240 ms in and 200 ms out, toast 100 ms). Esc and a click outside start the exit at once; the closing popup takes no clicks. A synthetic touch swipe on the drawer follows the finger and slides out from where it was let go.
- **View fade.** The calendar, the year's months and the phone's week agenda fade from 50 % over 150 ms when the view or the first day of the range changes; a second quick click restarts it.
- **Strips.** `corpus/verify/2026-12-02-motion/`: the collapse before (one-frame jump) and after, and the open after, six frames each at 1280x800.
- **Checks.** `npm run check` exit 0. `motion.spec.ts` on light, dark and system: 24 passed, with a new case that samples the animations right after the sidebar's close and open, a popover's open and Esc, the account menu's open and Esc, and Next. On light: the draft, notifications, focus, phone, settings, feed, theme and first-screen specs passed (53). `bash corpus/lint.sh` clean.

Still instant, by design or as a limit: a choice (a menu item, Save, a confirmed action, a colour, an opened notification, Edit and Delete in the details) closes at once so its result shows without waiting; the bell clicked again while its panel is open unmounts the panel (its owner toggles it); and a second open aimed at the same anchor, or any sheet, during the 100-180 ms exit is dropped.

Deviations:

- Every new transition and the enters are under `motion-safe:`, so with reduced motion nothing runs at all, rather than running for 1 ms (the base-ui skill's rule 7 wins over the brief), e.g. `web/src/layout/AppShell.tsx:233`.
- Popovers, the sheet and dialogs keep a keyframe enter (`float-in`, `dialog-in`, `sheet-in` in `web/src/styles/index.css:212`): Base UI gives no `data-starting-style` to a popup that mounts already open, which is how their owners mount them. The menu and the drawer, which stay mounted, enter through `data-starting-style`. Every exit is `data-ending-style`.
- The closed column is 12 px wide, not 0 (`web/src/layout/AppShell.tsx:234`): it is the gutter `main`'s extra left padding gave, so the padding no longer switches and the width is the only layout property that animates.
- The popover's 4 px move starts from the anchor's side (`web/src/components/ui/Popover.tsx:19`), and `float-in` now fades too, which the account menu's error note shares (`web/src/layout/AccountMenu.tsx:12`).
- The dialog's scrim fades in with the panel (`web/src/components/looks.ts:20`), and the sheet's and the phone form's 24 px exit fade as they drop (`web/src/components/ui/Sheet.tsx:15`, `web/src/components/looks.ts:28`); a 24 px drop alone would end in a jump.
- A menu item closes the menu at once (`web/src/components/ui/Menu.tsx:35`): the item runs from `finalFocus`, after the menu unmounts, so an exit would delay Settings, Sign out and Rename by 100 ms.
- Toasts fade out over 100 ms, a value the brief doesn't name (the popovers'), and their viewport is a one-cell grid instead of a flex row (`web/src/components/ui/Toast.tsx:5`), so a replaced toast fades under the new one instead of pushing it aside.
- Owners mount most popovers, sheets and dialogs only while open, so Base UI alone couldn't keep them mounted: `web/src/components/ui/exit.ts:14` (`useExit`) holds the wrapper's open state and calls the owner's `onClose` after the exit; an owner that has passed `open={false}` is told at once. Its tests are `exit.test.ts`.
- Files outside the owned list: `web/src/components/ui/ConfirmDialog.tsx` (the same exit); `DialogCancel` in six Cancel buttons and `useDismiss` on two X buttons (`web/src/event/EventForm.tsx:197`, `event/scope.tsx:43`, `account/TimeZoneDialog.tsx:68`, `account/WardLinkDialog.tsx:67`, `calendars/CalendarList.tsx:134`, `event/DetailsPopover.tsx:100`, `event/QuickCreate.tsx:61`); `web/src/layout/WeekAgenda.tsx` (the fade); `web/src/layout/shortcuts.ts:74` and `web/src/calendar/CalendarArea.tsx:150`, where a closing popup no longer counts as open (the second Esc that clears a draft failed without it); `web/src/layout/range-fade.ts` with its test; `web/src/styles/index.test.ts:33` (145 tokens with `--ease-in`).

Left: the swipe was checked only headless with synthetic touch; try closing the drawer with a swipe on the Android phone after the deploy. The rename of `--duration` and `--duration-sheet` to the library's motion names waits for its own brief.
