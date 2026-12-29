# Almanac

A personal calendar with day, week, month and year views: React on FullCalendar,
Fastify and SQLite. Read [corpus/index.md](corpus/index.md) first.

## Commands

- `npm run dev`: the API on 8809 and the web app on 5177.
- `npm run check`: typecheck, lint, format check, conventions, tests. Run it
  before every hand-back.
- `npm run check` keeps going after a failing step and prints one line per step,
  then the end of each failure. The whole output stays in
  `node_modules/.cache/check/last.log`, so read that log rather than running the
  gate again. While you work, `npm run check:fast` and any test file you touched
  are enough; run the full gate once, after your last change.
- `npm run check:fast`: the typecheck, then ESLint on the changed files. The
  Stop hook runs it.
- `npx vitest run <file>`: one test file.
- `npm run format`: Prettier writes every file it covers (Markdown stays out).
- `npm run seed -w @almanac/server`: a local account.
- `npm run vapid-keys -w @almanac/server`: new Web Push keys.

## Places that mislead

- `pretest` builds `shared`, so a changed schema there needs it.
- The typecheck is two runs: `tsc -b` (shared, server), then
  `tsc -p web --noEmit`.
- `.env` sits at the repo root, not in `server/`.
- Two dev ports: 8809 is the API, 5177 the web app. Vite forwards `/api`.
- `npm run dev` stopping with `ENOSPC` is the file-watcher limit; the fix is in
  [docs/getting-started.md](docs/getting-started.md).
- A browser has one push subscription for Almanac: undoing one turning on of
  the reminders undoes every other one in that browser.
- Reminders are turned on only through `turnPushOn()` in
  `web/src/account/actions.ts`, which holds the lock a sign-out waits for.
- `actions.ts` keeps state between tests: one hanging sign-out makes the later
  tests of the file hang too, so read the first failure only. Node's Web Locks
  belong to the whole process: each test takes a lock name of its own.
- `corpus/wiki/notifications.md` and `corpus/wiki/decisions.md` are at the
  corpus lint's 200 lines: rewrite a paragraph in place, or split first.
- `vendor/house-style/`, `server/vendor/` and `web/vendor/` are generated
  copies. Never edit them; `npm run house-style:sync` refreshes the first.

## Hard rules

- **No secrets.** Never write a password, API key or token into the corpus or
  the repo. The seed values and the `WARD_OIDC_*` values live in `.env`
  (gitignored); name a secret by its file and key, never by its value.
- **Placeholder contact.** Where an address is needed, use
  `johndoe@example.com`.
- **No CI.** Don't add GitHub Actions, runners or other GitHub-specific
  automation.
- **Builders commit locally on `main`.** Pushing is the controller's job, after a secret scan.
- **Deploys, git hooks and `npm link` are owner steps.** Write the exact
  commands down and hand them over.
- Never write the production domain in the corpus or the docs.

## brief-board

Brief progress goes on brief-board. Run `brief-board guide` before you
start or resume a brief, and follow it.
