# Getting started

Run Almanac on your own machine: the API and the web app. Deploying is a
separate, hand-run step in [owner-setup.md](owner-setup.md).

## Prerequisites

- Node 24 or later and npm. `engines` in `package.json` sets the Node floor.
- Optional, for "Sign in with Ward": the local Ward container from the sibling
  `wzd_auth` repo, started and seeded as its
  `infrastructure/local/README.md` describes. Without it Almanac runs with
  local accounts only.

## Install

```bash
npm ci
```

This installs the exact versions in `package-lock.json`.

## Configure

Copy `.env.example` to `.env`, which git ignores. The server reads it at
start-up, and the Vite dev server reads it for the API port. A variable
already set in the environment wins over the file. Every key is optional; an
empty value counts as not set.

| Variable | Purpose | Default or source |
|---|---|---|
| `HOST` | Address the API binds to | `127.0.0.1` |
| `PORT` | API port; the dev proxy follows it | `8809` |
| `DATA_DIR` | Folder for `almanac.db`. A relative path is taken from the repo root | `./data` |
| `PUBLIC_ORIGIN` | The app's own origin as the browser sees it, with no path | `http://localhost:5177` |
| `ALMANAC_API_PREFIX`, `ALMANAC_BASE` | The API prefix and the web base path as the browser sees them | `/almanac-api`, `/almanac/` |
| `SEED_USERNAME`, `SEED_PASSWORD` | The account the seed creates; it asks for whichever is empty | you choose |
| `AUTH_TRUSTED_PROXIES` | Peers besides loopback whose `X-Forwarded-For` the login lockout believes. Empty is right locally | empty |
| `WARD_OIDC_ISSUER`, `WARD_OIDC_CLIENT_ID`, `WARD_OIDC_CLIENT_KEY`, `WARD_OIDC_REDIRECT_URI`, `WARD_OIDC_POST_LOGOUT_REDIRECT_URI` | Optional. "Sign in with Ward". The key is a secret | Ward's local seed writes all five |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Optional. Push notifications: all three or none. The private key is a secret | `npm run vapid-keys -w @almanac/server` writes all three |
| `REMINDER_TIMER` | `off` stops this process sending due reminders, for a second process on the same database | `on` |

## Create an account

Almanac has no sign-up page. Make the first account with the seed:

```bash
npm run seed -w @almanac/server
```

It asks on the terminal for a username and password, or reads
`SEED_USERNAME` and `SEED_PASSWORD` from `.env` or the environment. The seed
saves the password in the database and nowhere else. It leaves an existing
account as it is, password included, so run it again with another name to add
another account. Each account starts with one calendar, Personal.

## Run

```bash
npm run dev
```

This builds `shared`, then runs the API under `tsx watch` and the Vite dev
server side by side. Open <http://localhost:5177/almanac/> and sign in.

- Vite serves the app under `/almanac/` on port 5177 and stops if that port
  is taken.
- The API listens on port 8809. Vite proxies `/almanac-api` to it with the
  prefix stripped, the way Caddy does in production, so the paths match.
- The database is `data/almanac.db`.

## Try "Sign in with Ward"

Start Ward locally and run its seed, as `wzd_auth/infrastructure/local/README.md`
describes. The seed registers Almanac and writes the five `WARD_OIDC_*` values
into this repo's `.env`. Restart `npm run dev` afterwards. The login page then
shows the Ward button. Your Ward account needs a grant on the `almanac` app in
the local Ward console, or Ward refuses the sign-in.

## Try notifications

Settings, Phone notifications (the account menu, then Settings) turns push
notifications on in a browser. The server needs a VAPID key pair for that.
Without one it starts as usual and the card says notifications aren't set up on this server. Make a pair once:

```bash
npm run vapid-keys -w @almanac/server
```

It writes `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` into
`.env` and never prints the private key. It leaves a `.env` that already has a
pair alone, because a new pair turns notifications off in every browser that
had them on. Restart `npm run dev`, open Notifications, turn it on and press
"Send a test".

The service worker is `web/public/sw.js`. It handles pushes only and caches
nothing. `npm run dev` serves it, so push works on `localhost` in a desktop
browser. A phone needs the deployed app over HTTPS, and an iPhone needs it
added to the Home Screen first.

## Test, typecheck, lint, build

```bash
npm run check       # the whole gate: typecheck, lint, format check, conventions, tests
npm test            # vitest, every workspace
npm run typecheck
npm run lint
npm run build       # tsc for shared and server, then the web app
```

`npm run check` also runs knip, dependency-cruiser, the house style's two
convention checkers and `npm run contrast`, which measures every text and icon
colour pair of both themes. `npm run format` rewrites every file Prettier
covers; Markdown stays out of it.

The browser tests run headless Chromium against the Vite dev server with the
API stubbed from a fixed week, so they need no server, database or account:

```bash
npm run test:e2e    # Playwright, in light, dark and system
```

It starts Vite on port 5177 unless one is already running there; set
`E2E_PORT=<port>` to use another. Playwright needs its Chromium build
installed.

## Common problems

- **`npm run dev` stops with `ENOSPC`.** The system ran out of file watchers,
  which happens when VS Code holds most of them. Run it with polling instead:
  `CHOKIDAR_USEPOLLING=1 CHOKIDAR_INTERVAL=300 npm run dev`.
- **The server prints `Almanac cannot start:` and names a key.** A value in
  `.env` is malformed, such as a `PUBLIC_ORIGIN` with a path, or a
  `WARD_OIDC_*` value is missing while `WARD_OIDC_ISSUER` is set. The message
  says which.
- **The server names a `VAPID_*` key.** Only some of the three are set, or the
  two keys aren't one pair. Set all three from one `npm run vapid-keys` run,
  or empty all three to run without notifications.
- **Port 5177 or 8809 is in use.** Neither half moves to a free port by
  itself. Stop whatever holds it, or run the two halves on ports you choose.
  Export the same values in both terminals, so the dev proxy and the server
  agree:

  ```bash
  export PORT=6101 PUBLIC_ORIGIN=http://localhost:6100
  npx tsc -b shared
  npm run dev -w @almanac/server                             # terminal 1, the API
  npm run dev -w @almanac/web -- --port 6100 --strictPort    # terminal 2, the app
  ```

  Then open <http://localhost:6100/almanac/>.
- **The login page has no Ward button.** `WARD_OIDC_ISSUER` is not set in
  `.env`. Local accounts still work.
