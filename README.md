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

- **Port 3001.** The API holds 3000, so `dev`, `dev:https` and `start` all pass `-p 3001`.
- **`.env.local`** must set `NEXT_PUBLIC_API_URL` to the API's absolute URL. `src/shared/config/env.ts` validates it when Next loads its config, so `npm run dev` and `npm run build` stop without it. `NEXT_PUBLIC_` values are built into the bundle: set it before `npm run build`.
- **Test job types** (`NEXT_PUBLIC_TEST_JOB_TYPES`, off by default). `true` shows the Playground and offers Mock job and Charge in the Jobs and Failed jobs filters; it needs `TEST_JOB_TYPES=true` in `../relay-api/.env` too, or the API refuses those types. Turn it on for local runs and demos, never in production. Like `NEXT_PUBLIC_API_URL`, it is built into the bundle.
- **CORS.** The API must allow this origin: `CORS_ORIGINS=http://localhost:3001` in `../relay-api/.env`, then restart the API. Without it every request fails as a network error. CSV uploads also need the S3 bucket's CORS rule ([`docs/relay/README.md`](docs/relay/README.md#run-both-locally)).
- **Node 24**, the version the API and CI use.

## Stack

- **Next.js 16** (App Router, Turbopack) · **React 19** · **TypeScript** (strict)
- **Feature-Sliced Design** layering, enforced by **ESLint boundaries** + **Steiger** (the official FSD linter)
- **Redux Toolkit + RTK Query**: one shared `api` instance that entities extend; **socket.io-client** for live job updates
- **react-hook-form + zod** forms, **Tailwind v4** (CSS-first tokens) + **shadcn/Radix** UI kit in `src/shared/ui`, **Geist** font via `next/font`
- **Typed env** (`@t3-oss/env-nextjs`), **conventional commits** (commitlint), **Husky** hooks, **Vitest** + Testing Library + **MSW**, **Cypress** (no e2e specs yet)
- **Generators** (`npm run g`) for FSD slices, RTK Query endpoints, Redux slices, hooks and tests, with public-API barrels wired up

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
cypress/                  # e2e support files (no specs yet)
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
npx plop endpoint user get-users query      # or pass args to skip the prompts
```

| Generator                                              | What it does                                                          |
| ------------------------------------------------------ | --------------------------------------------------------------------- |
| `entity` / `feature` / `widget` / `page` / `shared-ui` | New slice with canonical segments and a public-API `index.ts`         |
| `hook`                                                 | A shared client hook in `shared/lib/hooks`                            |
| `x`                                                    | An entity `@x` cross-import API                                       |
| `endpoint`                                             | An RTK Query endpoint **and** its consumer hook in an entity          |
| `redux-slice`                                          | A Redux slice in a feature **and** registers its reducer in the store |
| `test`                                                 | A colocated component test using `renderWithProviders`                |

Generated slices pass the boundary linters out of the box. The full argument list for each generator is in `.claude/skills/fsd/SKILL.md`.

## Scripts

| Script                                 | What it does                                                    |
| -------------------------------------- | --------------------------------------------------------------- |
| `npm run dev` / `build` / `start`      | Next.js dev / production build / serve (dev and serve on 3001)  |
| `npm run analyze`                      | Production build + bundle analyzer                              |
| `npm run g`                            | Run a generator (plop)                                          |
| `npm run lint` / `lint:fix`            | ESLint (incl. FSD import boundaries)                            |
| `npm run lint:fsd`                     | Steiger (FSD architecture linter)                               |
| `npm run type-check`                   | `tsc --noEmit`                                                  |
| `npm run format` / `format:check`      | Prettier                                                        |
| `npm run test` / `test:watch`          | Vitest                                                          |
| `npm run cypress:open` / `cypress:run` | Cypress e2e (no specs yet, so `cypress:run` has nothing to run) |

Every script is explained in `docs/SCRIPTS.md`.

## Enforcement

- **ESLint `boundaries`** — downward-only imports + public-API-only entry points (covers every layer incl. `_pages`).
- **Steiger** — FSD-specific structural checks (`app`, `widgets`, `features`, `entities`, `shared`).
- **Husky** — pre-commit (lint-staged + type-check), commit-msg (commitlint, [Conventional Commits](https://www.conventionalcommits.org)), pre-push (format + lint + steiger + type-check + test + build).
- **CI** — `.github/workflows/ci.yml` runs type-check, lint, lint:fsd, test, format:check and build on Node 24, for every pull request and every push to `main`. No e2e.
- **Editor** — in VS Code / Cursor, accept the recommended extensions (Prettier, ESLint, Tailwind CSS IntelliSense) for format-on-save; `.editorconfig` covers other editors.

## Docker: don't rely on it yet

Where the dashboard will be hosted is undecided ([`docs/relay/integration.md` §5](docs/relay/integration.md#5-deployment)). The `Dockerfile` and `docker-compose.yml` are left over from the template: the image copies `.env` into itself, and nothing here is tested against them. Run the dashboard with `npm run dev` as above until hosting is decided.

## Documentation

- `docs/relay/` — the Relay API this dashboard is built for: what it is, how to run both apps, the HTTP contract, the domain, session/realtime/upload wiring, and the screens to build. Start at `docs/relay/README.md`
- `docs/requirements.md` — every requirement, by ID
- `docs/IMPLEMENTATION_PLAN.md` — the build plan: milestones, tasks, PRs and the decisions behind them
- `docs/STRUCTURE.md` — FSD layers, segments, public API, `@x` cross-imports
- `docs/PATTERNS.md` — API / hooks / forms / types / mappers / routing / styling patterns
- `docs/SCRIPTS.md` — every npm script explained
- `docs/pages/` — one doc per page: purpose, user flows, fields, states & messages. Written for clients and QA, with a short section for developers getting up to speed
- `docs/specs/` — end-to-end specs for complex and sensitive flows (auth, payments, permissions, multi-step, irreversible actions)

## AI tooling (`.claude/`)

The repo ships Claude Code configuration so the AI follows the same rules you do:

- **Agents** (`.claude/agents/`) — `test-writer` writes Vitest/RTL/Cypress tests.
- **Skills** (`.claude/skills/`) — `fsd` (this repo's layers/segments/generators + two-layer RTK Query pattern).
- **Commands** (`.claude/commands/`) — `/worktree-new` and `/worktree-remove` create/remove a git worktree as a sibling folder.
- **Settings** (`.claude/settings.json`) — shared permissions plus a `PostToolUse` hook that runs Prettier on every file Claude writes, so formatting never blocks a commit. Per-developer overrides live in the gitignored `.claude/settings.local.json`.

`CLAUDE.md` at the repo root is the always-loaded rule summary: it points into `docs/` and the `fsd` skill, and has Claude keep `docs/pages` and `docs/specs` current as it changes code.
