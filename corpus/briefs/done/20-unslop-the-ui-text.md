# Brief 20: Unslop Almanac's UI text

**Depends on:** brief 13 (the calendar feed line, already fixed there). Findings and reasons: [wiki/ai-tells.md](../../wiki/ai-tells.md); the todo is [todos/unslop-the-ui.md](../../todos/unslop-the-ui.md).

**Builder:** Sonnet. String swaps and the tests that pin them.

**Before you start:** run `brief-board guide` (the repo's `CLAUDE.md` says so).

## Context

The 2026-12-01 AI-tells pass left four open rows, all text. The manifest colours and the calendar feed line are already done. Premise re-checked 2026-12-11: every quoted string still stands, at shifted line numbers.

- `web/src/api.ts:97`: `You're signed out. Sign in to carry on.` The auth screens already say `Your session ended. Sign in again.` (`web/src/auth/messages.ts`).
- `web/src/calendars/CalendarRow.tsx:14` (`LAST_CALENDAR_REASON`) and `server/src/features/calendars/store.ts:96` say the same thing in two wordings.
- `web/src/calendar/CalendarArea.tsx:347` and `web/src/year/YearView.tsx:143`: the toast action `Retry`. Everywhere else the app says `Try again`.

## Decisions

All settled. None of them is open.

- **Owner, 2026-12-09:** "Go with recommended for all of them", relayed by the controller on 2026-12-11. The wiki page's proposal holds for every row.
- **The six owner calls** all recommend keeping today's text: the curly `’26` in the short week title, its unspaced dash, the feed switch's name, the quick-create dot, the code's load-failure wording and the server's validation messages. Nothing changes for them, so no look changes and no shots are needed.
- **No approved look moves.** None of the four rows is the estate redesign board's copy or a critique's ruling.
- **The words.**
  - Signed out: `Your session ended. Sign in again.`
  - Only calendar, one wording in the web and the server: `You can't delete your only calendar. Almanac needs at least one, so make another first.`
  - Retry actions: `Try again`.
- **Not touched.** `server/src/plugins/auth/guard.ts:8` (`Sign in to carry on.`) is not a row of the todo and the web replaces it with the signed-out message above. The `Retry` in `Toast.test.tsx` is a fixture label of the Toast component, not app copy.
- **Tests move with their strings.** `calendars.test.ts` and the server's `store.test.ts` assert the new sentence.

## Files you OWN

- `web/src/api.ts`, `web/src/calendars/CalendarRow.tsx`, `web/src/calendar/CalendarArea.tsx`, `web/src/year/YearView.tsx`, `server/src/features/calendars/store.ts`
- `web/src/calendars/calendars.test.ts`, `server/src/features/calendars/store.test.ts`
- `corpus/todos/unslop-the-ui.md`, `corpus/wiki/ai-tells.md`, `corpus/log.md`, this brief's outcome

## Steps

1. Swap the four strings. Run the tests of the changed files first on today's code with the new assertions (they must fail), then the swap.
2. Mark the todo promoted and the wiki page's rows done.

## Acceptance

- [ ] The four strings read as above; no `Retry` label and no old only-calendar wording remain in `web/src` or `server/src` (outside the Toast fixture).
- [ ] `npx vitest run` for the two changed test files passes.
- [ ] `npm run check` passes.

## Owner steps

`node cli.ts almanac all` from vps-deploy: the server file changes with the web files.

## Outcome (2026-12-11)

Built as specced, commit 558f5ca. The four strings now read as the Decisions say; the two assertions on the only-calendar sentence (web `calendars.test.ts`, server `store.test.ts`) failed on the old code first. The six owner calls all kept today's text, so no approved look changed and nothing is left for the owner. `npm run check` passed. Ready for deploy with `node cli.ts almanac all`.

No deviations. Noticed, not touched: `server/src/plugins/auth/guard.ts:8` still says `Sign in to carry on.`; the web replaces it with the signed-out message.
