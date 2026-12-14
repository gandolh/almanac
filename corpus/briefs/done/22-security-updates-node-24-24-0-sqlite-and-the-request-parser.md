# Brief 22: Security updates: Node 24.24.0, SQLite and the request parser

**Depends on:** Step 1 waits for my-personal-skills 70 (house-style 1.9.0); the other steps don't.

**Builder:** Sonnet: pinned versions and the checks that prove them.

**Before you start:** run `brief-board guide`.

## Context

Almanac's image runs a Node two security releases old, and `npm audit` reports 11 findings. This brief moves both, so the API runs on a Node with every fix released up to today.

It comes from an audit of every dependency in the estate on 2026-12-12. A package moves for one of three reasons: a known fault, the end of its support, or a fix this repo needs. A newer version alone is not a reason.

## What reaches the running app

In the running API: `fast-uri`, which Fastify uses to check addresses in its schemas. The rest is in the lint tools.

## What changes

| Folder | `npm audit` today | After |
|---|---|---|
| root | 11 (1 critical, 10 moderate) | 0 |

The After column was tested on a copy of each lockfile. On 2026-12-12 that lockfile also went through an install, the typecheck, the tests and a build in a container on Node 26.15.0; Brief 23 has the result. No lint, no image build and no run on Node 24 yet; that is this brief's job.

| Package | Now | To | Where | Why |
|---|---|---|---|---|
| `better-sqlite3` | 13.0.3 | 13.2.0 | `server/package.json` | SQLite 3.54.1, prebuilt bindings (no install script needed), a fix for a start that can hang on a DNS lookup |

These follow inside the ranges the lockfile already allows: `cross-spawn` 7.1.2, `fast-uri` 3.1.9 and 4.2.4, `minimatch` 11.0.12.

| Image | Now | To | Why |
|---|---|---|---|
| Node, in `infrastructure/Dockerfile` | 24.22.1 | 24.24.0 | two security releases (2026-11-10 and 2026-12-07): faults in the HTTP parser, HTTP/2 and TLS that a request can reach |

## Decisions

All settled. None is open.

- **Node 26 comes next, in Brief 23.** 24.24.0 is the safe stop on the way, and the fallback. Built in one run, the two need one image build, after Brief 23.
- **If one new version breaks something a small change can't fix, leave that one at its old version**, finish the rest, and say so in the outcome and in a todo. Nothing here is worth a rewrite.
- **Never `npm audit fix --force`.** What it offers here are downgrades.

## What to do

1. House-style first, as its own commit: `npm run house-style:sync -- house-style-v1.9.0`, then `eslint` 10.17.0 and `typescript-eslint` 8.75.0 in the `package.json` beside it. Fix what the newer lint finds without lowering a rule.
2. Set the versions above. Then `npm install --ignore-scripts`, and `npm update --ignore-scripts minimatch`, because a plain install keeps the old copies the lockfile already holds. Then `npm audit fix --ignore-scripts`.
3. Install scripts: `npm install-scripts ls`, then `npm install-scripts deny better-sqlite3`. Version 13 ships its binding, so it needs no approval; delete an old `better-sqlite3@...: true` line from `allowScripts`. Then `npm ci`, which has to pass with `strict-allow-scripts=true`.
4. The image, as its own commit: the new Node in the files named above. Then `grep -rn '24\.22\.1\|bookworm' --include='*.md' docs corpus/wiki README.md`: change the lines that say what runs today, and leave the dated ones.
5. Run `npm run check` at the root.
6. Don't build the image: the controller does that after the hand-back.

## Files you OWN

- Every `package.json` named above, and `package-lock.json`
- `vendor/house-style/`, through the sync only
- `infrastructure/Dockerfile`
- `corpus/wiki/status.md`, the pages that name a version, `corpus/log.md`

## Files you must NOT touch

- The app's source, except where a new version's types or lint force a change. Name each one in the outcome.
- The lint rules and the compiler's flags, and any `.env`

## Acceptance

- `npm audit` reports 0, and `npm ci` passes with install scripts still blocked.
- The checks of the last step all exit 0.
- The controller's image build passes, its container answers its health check, and `node --version` in it says v24.24.0.
- The outcome names the owner step: deploy `almanac`.
- `bash corpus/lint.sh` is clean.

## Outcome (2026-12-14)

Built in c77bc8a, e4ef68c and ab5e0d0. `vendor/house-style/` is at 1.9.0; `eslint` 10.17.0 and `typescript-eslint` 8.75.0 lint the repo with no new finding and no rule changed. `better-sqlite3` is 13.2.0 (SQLite 3.54.1, loads without an install script); the lockfile moved `minimatch`, `fast-uri` and `cross-spawn` inside their ranges. `npm audit` reports 0 in the root folder (was 11). `npm ci` passes with `strict-allow-scripts=true`; `allowScripts` already denied `better-sqlite3` and `esbuild`, so `npm install-scripts deny` changed nothing. The image's three stages are on `node:24.24.0-alpine`; `corpus/wiki/status.md` names it. No app source changed.

**Tests the full check ran:** 1103 in 89 files: shared 75 in 5, server 525 in 38, web 503 in 46.

**Checks run:** `npm ci`, `npm audit`, `npm run check` (exit 0). **Checks skipped:** image build, health check and `node --version` in the image: the controller's step. **Owner steps:** from the vps-deploy checkout, once for Brief 22 and 23 together: `node cli.ts almanac server`.
