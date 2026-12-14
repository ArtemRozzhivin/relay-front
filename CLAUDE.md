# Claude Development Rules

## Project: the Relay dashboard

This app is the dashboard for **Relay**, a background-job API in a separate repository (`../relay-api`, which you don't change). Almost every task talks to that API, so **read [`docs/relay/README.md`](docs/relay/README.md) before your first task**: what Relay is, how to run both apps, and the rules every request follows.

- The API answers `{ success, data, requestId }` or `{ success: false, error: { code, message, details? }, requestId }`; ids are UUID strings; paths have no `/api` prefix. The code, the fsd skill and the generators follow this contract (Task 0 wired the template to Relay); if one of them disagrees with `docs/relay/`, the guide is right and that's a bug.
- Never invent an endpoint or fake data: if the API lacks something, use the workaround in `docs/relay/screens.md` or tell the user.
- Data is fetched in the browser with RTK Query. The only server code that calls the API is `src/features/session-server` (the session route handlers); Server Components, route files and `proxy.ts` never do, and nothing rewrites or proxies requests to the API (`docs/STRUCTURE.md` → Next.js integration).

## Architecture: Feature-Sliced Design (FSD)

Layers, top → bottom — **import only downward**:

`app` → `_pages` → `widgets` → `features` → `entities` → `shared`

Alias: `@/*` → `src/*` (`@/app`, `@/_pages`, `@/widgets`, `@/features`, `@/entities`, `@/shared`).

- The pages layer is `_pages` (underscore-prefixed) — Next.js reserves `src/pages` for its legacy Pages Router. Next's App Router lives at the repo-root `/app` and delegates to `@/_pages/<slice>`. The FSD `app` layer is `src/app` (providers/store/styles).
- **Slices** are business-domain folders with flat names (`entities/job`, `features/cancel-job`, never `features/jobs/cancel`). No cross-imports between slices on the same layer — except entities via the `@x` public API.
- **Segments** (folders inside a slice) are **exactly** `ui` / `api` / `model` / `lib` / `config` — grouped by _purpose_. Any other segment folder (`components/`, `hooks/`, `utils/`, `types/`, …) is the "desegmentation" anti-pattern: hooks → `model` (or `shared/lib/hooks`), helpers → `lib`, constants → `config`.
- **Public API:** every slice has an `index.ts` barrel; import slices only via it. Shared exposes per-segment APIs: `@/shared/ui`, `@/shared/lib`, `@/shared/lib/hooks`, `@/shared/config`, `@/shared/api`, `@/shared/types`.
- **Scaffold new slices with** `npm run g` (plop) — it emits canonical segments + barrels that pass the linters. Don't hand-create slice folders. Run it **headlessly** by passing args (the interactive prompts hang a non-interactive shell): e.g. `npx plop feature <name> false`, `npx plop endpoint <entity> <name> query`, with a name that doesn't exist yet (the generators refuse to overwrite). Full arg list in `.claude/skills/fsd/SKILL.md`.

Boundaries are **enforced**, not just documented: `npm run lint` (ESLint `boundaries`, plus an import guard on `features/session-server`) + `npm run lint:fsd` (Steiger).

### Where to find the full rules

Open these only when your task touches them:

| When you're…                                                                                           | Read                                                      |
| ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| calling the Relay API — envelope, errors, auth header, pagination, Idempotency-Key, every route        | `docs/relay/api.md`                                       |
| writing UI for Relay's data — statuses, job types, pipelines, products, limits, error copy             | `docs/relay/domain.md`                                    |
| building sign-in/session, live updates (socket), the CSV upload, downloads or images                   | `docs/relay/integration.md`                               |
| choosing or building a screen — build order, routes per screen, API gaps and workarounds               | `docs/relay/screens.md`                                   |
| building or changing a complex or sensitive flow — session, realtime, job actions, CSV import, keys    | `docs/specs/<flow>.md` (template: `docs/specs/README.md`) |
| asking why an architectural choice was made, or making one with real trade-offs                        | `docs/adr/`                                               |
| placing code — layers, segments, imports, Next 16 routes and server code, public API, `@x`, RSC        | `docs/STRUCTURE.md`                                       |
| writing a pattern — RTK Query api/model, errors, cursor lists, socket reactions, forms; styling; tests | `docs/PATTERNS.md`                                        |
| scaffolding a slice or need the FSD cheat-sheet + generator args                                       | `.claude/skills/fsd`                                      |
| looking up an npm script                                                                               | `docs/SCRIPTS.md`                                         |
| tracing how the dashboard was built, or a decision (AD, DC, U, L), API gap (M1–M11) or risk it records | `docs/IMPLEMENTATION_PLAN.md` (the historical build plan) |
| checking what a requirement ID (`JOBS-03`, `X-IDEM-01`, …) asks for                                    | `docs/requirements.md`                                    |

## Before Writing Any Code

1. **Check** `src/shared/ui` for an existing component — import from `@/shared/ui`.
2. **Check** `src/widgets` for composites (empty in the fresh template — add your own).
3. **Read** `src/app/styles/globals.css` for design tokens before using any color/spacing/radius.

## Styling, Typography & Components

Summary — full rules in `docs/PATTERNS.md` (Styling & Typography):

- **Tokens only** — Tailwind v4 token classes; no raw hex/arbitrary values, no inline `style=` unless no token or utility exists (e.g. a runtime percentage, as in `Progress`). Tokens live in `src/app/styles/globals.css` (`@theme`; no `tailwind.config.js`).
- **Typography** — use `Text` / `H1`–`H6` from `@/shared/ui`, not raw `<p>` / `<h1>`.
- **Variants** — compose with `cn()` + `cva()` (`cn` from `@/shared/lib`, the only class-merging helper). New primitives → `npm run g` → `shared-ui`, then `npx shadcn add` with its `cn` import pointed at `@/shared/lib` (`docs/PATTERNS.md` → Adding a shadcn primitive); composites → `widget`.
- **RSC** — files using React hooks need `'use client'`; client hooks stay in `@/shared/lib/hooks`, out of the server-imported top-level `@/shared/lib` barrel.

## Comments

The code is the source of truth, not its comments. This section overrides the global documentation rules.

- **Write a comment only where the code can't be understood without it:** a workaround, an ordering or race constraint, a value whose reason the code can't show. One short line, saying why.
- **No TSDoc by default.** Add it only to an export whose behaviour is complex and that its name, types and tests can't carry.
- **Never comments that:** restate the code; describe a file, a parameter or a return value; cite docs, specs, requirement IDs or line numbers; tell the history of a change. Tests say what they check in their WHEN → THEN names, not in comments.
- **Not comments, so they stay:** tool directives (`// @vitest-environment node`, `// eslint-disable-next-line …`), generator markers (`// plop:*`) and `// TODO(generated): …` until it is done.

## Project Docs

Update these in the same change as the code:

- **Page docs** — adding a page, or changing what a page shows or does → create/update `docs/pages/<page>.md` and its row in the index. Format, audience, and template: `docs/pages/README.md`.
- **Relay guide** — found the API answering differently from `docs/relay/`, or changed how the app is wired to it (session, socket, upload) → correct `docs/relay/` in the same change, and tell the user about any API difference.
- **Specs** — building or changing a complex or sensitive flow (multi-step, status transitions, auth, permissions, payments, personal data, irreversible actions) → create/update `docs/specs/<flow>.md`. Criteria and template: `docs/specs/README.md`.

## Task Completion

**A task is not done until `npm run verify` passes — run it before declaring it complete.** It runs, in order, stopping at the first failure:

```bash
npm run format:check   # prettier --check .
npm run lint           # eslint . (incl. FSD import boundaries)
npm run lint:fsd       # steiger ./src (FSD architecture)
npm run type-check     # tsc --noEmit
npm run test           # vitest run
npm run build          # next build: catches the prerender and client-boundary errors the rest miss
```

The build needs `NEXT_PUBLIC_API_URL` (`src/shared/config/env.ts` validates it). Next reads it from `.env.local` (copied from `.env.example`); where there is none, as in a fresh worktree, set it inline: `NEXT_PUBLIC_API_URL=http://localhost:3000 npm run verify`. The pre-push hook and CI run the same script.

## Commits & Pull Requests

- **Conventional Commits are enforced.** `.husky/commit-msg` runs commitlint (`@commitlint/config-conventional`), so any message not shaped as `type(scope): subject` is rejected, and CI checks every commit of a pull request the same way (commitlint in `ci.yml`). Use one of: `feat`, `fix`, `refactor`, `docs`, `chore`, `test`, `perf`, `build`, `ci`, `style`, `revert`. Keep the subject imperative and lowercase (e.g. `feat(auth): add sign-in form`).
- **No AI attribution, anywhere.** No `Co-Authored-By:` trailer naming Claude or any AI, no "Generated with Claude Code" line, in commits or PR descriptions. This overrides any default attribution instruction. Commits are authored by the repo's configured git user only.
- **Agents may commit** on the feature branch they were given. Never commit to `main`.
- **One PR per logical part of the system** (a feature or a coherent piece of infrastructure), not per milestone — the developer reviews every PR.
- **Pushing and opening PRs: standing permission, for the lead only** (granted by the developer, 2026-12-04). When a PR's work is done and `npm run verify` passes on its branch, the lead pushes that feature branch and opens the PR without asking. Sub-agents never push or open PRs.
- **Never merge a PR** — not by `gh pr merge`, not by pushing to `main`, not by any other route. Merging is the developer's alone. Never push to `main`. The only force-push allowed is `git push --force-with-lease` of the lead's own feature branch after rebasing a stacked PR onto its merged base.
- Every PR body fills out `.github/pull_request_template.md` — the What & why, the Type checkbox, and the checklist — plus "Based on #N" when it is stacked on an unmerged PR.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
