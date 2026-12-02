# Brief 11: The view switch, the search field and the inputs look right

**Depends on:** nothing. It builds on brief 09 (the gray ground, Ready for deploy); the numbers below come from the code at `main`.

**Builder:** Sonnet.

**Before you start:** run `brief-board guide` (the repo's `CLAUDE.md` says so).

Filed 2026-12-02. Three small fixes to controls, in one brief because they share the same tokens and the same shots.

## Context

The owner on 2026-12-02: "It looks pretty good but the double border on the time picker (day, week month year) looks kind of bad. Maybe you can use a better design for it. Search has a weird contrast in it between text and background. [...] The inputs should have white background i think."

What the code does today (all at `main`, after brief 09's tokens):

- **The view switch** is `ViewSwitcher` in [layout/ViewSwitcher.tsx](../../../web/src/layout/ViewSwitcher.tsx): a `<nav>` with `border border-outline bg-surface p-0.5`, and the current link adds `shadow-[inset_0_0_0_1px_var(--color-accent)]` on an `accent-tint` fill. That is two outlines nested a few pixels apart: the dark group edge (`--color-outline`, 3:1 by design) and the accent ring. That is the double border. The phone's `ViewBar` in the same file uses the same accent ring on its current item.
- **Search** is `SearchBox` in [search/SearchBox.tsx](../../../web/src/search/SearchBox.tsx): `FORM_CLASS` is `border border-outline bg-field` inside a top bar that is `bg-surface` (white in light). `--color-field` is `#e2e5e9` and `--color-outline` is `#7e8084` in [styles/index.css](../../../web/src/styles/index.css). A mid-gray 1 px edge around a fill that sits 1.2:1 from the white bar reads as a heavy dark frame around a dull gray well, and the muted placeholder sits on that gray. The text pairings themselves pass (muted on field 5.13:1); the look is the problem, not the ratio.
- **Inputs** use `INPUT` in [event/looks.ts](../../../web/src/event/looks.ts): `border-outline bg-field`. Dialogs and popovers are `bg-surface`, so every input is a gray well with a dark edge. The same `bg-field` and `border-outline` pair is in `components/Field.tsx` (the auth fields) and in the select and time-list triggers.

Approved rulings this touches: brief 09 (2026-11-29) set `--color-field` as the "sunk fill (inputs, wells)". The owner's ask of 2026-12-02 overrides it for light mode only; dark keeps its sunk fill. `corpus/wiki/redesign.md` and `decisions.md` say where the field role is recorded.

## Decisions

All settled. None of them is open.

- **The view switch becomes one segmented control**: a single outer edge, a sunk track, and a raised selected segment.
  - Track: `bg-field`, `rounded-[12px]`, `p-0.5`, **no border** (the fill is the edge; it is 1.2:1 against the white bar, which is enough for a grouping shape that has no state of its own, and each segment keeps a 36 px height as a target).
  - Selected segment: `bg-surface`, `shadow-raised`, `text-ink`, `font-semibold`, no ring. Unselected: transparent, `text-ink-2`, hover `bg-hover`.
  - The selection is told by the fill and the weight, and `aria-current="page"` stays. The control stays `<nav>` of links: it changes the URL, so it is not a Base UI `ToggleGroup` (that is for choices that stay on the page). The base-ui skill's segmented-look conventions (sunk track, raised thumb) are followed with plain links.
  - In dark: track `bg-field` (the sunk fill), selected `bg-control` (the raised fill, as the skill's dark segmented thumb) with the same shadow token.
  - The phone's bottom `ViewBar` drops its accent ring the same way: the current item keeps its `accent-tint` fill and `text-accent-ink`, with no inset ring. It was not mentioned by the owner, but it is the same control drawn twice and would otherwise keep the double edge.
- **Inputs get a white fill in light mode.** `INPUT` and its relatives use `bg-surface` in light and the sunk `--color-field` in dark. Implement it as one new token, `--color-input` = `light-dark(var(--color-surface), var(--color-field))`, so the rule lives in one place; replace `bg-field` on inputs, selects, the time list's trigger, the search field and the auth fields by `bg-input`. Wells that are not inputs (the day cells in the week grid, empty states) keep `bg-field`.
- **The edge of a white input stays visible.** A white input on a white dialog needs its edge (WCAG 1.4.11, 3:1 for the control's boundary). Add `--color-input-edge`, in light the lightest gray that reaches 3:1 against both `#ffffff` and the ground `#eceef1`, in dark equal to today's `--color-outline`. Replace `border-outline` on inputs by `border-input-edge`. Compute the light value in the outcome (expected around `#868b92`); it is softer than `#7e8084` only if the numbers allow it. If no lighter gray reaches 3:1 on the ground, keep `--color-outline` and say so. Focus keeps its 2 px focus-ring outline.
- **Search sits on the same input fill and edge**, with the same height (36 px, as now). That removes the gray-on-white well. The placeholder keeps `--color-field-placeholder` (muted, 6.49:1 on white). The leading icon and the clear button keep their colours. On a phone the open search covers the bar in `bg-surface` as now, so its input needs no edge there.
- **Controller's call (owner may overrule):** the selected segment is a raised white thumb, as Google Calendar's and Notion Calendar's view switches are, not an accent-tinted pill. This drops the accent from the switch; the accent stays on the Today button, the focus ring and the now line. Alternative: keep `accent-tint` as the selected fill and drop only the ring.

## Files you OWN

- [layout/ViewSwitcher.tsx](../../../web/src/layout/ViewSwitcher.tsx), [search/SearchBox.tsx](../../../web/src/search/SearchBox.tsx), [event/looks.ts](../../../web/src/event/looks.ts), [components/Field.tsx](../../../web/src/components/Field.tsx), [components/looks.ts](../../../web/src/components/looks.ts) (only if it holds an input class)
- the two new tokens in [styles/index.css](../../../web/src/styles/index.css), and any test that pins class names or token values ([styles/index.test.ts](../../../web/src/styles/index.test.ts))
- the select, time-list and date triggers that carry `bg-field border-outline`, found with `grep -rn "bg-field" web/src`
- `web/DESIGN.md` (the field role in the palette), `corpus/wiki/redesign.md` and `corpus/wiki/decisions.md` (the field role changes in light), `corpus/log.md`, this brief's outcome
- `web/e2e/shots.spec.ts` only to add the shots below

## Files you must NOT touch

- The FullCalendar sheet [calendar/fullcalendar.css](../../../web/src/calendar/fullcalendar.css), the sidebar and shell layout, the accent and state colours, dark mode's field fill.

## Steps

1. Before shots, at 1280x800 light and 390x844 dark: the week view with the switch and search in the bar, the quick-create popover and the event form open (inputs), and the sign-in page.
2. Add `--color-input` and `--color-input-edge`; compute the edge's contrast against white and the ground and write both numbers in the outcome.
3. Redraw `ViewSwitcher` and `ViewBar` as decided. Keep `aria-current`, `aria-keyshortcuts` and the `title` text.
4. Swap the input classes and the search field to the new tokens. Search `web/src` for leftover `bg-field` on inputs.
5. After shots, the same screens. Read them for clipping, a lost selected state, and white-on-white inputs with no visible edge.
6. Update `redesign.md` and `decisions.md`: the field role in light is now the surface fill, dated 2026-12-02, with the owner's quote; the reason is that dialogs are white and a gray well read as dull.

## Acceptance

- [ ] The view switch has one outer edge: no `border` on the track and no ring on the selected segment, in both `ViewSwitcher` and `ViewBar`.
- [ ] In light, inputs, selects and the search field have a `#ffffff` fill; in dark they keep `#0b0c0e`. The edge token meets 3:1 on white and on the ground in light and on the dark surface in dark, as the outcome lists.
- [ ] Text pairings on the input fill still meet 4.5:1 (ink, muted placeholder), listed in the outcome.
- [ ] The current view is still obvious without colour (fill and weight), checked in the shots.
- [ ] Before and after shots are in `corpus/verify/2026-12-02-controls/`.
- [ ] `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- Look at the before and after shots.
- `node cli.ts almanac deploy` from the vps-deploy checkout (web only). Brief 09 is also waiting for this deploy; one run ships both.

## Owner decisions

- Asked 2026-12-02 (owner): "the double border on the time picker (day, week month year) looks kind of bad. Maybe you can use a better design for it", "Search has a weird contrast in it between text and background", "The inputs should have white background i think."
- The controller's calls: the single sunk-track segmented control with a raised selected segment, the two new tokens, applying the phone bar the same way, and keeping the visible input edge for accessibility.

## Outcome

Done 2026-12-02. `ViewSwitcher` is a `bg-field` track with no border and a raised `bg-surface` selected segment (`bg-control` in dark), 32 px links; `ViewBar` lost its inset ring. New tokens `--color-input` (surface in light, field in dark) and `--color-input-edge` (`#848990` light, outline in dark) replace `bg-field border-outline` in `event/looks.ts`, `components/Field.tsx` and `SearchBox.tsx` (field and the wide opener). Edge contrast: `#848990` is 3.52:1 on white and 3.03:1 on the ground `#eceef1`; `#868b92` (the expected value) gives only 2.95:1 on the ground, so the lightest passing gray is `#848990`, slightly softer than `#7e8084`. Dark edge is `#7e8184` on the `#1d2024` surface (about 4:1). Text on `#ffffff`: ink about 17:1, muted placeholder 6.49:1. The current view reads by fill, shadow and weight. Left as is: the sidebar's rename field (`calendars/CalendarRow.tsx`, a borderless inline field). Shots in [verify/2026-12-02-controls/](../../verify/2026-12-02-controls/).
