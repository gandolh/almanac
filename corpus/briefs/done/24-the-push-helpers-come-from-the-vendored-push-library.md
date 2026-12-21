# Brief 24: The push helpers come from the vendored push library

**Depends on:** my-personal-skills task 74 (the `push` library, 1.0.0, in the `libraries` repository).

**Builder:** Sonnet: two vendored copies, two modules that re-export them, one function rewritten on them.

**Before you start:** run `brief-board guide`.

Filed 2026-12-18 by my-personal-skills' second look at shared code.

## Context

Almanac, Satchel and Orangery carry the same Web Push code. The `libraries` repository now holds it as one library,
`push` 1.0.0 (its README there is the contract):

- `push.js`, the browser bundle: `PushSupport`, `PushEnvironment`, `isIos`, `pushSupport`, `readEnvironment`,
  `base64UrlToBytes`, `sameKey`, `subscriptionBody`, `subscribeWith`, and `pushRegistration(scope, options?)`, which
  waits for the active worker of `scope` (and registers one first only when `options.registerUrl` is given).
- `push-server.js`, the server bundle: `webPushSender(vapid, { sendNotification, ttlSeconds, urgency })`, which
  calls `web-push`'s `sendNotification` with `{ vapidDetails, TTL, urgency, timeout }`; `deliverPush(send, target,
  payload)`, which never throws and resolves `{ kind: "sent" }`, `{ kind: "gone", statusCode }` (404 or 410) or
  `{ kind: "failed", statusCode, reason }`; `pushServiceOf(endpoint)`; `PUSH_TIMEOUT_MS` (10000); the types
  `PushTarget`, `SendPush` and `SendNotification`. The library imports nothing; the app passes `sendNotification` in.

Almanac's copies, as of 2026-12-18:

- `web/src/push/subscription.ts` (116 lines): the library's browser functions word for word; `pushRegistration()`
  takes no argument and uses `appBase()`; `workerUrl`, `openRequestPath` and `registerWorker` are Almanac's own.
- `server/src/features/push/sender.ts` (29 lines): `PUSH_TTL_SECONDS` (one hour), `PUSH_TIMEOUT_MS`, `PushTarget`,
  `SendPush`, and `webPushSender(vapid, sendNotification = webpush.sendNotification)` with urgency `high`.
- `server/src/features/push/service.ts`: `deliver` sends, forgets the device on 404 or 410, logs everything else, with
  its own `GONE`, `statusOf` and `pushServiceOf`.

## Decisions

All settled. None of them is open.

- **The copies:** `npm run vendor -- push almanac/web` and `npm run vendor -- push almanac/server`, run from the
  libraries checkout, write `web/vendor/push/` and `server/vendor/push/`. Never edit them; a newer version is vendored
  over them. The image already copies `server/vendor`.
- **`web/src/push/subscription.ts`** re-exports from `../../vendor/push/push.js` every name it exports today that the
  library holds, so `account/Notifications.tsx`, `main.tsx` and the tests keep their imports.
  `export function pushRegistration()` stays without arguments and returns the library's
  `pushRegistration(appBase())`, with no `registerUrl`: `registerWorker` registers the worker at start, as today.
  `WORKER_WAIT_MS` goes, since the library holds the wait; `workerUrl`, `openRequestPath` and `registerWorker` stay
  here unchanged.
- **`server/src/features/push/sender.ts`** keeps `PUSH_TTL_SECONDS = 60 * 60` and re-exports `PUSH_TIMEOUT_MS` and
  the types other files import from the library's `../../../vendor/push/push-server.js`. Its
  `webPushSender(vapid, sendNotification = webpush.sendNotification)` keeps that signature and returns the library's
  `webPushSender(vapid, { sendNotification, ttlSeconds: PUSH_TTL_SECONDS, urgency: "high" })`. The default is read
  from the app's own `web-push` import, so `routes.test.ts`'s `vi.mock("web-push")` still reaches it.
- **`deliver` in `service.ts`** calls `deliverPush` and acts on its outcome: `gone` forgets the device and logs
  `info` `{ userId, pushService, statusCode }` "push subscription expired; deleted"; `failed` logs `warn`
  `{ userId, pushService, statusCode, reason }` "push not delivered"; `sent` marks it delivered. The log keys and
  words are today's; `pushService` comes from the library's `pushServiceOf`. `GONE`, `statusOf` and the local
  `pushServiceOf` go.
- **The tests stay as they are and must pass without edits**: `web/src/push/subscription.test.ts`,
  `web/src/push/sw.test.ts`, `server/src/features/push/routes.test.ts` and `store.test.ts`. The library carries its
  own tests of the moved code.
- **Nothing else changes**: the API, the payloads, the worker, the Notifications card and its words. `web-push`
  stays in `server/package.json` at its pin. Knip stays clean: an export nothing imports goes rather than being
  re-exported.

## Files you OWN

- `web/vendor/push/` and `server/vendor/push/` (generated), `web/src/push/subscription.ts`,
  `server/src/features/push/sender.ts`, `server/src/features/push/service.ts`
- `corpus/wiki/notifications.md` (the lines that say where the push code lives), `corpus/wiki/status.md`,
  `corpus/log.md`

## Files you must NOT touch

- Every test file, `web/src/account/Notifications.tsx`, `web/src/push/push-api.ts`, `web/public/sw.js`,
  `shared/src/push.ts`, the push store and routes, the vendored copies, other repos.

## Steps

1. Vendor the library into both folders.
2. Rewrite the three modules as decided.
3. `npm run check`; then build the web client and the server (`npm run build`).

## Acceptance

- [ ] `npm run check` exits 0, with every push test above passing unchanged (`git diff --stat` lists no test file).
- [ ] `web/vendor/push/README.md` and `server/vendor/push/README.md` name `push 1.0.0`, the `libraries` repository
      and folder `packages/push/`.
- [ ] `grep -rn "GONE\|function statusOf\|function base64UrlToBytes" server/src/features/push web/src/push` finds
      nothing outside tests (`plugins/errors.ts` keeps its own `statusOf`).
- [ ] `npm run build` exits 0.
- [ ] `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts almanac all` from the vps-deploy checkout: the server image and the web client both change.

## Owner decisions

- Asked 2026-12-18 (owner): more of the estate's shared code as vendored libraries. The library and this switch are
  my-personal-skills task 74's calls; no user sees a change.

## Outcome (2026-12-20)

Built in ea2b89d. `push` 1.0.0 is vendored into `web/vendor/push/` and `server/vendor/push/`. Both READMEs name
`push 1.0.0`, the `libraries` repository and `packages/push/`. The copy was built from the libraries branch
`claude/serene-lamport-lltlpq`, which holds the library and is not yet merged there; vendor again from `main` once it
is, and expect no change. `web/src/push/subscription.ts` re-exports the library's browser functions and keeps
`workerUrl`, `openRequestPath` and `registerWorker`; `pushRegistration()` is the library's with `appBase()`.
`sender.ts` keeps `PUSH_TTL_SECONDS` and passes web-push's `sendNotification` to the library's `webPushSender` with
urgency `high`. `service.ts` lost `GONE`, `statusOf` and its `pushServiceOf`; `deliver` acts on `deliverPush`'s
outcome with the same log keys and words.

**Checks run:** the push tests, 4 files and 41 cases, pass with no test file changed; the brief's grep finds nothing;
`npm run check` exits 0 (1103 tests); `npm run build` exits 0; `bash corpus/lint.sh` is clean. **Checks skipped:**
`brief-board guide`: the command isn't installed in this container, so the board wasn't updated. No `.env` was needed.
No phone or browser showed a push. **Owner steps:** from the vps-deploy checkout, `node cli.ts almanac all`, once
for this brief and brief 25.
