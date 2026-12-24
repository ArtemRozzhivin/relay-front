# Relay dashboard

The web dashboard for **Relay**, a background-job API. The API is a separate repository, [`relay-api`](https://github.com/ArtemRozzhivin/relay-api), checked out next to this one at `../relay-api`; this repo only calls it.

In the dashboard a seller uploads a product catalog as CSV, watches the import, AI and thumbnail jobs run live, browses the products they produced, retries what failed, and makes API keys for their own scripts.

**Start at [`docs/relay/README.md`](docs/relay/README.md)**: what Relay is, how to run both apps, and the rules every request to the API follows.

## Run it beside the API

The dashboard has no mock backend: it needs the API and its worker running. First-time setup of the API (database, `.env`, S3) is in `../relay-api/README.md`.

1. **The API first**, in `../relay-api`, each long-running command in its own terminal:

   ```bash
   docker compose up -d        # Postgres and Redis
   npm run start:dev           # the API → http://localhost:3000 (reference at /docs)
   npm run start:worker:dev    # the worker; without it, jobs stay "Waiting"
   ```

2. **Then the dashboard**, here:

   ```bash
   npm install
   cp .env.example .env.local  # sets NEXT_PUBLIC_API_URL=http://localhost:3000
   npm run dev                 # http://localhost:3001
   ```

- **Port 3001.** The API holds 3000, so `dev`, `dev:https` and `start` all pass `-p 3001`, and `-H 127.0.0.1` so only this machine reaches them (`docs/SCRIPTS.md` → Development).
- **`.env.local`** must set `NEXT_PUBLIC_API_URL` to the API's absolute URL. `src/shared/config/env.ts` validates it when Next loads its config, so `npm run dev` and `npm run build` stop without it. It must be an origin, with no path, query or fragment (a trailing slash is fine), since socket.io would read a path as its namespace. A production build also stops on an `http://` URL unless its host is `localhost` or `127.0.0.1`. `NEXT_PUBLIC_` values are built into the bundle: set it before `npm run build`.
- **Test job types** (`NEXT_PUBLIC_TEST_JOB_TYPES`, off by default). `true` shows the Playground and offers Mock job and Charge in the Jobs and Failed jobs filters; it needs `TEST_JOB_TYPES=true` in `../relay-api/.env` too, or the API refuses those types. Turn it on for local runs and demos, never in production. Like `NEXT_PUBLIC_API_URL`, it is built into the bundle.
- **CORS.** The API must allow this origin: `CORS_ORIGINS=http://localhost:3001` in `../relay-api/.env`, then restart the API. Without it every request fails as a network error. CSV uploads also need the S3 bucket's CORS rule ([`docs/relay/README.md`](docs/relay/README.md#run-both-locally)).
- **Node 24**, the version the API and CI use: `.nvmrc` names it (`nvm use`), and `engines` in `package.json`.

## End-to-end tests

The journeys in `e2e/` (session, jobs, failed jobs, API keys, playground, overview, import, admin,
and axe on every page) drive real browsers against the **real** API: nothing answers for Relay.
Each test registers a fresh account through the API and signs it in on its own, so no two tests
share data or a session. Every test runs in Chromium, Firefox and WebKit; the accessibility audit
(`e2e/a11y.spec.ts`, WCAG 2.2 AA tags, light and dark theme, plus the finished pipeline page in the
import journey) runs in Chromium only. Why Playwright:
[ADR 0006](docs/adr/0006-playwright-for-e2e.md).

1. **The stack**, as in [Run it beside the API](#run-it-beside-the-api): Postgres and Redis, the
   API, the worker, and the dashboard with `NEXT_PUBLIC_TEST_JOB_TYPES=true` in `.env.local`.
   Restart `npm run dev` after changing a `NEXT_PUBLIC_` value: these are built into the code it
   serves. Playwright reuses a dashboard already listening on 3001; with none, it starts
   `npm run dev` itself.
2. **The API with `RATE_LIMITS=false`** in `../relay-api/.env`, then restart the API. The suite
   registers and signs in an account per test, and the API counts registrations (5 an hour),
   sign-ins (10 a minute) and refreshes (60 a minute) per address: every test comes from yours,
   and every sign-in from the Next server's. With the limits on, the run stops at the first `429`
   with a message saying so. Set the API's `TEST_JOB_TYPES` to `true` too: off, `POST /jobs`
   refuses the mock jobs and charges the journeys start. Keep the worker on `LLM_PROVIDER=fake`
   (the API's default): with `claude`, the import journey's AI enrichment calls the real model on
   your key.
3. **The browsers**, once per machine: `npx playwright install chromium firefox webkit`.
4. **Run:**

   ```bash
   npm run e2e                                  # every project, headless
   npx playwright test --project=chromium       # one browser
   npx playwright test e2e/jobs.spec.ts         # one spec
   E2E_RUN_IMPORT=1 npm run e2e                 # with the import journey
   npm run e2e:ui                               # Playwright's UI mode
   npm run e2e:report                           # open the last HTML report
   ```

Playwright reads `.env.local` (and the other `.env*` files) the way Next does, so the suite sets up
data through the API that `NEXT_PUBLIC_API_URL` names, and runs the Playground journeys and its
axe audit only when `NEXT_PUBLIC_TEST_JOB_TYPES` is `true`. Off, it skips the journeys and instead
audits `/playground` switched off (the not-found page, under one navigation). CI builds with the
flag on, so only a local run with it off covers that case. The optional switches go in
`.env.local` or the shell, which wins (`.env.example` lists them):

| Variable                                 | Default                 | What it does                                                                                                                                                                                                                                                                                                             |
| ---------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `E2E_BASE_URL`                           | `http://localhost:3001` | The dashboard. A server already listening there is reused; otherwise Playwright starts `npm run dev` (on 3001). With `CI` set it always starts its own: `npm run start`, which serves the last `npm run build`                                                                                                           |
| `E2E_WEBKIT_BASE_URL`                    | `E2E_BASE_URL`          | Another address for the WebKit project, where Playwright starts a dev server: WebKit drops a production build's `Secure` refresh cookie on `http://localhost`. CI sets `http://localhost:3002`; leave it unset locally, where the dashboard is a dev server already and a second `next dev` can't run in the same folder |
| `E2E_RUN_IMPORT`                         | off                     | `1` runs `e2e/import.spec.ts`: it uploads to the API's S3 bucket and spends upload slips                                                                                                                                                                                                                                 |
| `E2E_ALLOW_REMOTE_API`                   | off                     | `1` lets the suite run against an API that isn't on localhost; off, a remote `NEXT_PUBLIC_API_URL` stops the run before it registers accounts or starts jobs there                                                                                                                                                       |
| `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` | unset                   | An ADMIN account (promoted by SQL, `../relay-api/README.md`); without both, the admin part skips                                                                                                                                                                                                                         |

**Reading the result.** The terminal lists each test per project. A failed test keeps its trace and
screenshot under `test-results/`; `npm run e2e:report` opens the HTML report, where each test shows
them, and each axe test its violations as the `axe-violations` attachment.
`npx playwright show-trace <trace.zip>` opens a trace directly.

### In CI

`.github/workflows/e2e.yml` runs the whole suite, the import and admin journeys included, on every
pull request, every push to `main` and on demand:

1. It checks out relay-api at the commit `RELAY_API_REF` names (top of the workflow) beside this
   repository, and builds its Dockerfile's `runtime` and `migrate` targets, cached in GitHub's cache.
2. `e2e/stack/stack.sh up` starts `e2e/stack/compose.yml` on the host network: Postgres, Redis,
   [RustFS](https://github.com/rustfs/rustfs) as the S3 store (MinIO's images are gone), the bucket
   with CORS for the dashboard, the migrations, the API (`RATE_LIMITS=false`,
   `TEST_JOB_TYPES=true`) and the worker (`LLM_PROVIDER=fake`). `stack.sh admin` registers an
   account and promotes it to ADMIN by SQL.
3. It builds the dashboard and runs `npx playwright test` with `CI` set: two workers, one retry,
   Chromium and Firefox on the production build (`npm run start`, 3001), WebKit on a dev server
   (3002).

**Reading a failure.** The run's summary lists each failed test, with its file and line. The
`playwright-report` artifact holds the HTML report and `test-results/` (traces, screenshots); open
it with `npx playwright show-report <unzipped folder>/playwright-report`, or a trace with
`npx playwright show-trace`. When a step fails, the **Relay logs** step prints the API's, the
worker's and the setup steps' logs. A test that passes on its retry is marked flaky in the report.

The same stack boots on a Linux machine (or Docker Desktop with host networking turned on) with
`e2e/stack/stack.sh up` and `e2e/stack/stack.sh down`. To run it beside a dev stack that holds the
same ports, move them with the variables the header of `e2e/stack/stack.sh` lists; a moved API
also needs the dashboard's `NEXT_PUBLIC_API_URL` pointed at it, and the suite follows that value.
Postgres, Redis and the S3 store listen on `E2E_BIND_HOST` (127.0.0.1), but the API listens on every
interface (relay-api has no host setting) with the stack's public JWT secrets: don't run it on an
untrusted network. On Docker Desktop, if the stack doesn't answer from the Mac, set
`E2E_BIND_HOST=0.0.0.0`, on a trusted network only: Docker Desktop may forward those ports to your
network, and Redis has no password. On a Linux host keep the default.

## Stack

- **Next.js 16** (App Router, Turbopack) · **React 19** · **TypeScript** (strict)
- **Feature-Sliced Design** layering, enforced by **ESLint boundaries** + **Steiger** (the official FSD linter)
- **Redux Toolkit + RTK Query**: one shared `api` instance that entities extend; **socket.io-client** for live job updates
- **react-hook-form + zod** forms, **Tailwind v4** (CSS-first tokens) + **shadcn/Radix** UI kit in `src/shared/ui`, **Instrument Sans** and **Geist Mono** via `next/font` (the identity: [ADR 0009](docs/adr/0009-visual-identity.md))
- **Typed env** (`@t3-oss/env-nextjs`), **conventional commits** (commitlint), **Husky** hooks, **Vitest** + Testing Library + **MSW**, **Playwright** e2e (Chromium, Firefox, WebKit) with **axe**
- **Generators** (`npm run g`) for FSD slices, RTK Query endpoints, shared hooks, `@x` APIs and tests, with public-API barrels wired up

## Project structure

```
app/                      # Next.js App Router — thin routes that delegate to @/_pages/*
src/
  app/                    # FSD app layer: providers, store, styles
  _pages/                 # pages layer (named _pages to avoid Next's reserved src/pages)
  widgets/                # composite UI blocks
  features/               # user interactions
  entities/               # Relay's domain models
  shared/                 # ui · lib · api · config · types · assets
  __tests__/              # Vitest setup and test utilities
docs/                     # the Relay guide, requirements, plan, architecture, page docs, flow specs
plop/                     # generator templates for `npm run g`
scripts/                  # update-relay-openapi.mjs, behind `npm run contract:update`
e2e/                      # Playwright journeys against the real API; e2e/support holds fixtures and helpers, e2e/stack the CI stack
```

> **Why `_pages`?** Next.js reserves `src/pages` for its legacy Pages Router. FSD's official Next.js guide recommends the underscore prefix. Import via `@/_pages/<slice>`.

## FSD layers

| Layer      | May import from                     | Purpose                                     |
| ---------- | ----------------------------------- | ------------------------------------------- |
| `app`      | everything below                    | Providers, store, global styles             |
| `_pages`   | widgets, features, entities, shared | Route-level compositions                    |
| `widgets`  | features, entities, shared          | Large composite UI blocks                   |
| `features` | entities, shared                    | Reusable user interactions                  |
| `entities` | shared (+ other entities via `@x`)  | Business domain models                      |
| `shared`   | shared                              | Reusable infrastructure (no business logic) |

Segments inside a slice are `ui` / `api` / `model` / `lib` / `config`. See `docs/STRUCTURE.md` and `docs/PATTERNS.md`.

## Generators

```bash
npm run g                                  # interactive picker
npx plop endpoint <entity> <new-endpoint> query # or pass args to skip the prompts
```

| Generator                                              | What it does                                                                                 |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| `entity` / `feature` / `widget` / `page` / `shared-ui` | New slice with canonical segments and a public-API `index.ts`                                |
| `hook`                                                 | A shared client hook in `shared/lib/hooks`                                                   |
| `x`                                                    | An entity `@x` cross-import API                                                              |
| `endpoint`                                             | An RTK Query endpoint **and** its consumer hook in an entity                                 |
| `test`                                                 | A colocated test: a component under jsdom (`renderWithProviders`), or server code under node |

Generated slices pass the boundary linters out of the box. The full argument list for each generator is in `.claude/skills/fsd/SKILL.md`.

## Scripts

| Script                                  | What it does                                                          |
| --------------------------------------- | --------------------------------------------------------------------- |
| `npm run dev` / `build` / `start`       | Next.js dev / production build / serve (dev and serve on 3001)        |
| `npm run analyze`                       | Turbopack's bundle analyzer on 4000 (`-- --output` writes it to disk) |
| `npm run g`                             | Run a generator (plop)                                                |
| `npm run lint` / `lint:fix`             | ESLint (incl. FSD import boundaries)                                  |
| `npm run lint:fsd`                      | Steiger (FSD architecture linter)                                     |
| `npm run type-check`                    | `tsc --noEmit`                                                        |
| `npm run verify`                        | The gate: format check, lint, lint:fsd, type-check, test, build       |
| `npm run format` / `format:check`       | Prettier                                                              |
| `npm run test` / `test:watch`           | Vitest                                                                |
| `npm run contract:update`               | Refresh the OpenAPI snapshot the unit tests check MSW answers against |
| `npm run e2e` / `e2e:ui` / `e2e:report` | Playwright e2e against the running stack ([below](#end-to-end-tests)) |

Every script is explained in `docs/SCRIPTS.md`.

## Enforcement

- **ESLint `boundaries`** — downward-only imports + public-API-only entry points (covers every layer incl. `_pages`).
- **Steiger** — FSD-specific structural checks (`app`, `widgets`, `features`, `entities`, `shared`).
- **Husky** — pre-commit (lint-staged + type-check), commit-msg (commitlint, [Conventional Commits](https://www.conventionalcommits.org)), pre-push (`npm run verify`: format + lint + steiger + type-check + test + build).
- **CI** — `.github/workflows/ci.yml` runs `npm run verify` on Node 24, for every pull request and every push to `main`, and commitlint over each pull request's commits. `.github/workflows/e2e.yml` runs the e2e suite against a Relay stack it starts (End-to-end tests → In CI).
- **Editor** — in VS Code / Cursor, accept the recommended extensions (Prettier, ESLint, Tailwind CSS IntelliSense) for format-on-save; `.editorconfig` covers other editors.

## Deployment

The dashboard is live at **https://relay-front.vercel.app**, on Vercel ([ADR 0008](docs/adr/0008-host-on-vercel.md)). Vercel builds it from this repository: a push to `main` deploys to production, and every pull request gets a preview build.

- **Vercel's settings.** One environment variable, `NEXT_PUBLIC_API_URL=https://relay-jobs.duckdns.org`, for Production and Preview: the build stops without it, and since it is built into the bundle, changing it takes a redeploy. Leave `NEXT_PUBLIC_TEST_JOB_TYPES` unset. Function region: Frankfurt (`fra1`), where the API runs.
- **relay-api's server** (its `deploy/.env`, then restart the API): `CORS_ORIGINS=https://relay-front.vercel.app` and `BILLING_RETURN_URL=https://relay-front.vercel.app/settings/billing`. The prod S3 bucket's CORS rule must allow the same origin, or CSV uploads fail.
- **Previews** have their own addresses, which the API doesn't allow: they build and show the pages, but nothing loads from the API. Test on the production address.
- **Docker isn't used.** The `Dockerfile` and `docker-compose.yml` are left over from the template, and nothing here builds or tests them. The image installs with `npm ci` on Node 24 (pinned by digest) and runs as the `node` user; `.env*` stays out of it, so compose passes the `NEXT_PUBLIC_*` values from `.env` as build arguments, and publishes port 3001 on 127.0.0.1 only.

## Documentation

- `docs/relay/` — the Relay API this dashboard is built for: what it is, how to run both apps, the HTTP contract, the domain, session/realtime/upload wiring, and the screens to build. Start at `docs/relay/README.md`
- `docs/requirements.md` — every requirement, by ID
- `docs/IMPLEMENTATION_PLAN.md` — the build plan: milestones, tasks, PRs and the decisions behind them
- `docs/STRUCTURE.md` — FSD layers, segments, public API, `@x` cross-imports
- `docs/PATTERNS.md` — API / hooks / forms / types / mappers / routing / styling patterns
- `docs/SCRIPTS.md` — every npm script explained
- `docs/pages/` — one doc per page: purpose, user flows, fields, states & messages. Written for clients and QA, with a short section for developers getting up to speed
- `docs/specs/` — end-to-end specs for complex and sensitive flows (auth, payments, permissions, multi-step, irreversible actions)
- `docs/portfolio-numbers.md` — measured numbers for the portfolio case (tests, coverage, Lighthouse, bundle, history), each with the command it came from
- `docs/portfolio-proof/README.md` — the visual proof for the portfolio case: Lighthouse gauges, the CSV checks and the error messages as screenshots, each with its source and date

## AI tooling (`.claude/`)

The repo ships Claude Code configuration so the AI follows the same rules you do:

- **Agents** (`.claude/agents/`) — `test-writer` writes Vitest/RTL unit tests and Playwright e2e journeys.
- **Skills** (`.claude/skills/`) — `fsd` (this repo's layers/segments/generators + two-layer RTK Query pattern).
- **Commands** (`.claude/commands/`) — `/worktree-new` and `/worktree-remove` create/remove a git worktree as a sibling folder.
- **Settings** (`.claude/settings.json`) — shared permissions (Claude writes Markdown under `docs/` without asking, nothing else) plus a `PostToolUse` hook, `.claude/hooks/format-file.mjs`, that runs the project's Prettier with the root `.prettierrc` on every file Claude writes inside the project, without a shell, so formatting never blocks a commit. Per-developer overrides live in the gitignored `.claude/settings.local.json`.

`CLAUDE.md` at the repo root is the always-loaded rule summary: it points into `docs/` and the `fsd` skill, and has Claude keep `docs/pages` and `docs/specs` current as it changes code.

## License

[MIT](LICENSE)
