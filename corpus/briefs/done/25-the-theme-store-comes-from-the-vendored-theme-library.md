# Brief 25: The theme store comes from the vendored theme library

**Depends on:** my-personal-skills task 75 (`theme` 1.1.0 in the `libraries` repository, with the
`colorSchemeMeta` option).

**Builder:** Sonnet: a vendored copy, a store module rewritten on it, one test retargeted.

**Before you start:** run `brief-board guide`.

Filed 2026-12-18 by my-personal-skills' second look at shared code.

## Context

The Light / Dark / System store and its boot script were copied into most of the estate's web apps from the base-ui
skill. The `libraries` repository holds them as one library, `theme` (its README there is the contract):
`createThemeStore(options)` with `getTheme`, `setTheme`, `subscribe`, `useTheme` and `useResolvedTheme`; `isTheme`;
the ES5 boot script `themeBootScript(options)`; and `themeBoot(options)`, a Vite plugin that puts that script in the
page's `<head>`. Six apps use 1.0.0. Version 1.1.0 adds `colorSchemeMeta: true`, which sets
`<meta name="color-scheme">` to `light dark` for System and to the choice otherwise: the one thing Almanac's store
does that 1.0.0 didn't.

Almanac's store today, `web/src/layout/theme.ts` (93 lines): the key `almanac.theme`, no bare-key carry-over,
`THEME_COLORS` `{ light: "#eceef1", dark: "#111316" }` on `<meta name="theme-color">`, the `color-scheme` meta
rewritten, and `useColorScheme()` for the theme in force. `web/index.html` carries the same logic as an inline
script. Outside the file and its test, only `calendar/CalendarArea.tsx` (`useColorScheme`) and
`account/ThemeChoice.tsx` with its test (`setTheme`, `useTheme`, `Theme`) import it.

## Decisions

All settled. None of them is open.

- **The copy:** `npm run vendor -- theme almanac/web`, run from the libraries checkout, writes `web/vendor/theme/`
  (version 1.1.0 or newer). Never edit it.
- **The options** live in a new `web/src/layout/theme-options.ts` with no imports, so the store and the Vite plugin
  share them without `vite.config.ts` loading React (Lantern's and Gazette's form):
  `export const THEME_COLORS = { light: "#eceef1", dark: "#111316" } as const;` and
  `export const THEME_OPTIONS = { app: "almanac", themeColor: THEME_COLORS, colorSchemeMeta: true };`. No carry-over:
  Almanac never read the bare `theme` key.
- **`web/src/layout/theme.ts`** becomes:
  `export const { getTheme, setTheme, useTheme, useResolvedTheme } = createThemeStore(THEME_OPTIONS)` from
  `../../vendor/theme/theme.js`, `export type { Theme }` from the same file, and `export { THEME_COLORS }` from
  `./theme-options`. `THEMES`, `THEME_KEY`, `isTheme`, `readTheme`, `resolveTheme`, `applyTheme` and
  `useColorScheme` go.
- **`calendar/CalendarArea.tsx`** imports `useResolvedTheme` in place of `useColorScheme`; the one call site changes
  name, nothing else.
- **`web/vite.config.ts`** adds `themeBoot(THEME_OPTIONS)` from `./vendor/theme/theme-vite.js` to its plugins, with
  `THEME_OPTIONS` from `./src/layout/theme-options.ts`. **`web/index.html`** loses its inline script; its
  `color-scheme` and `theme-color` metas stay as they are.
- **`web/src/layout/theme.test.ts`** keeps every case, with two changes. The first case asserts only `getTheme()`
  (`readTheme` is gone; a fresh store reads storage when it is made). "The colours" case reads `THEME_COLORS` from
  `./theme-options` and checks its two `dark ? ... : ...` and `getitem("almanac.theme")` strings in
  `themeBootScript(THEME_OPTIONS).toLowerCase()` rather than in `index.html`, and still checks that `index.html`
  carries `<meta name="theme-color" content="#eceef1"` (lowercased). Every other assertion stays as written,
  `color-scheme` ones included.
- **Nothing a user sees changes:** the same key, the same choice and labels, light on a first visit, the same metas.

## Files you OWN

- `web/vendor/theme/` (generated), `web/src/layout/theme.ts`, `web/src/layout/theme-options.ts` (new),
  `web/src/layout/theme.test.ts`, `web/src/calendar/CalendarArea.tsx` (the import and the call's name),
  `web/index.html`, `web/vite.config.ts`
- `corpus/wiki/status.md`, `corpus/log.md`, and a wiki line that says where the boot script lives, if one does

## Files you must NOT touch

- `web/src/account/ThemeChoice.tsx` and its test, `web/e2e/`, the other vendored copies, other repos.

## Steps

1. Vendor the library; write `theme-options.ts`, `theme.ts`, `vite.config.ts`, `index.html` and the
   `CalendarArea.tsx` rename as decided.
2. Retarget the two test cases as decided.
3. `npm run check`; build the web client and check that `web/dist/index.html` carries the boot script inside
   `<head>`, with the `color-scheme` line in it.
4. Run `web/e2e/theme.spec.ts` the way the repo runs its e2e specs (`npm run e2e -w @almanac/web -- theme.spec.ts`).

## Acceptance

- [ ] `npm run check` exits 0, `theme.test.ts` and `ThemeChoice.test.tsx` included.
- [ ] `web/e2e/theme.spec.ts` passes unchanged.
- [ ] `web/index.html` has no inline script; the built page has the boot script in `<head>`.
- [ ] `web/vendor/theme/README.md` names `theme` 1.1.0 or newer.
- [ ] `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts almanac deploy` from the vps-deploy checkout (the web client only).

## Owner decisions

- Asked 2026-12-18 (owner): more of the estate's shared code as vendored libraries. The option and this switch are
  my-personal-skills task 75's calls; no user sees a change.

## Outcome (2026-12-20)

Built in 22cd303. `theme` 1.1.0 is vendored into `web/vendor/theme/`, built from the libraries branch
`claude/serene-lamport-lltlpq` (not yet merged there, as with brief 24). `theme-options.ts`, `theme.ts`, the
`CalendarArea.tsx` rename, `index.html` without its inline script and the two retargeted test cases are as decided.

**One deviation.** `vite.config.ts` imports `./src/layout/theme-options` without the `.ts` the brief wrote: with the
extension the web typecheck fails with TS5097, since `allowImportingTsExtensions` is off and `web/tsconfig.json` was
not this brief's file. Vite's build and dev server load the extensionless import, but Vite warns that its future
`configLoader: 'native'` default wants an extension. To follow the brief's form, set
`"allowImportingTsExtensions": true` in `web/tsconfig.json` and add the `.ts`.

**Checks run:** `theme.test.ts` and `ThemeChoice.test.tsx` pass (15); `npm run build` puts the boot
script in the built `<head>`, with the `color-scheme` line in it; `npm run e2e -w @almanac/web -- theme.spec.ts`
passes unchanged (12); `npm run check` exits 0 (1103 tests); `bash corpus/lint.sh` is clean. **Checks skipped:**
`brief-board guide` (not installed here). **Owner steps:** `node cli.ts almanac all` covers this with brief 24;
alone, this brief needs only `node cli.ts almanac deploy`.
