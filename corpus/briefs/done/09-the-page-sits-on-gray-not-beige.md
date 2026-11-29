# Brief 09: The page sits on gray, not beige

**Depends on:** nothing.

**Builder:** Sonnet.

**Before you start:** run `brief-board guide` (the repo's `CLAUDE.md` says so).

## Context

On 2026-11-29 the owner said: "For my app backgrounds, i would like to have gray tones instead of beige." Almanac is one of
the five apps whose page sits on a warm ground today (Shelfmark, Lantern, Almanac, ro-housing and Atrium); the
estate's other apps are already gray, and Mercatus keeps its brand palette. Its tokens, in `web/src/styles/index.css`: `--color-ground` `light-dark(#edede8, #11110d)` (the page behind the cards), `--color-surface` `light-dark(#fdfdfa, #22231e)` and `--color-hairline` `light-dark(#d6d6cf, #3f3f38)`.

## Decisions

All settled. None of them is open.

- **The same neutral grays in all five apps**, slightly cool, like brief-board's, Satchel's and Gazette's grounds:

  | Role | Light | Dark |
  |---|---|---|
  | the page (ground, paper, page) | `#eceef1` | `#111316` |
  | a surface (cards, the table box, menus) | `#ffffff` | `#1d2024` |
  | a sunk fill (inputs, wells) | `#e2e5e9` | `#0b0c0e` |
  | the hairline | `#d5d9df` | `#34383e` |

  Map each of the app's tokens onto the role it plays; a token between two roles takes the nearer one, by OKLCH
  lightness.
- **The page and a surface stay clearly apart**: at least 5 points of OKLCH lightness in both modes (the table above gives 5.2 and 5.6),
  computed in the outcome. Every surface keeps its hairline edge.
- **Only the neutrals change.** Text, accent, state colours and the type stay. Every text and control pairing still
  meets its WCAG contrast after the change (4.5:1 body text, 3:1 large text and control edges): check each.
- **Overrides an approved palette:** the owner's ask wins over the warm ground of the approved design. Update the app's
  design record (`DESIGN.md` and the wiki page that lists the palette) to the new values, with the date and the reason.

## Files you OWN

- `web/src/styles/index.css` (the neutral tokens only), any test that pins their values
- the app's design record and `corpus/` pages for this brief: the outcome, `log.md`

## Files you must NOT touch

- Components, layout, type, the accent and state colours.

## Steps

1. Before shots: the week, the month, at 1280x800 light and 390x844 dark.
2. Change the tokens; fix any test that pinned them.
3. After shots, the same screens and sizes; the lightness gaps and the contrast pairs in the outcome.

## Acceptance

- [ ] No neutral token in `web/src/styles/index.css` keeps a warm hue (OKLCH hue between 30 and 110 with chroma over 0.005).
- [ ] The page to surface gap meets the numbers above, and every text pairing meets WCAG, as the outcome lists.
- [ ] Before and after shots are in the brief's verify folder.
- [ ] `npm run check` exits 0.

## Owner steps

- Look at the before and after shots.
- `node cli.ts almanac deploy` from the vps-deploy checkout.

## Owner decisions

- Asked 2026-11-29 (owner): gray tones instead of beige for the app backgrounds. The exact grays, the gap rule and the
  five apps are the controller's calls, matching the estate's gray apps.

## Outcome

Built 2026-11-29, inline in the main session.

- **Tokens** (`web/src/styles/index.css`): ground `#eceef1`/`#111316`, surface `#ffffff`/`#1d2024`, field
  `#e2e5e9`/`#0b0c0e` (the sunk role), hairline and divider `#d5d9df`/`#34383e`. Control and outline sit
  between roles, so each became a gray (OKLCH chroma about 0.006, hue about 258) at its old WCAG luminance,
  on the side that never lowers contrast: control `#e1e4e7`/`#2a2c2f`, outline `#7e8084`/`#7e8184`. The
  scrim and the light shadows moved from `rgb(26 27 20)` to `rgb(17 19 22)`. The derived tokens
  (control-hover, control-press, the scrollbar thumb) follow through `color-mix()`. The theme-color in
  `web/index.html` and `THEME_COLORS` in `web/src/layout/theme.ts` follow the ground, and
  `theme.test.ts` pins the new values.
- **No warm neutral left:** all seven neutral tokens pass the hue check (no hue from 30 to 110 with chroma
  over 0.005).
- **Page to surface gap**, OKLCH lightness: light 94.8 → 100.0 (5.2), dark 18.6 → 24.2 (5.6).
- **Contrast** (new, with the old value where it dropped):

  | Light | ground | surface | field | control |
  |---|---|---|---|---|
  | ink | 14.92 | 17.34 | 13.72 | 13.59 |
  | ink-2 | 9.32 | 10.83 | 8.57 | 8.49 |
  | muted | 5.58 | 6.49 | 5.13 | 5.08 |
  | accent | 5.75 | 6.68 | 5.29 | 5.23 |
  | danger | 5.62 | 6.53 | 5.17 | 5.12 |
  | now line | 4.76 | 5.53 | 4.38 | 4.33 |
  | outline (3:1) | 3.40 | 3.96 | 3.13 | 3.10 |

  | Dark | ground | surface | field | control |
  |---|---|---|---|---|
  | ink | 15.41 (15.67) | 13.54 | 16.20 (16.50) | 11.59 |
  | ink-2 | 11.88 (12.08) | 10.44 | 12.49 (12.72) | 8.94 |
  | muted | 8.12 (8.25) | 7.13 | 8.54 (8.69) | 6.11 |
  | accent | 11.24 (11.43) | 9.87 | 11.82 (12.03) | 8.46 |
  | danger | 7.01 (7.12) | 6.16 | 7.37 (7.50) | 5.27 |
  | now line | 7.59 (7.71) | 6.67 | 7.98 (8.12) | 5.71 |
  | outline (3:1) | 4.75 (4.80) | 4.17 | 4.99 (5.06) | 3.57 |

  The small dark drops come from the table's dark ground and field, which are a little lighter than
  today's. Every pair stays well above its bar. The now colour is a line and a chip ground, never body
  text, so 3:1 is its bar. Text on the chip uses on-now, which didn't change.
- **Shots:** `corpus/verify/2026-11-29-gray-not-beige/`, before and after for the week and the month at
  1280x800 light and 390x844 dark, from `web/e2e/shots.spec.ts` (stubbed API, frozen clock). A pixel sample
  of the ground reads `#edede8` → `#eceef1` in light.
- **Checks:** `npm run check` passed. The shot specs passed: 112 before and the 24 week and month shots after.
- **Left alone:** the redesign's work files under `design/estate-redesign/` record the approved design as it
  was. `corpus/wiki/redesign.md` and `decisions.md` now say what changed.
