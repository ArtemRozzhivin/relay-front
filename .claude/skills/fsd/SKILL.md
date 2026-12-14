---
name: fsd
description: Feature-Sliced Design conventions for THIS Next.js template. Load when creating/organizing code (components, features, entities, pages), deciding where code belongs, scaffolding slices, or whenever the user mentions FSD, Feature-Sliced, layers, slices, or segments. Covers the layers (app/_pages/widgets/features/entities/shared), the ui/api/model/lib/config segments, the `npm run g` generators, the two-layer RTK Query pattern, and the enforced import boundaries.
---

# Feature-Sliced Design — this template

Apply these conventions to all frontend code here. Depth lives in `docs/STRUCTURE.md` and `docs/PATTERNS.md` — read them for edge cases. **Scaffold slices with `npm run g`; don't hand-create folders.**

## Layers (import only downward)

```
app  →  _pages  →  widgets  →  features  →  entities  →  shared
```

| Layer      | Path           | May import from                     | Purpose                                               |
| ---------- | -------------- | ----------------------------------- | ----------------------------------------------------- |
| `app`      | `src/app`      | everything below                    | Providers, Redux store, routing guards, global styles |
| `_pages`   | `src/_pages`   | widgets, features, entities, shared | Route-level compositions                              |
| `widgets`  | `src/widgets`  | features, entities, shared          | Large composite UI blocks                             |
| `features` | `src/features` | entities, shared                    | Reusable user interactions                            |
| `entities` | `src/entities` | shared (+ entities via `@x`)        | Business domain models                                |
| `shared`   | `src/shared`   | shared                              | Reusable infra — **no business logic**                |

- Alias `@/*` → `src/*`. The pages layer is **`_pages`** (underscore-prefixed) because Next.js reserves `src/pages` for its legacy Pages Router. Next's App Router lives at repo-root `/app` and each route file just delegates: `export default () => <JobsPage/>` from `@/_pages/jobs`.
- No same-layer cross-slice imports — **except** entities via the `@x` API (`@/entities/<producer>/@x/<consumer>`). An `@x` file re-exports from the producer's **leaf files** only (`../model/job-status`), never from `../model` or `../api`. Only entities import `@x`.
- **Slice names are flat**: `features/cancel-job`, never `features/jobs/cancel` (ESLint treats each `src/features/*` folder as one slice).

## Segments (inside a slice)

Group by **purpose**, using only: **`ui` / `api` / `model` / `lib` / `config`**.

| Segment  | Holds                                                     |
| -------- | --------------------------------------------------------- |
| `ui`     | components, styles (kebab-case files: `sign-in-form.tsx`) |
| `api`    | RTK Query `injectEndpoints`, request/response types       |
| `model`  | types, stores, hooks, business logic, form schemas        |
| `lib`    | slice-internal helpers                                    |
| `config` | constants, feature flags                                  |

The segment set is **closed** — anything other than `ui / api / model / lib / config` is the "desegmentation" anti-pattern (`components/`, `hooks/`, `utils/`, `types/`, …). Reusable hooks → `model` or `shared/lib/hooks`; helpers → `lib`; constants → `config`.

## Public API

Import a slice only via its `index.ts` barrel — never a deep path (`@/features/sign-in`, not `@/features/sign-in/ui/sign-in-form`). `shared` is imported **per-segment**: `@/shared/ui`, `@/shared/lib`, `@/shared/lib/hooks`, `@/shared/api` (its `session` and `realtime` parts included), `@/shared/config`, `@/shared/types`.

## Scaffold with the generator

```
npm run g
```

| Generator                                              | Emits                                                                                                 |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `entity` / `feature` / `widget` / `page` / `shared-ui` | a new slice with its segments (`ui`, `api`, `model`) + barrels; `page` also writes the route file     |
| `hook`                                                 | a shared client hook in `shared/lib/hooks`                                                            |
| `x`                                                    | an entity `@x` cross-import API                                                                       |
| `endpoint`                                             | adds an RTK Query endpoint **and** its consumer hook to an entity (`query`, `mutation` or `infinite`) |
| `test`                                                 | a colocated test: a component under jsdom (`renderWithProviders`), or server code under node          |
| `redux-slice`                                          | **not used**: write slices by hand (`docs/PATTERNS.md` → Redux)                                       |

### Running non-interactively (agents / CI)

`npm run g` is interactive. Pass positional args to skip the prompts (`[…]` is optional):

- `npx plop entity <name>`
- `npx plop feature <name> <true|false>` — the boolean is "is this a form feature?"
- `npx plop widget <name>` · `npx plop shared-ui <name>`
- `npx plop page <name> [segment]` — with a segment (`npx plop page job-details id`) the route is `app/<name>/[id]/page.tsx`, awaiting `params`
- `npx plop hook <name>` — name without the `use` prefix
- `npx plop x <producer> <consumer>` — the `@x` cross-import
- `npx plop endpoint <entity> <name> <query|mutation|infinite>` — `infinite` for a cursor list; a `mutation` is always a POST
- `npx plop test <path-from-src-no-ext> <ExportName> [jsdom|node]` — `node` writes `<path>.test.ts` under the `// @vitest-environment node` docblock (route handlers, `proxy.ts`); the default writes a `.test.tsx` component test

Without a terminal (an agent's shell, CI) a missing required argument fails at once with `No "<name>" argument and no terminal to ask for it` instead of waiting for an answer, and an optional one takes its default.

What they leave to you:

- Every generator runs `eslint --fix` + Prettier on exactly the files it wrote (the barrels it edits included); running them again on those files is harmless. `endpoint` touches only `api/<entity>.ts`, `model/use-<name>.ts` and `model/index.ts`.
- Hand-finish points are marked `// TODO(generated): …` (the entity api file `api/<entity>.ts` has none until `endpoint` runs); none may survive review: `grep -rn 'TODO(generated)' src app`.
- `endpoint` writes a stub that type-checks: replace its `unknown` types and `{ limit?: number }` filters with the entity's operation types (`../model/<name>`), the `API_ROUTES.DOCS` placeholder with the real path, and add the params, headers and tags. An `infinite` endpoint already provides `{ type, id: LIST_TAG_ID }` (imported from `@/shared/api`) when the entity's PascalCase name is a tag type (`Job`, `Pipeline`, `Product`, `ApiKey`); the admin key list needs `ADMIN_LIST` instead. It imports `API_ROUTES` and `HTTP_METHODS` once (merged into an existing `@/shared/config` import), injects at `// plop:endpoint`, `// plop:hook` and `// plop:model`, and refuses to run, before writing anything, if a marker or `endpoints: () => ({` is missing or the endpoint exists: keep the markers.
- A form feature's hook calls a placeholder mutation: swap in the entity's mutation hook, keep `useIdempotencyKey` only for a form that starts work (`POST /jobs`, `POST /pipelines`), and replace the placeholder `name` field. It already handles `VALIDATION_FAILED` and a `429` as Forms (below) says, and its form submits with an `aria-disabled` button.
- `page` writes `app/<name>/page.tsx` (or `app/<name>/[<segment>]/page.tsx`): move it into its route group (`app/(dashboard)/…`). A dynamic route awaits `params` (below). Its `metadata.title` is a placeholder: add the route to `ROUTING_PATH` and its name to `PAGE_TITLES` (`@/shared/config`), and read the title from there; `app/page-titles.test.ts` checks every route file and fails until then.
- `shared-ui` and `hook` also add their export to a shared barrel, at its marker: `// plop:component` in `src/shared/ui/index.ts`, `// plop:hook` in `src/shared/lib/hooks/index.ts`.
- **After `npx shadcn add`:** the `radix-nova` registry imports `cn` from an npm package named `cn` and installs it. Point the import at `@/shared/lib` and `npm uninstall cn`: a second class-merging library is not allowed. Never add `dialog`/`alert-dialog` (reuse `Modal`). Steps: `docs/PATTERNS.md` → Adding a shadcn primitive.

## Data — the two-layer pattern

The single RTK Query client is `@/shared/api` (`import { api } from '@/shared/api'`). Extend it, don't recreate it in `app`. Its base query already sends the Bearer token, captures `requestId` and `Retry-After`, and refreshes once on `401 UNAUTHORIZED`.

### The Relay API contract

The backend is the Relay API. `docs/relay/api.md` is its contract and wins over any example here or in the generators.

- Every answer is `{ success: true, data, requestId }` (no `message`, no `meta`) or `{ success: false, error: { code, message, details? }, requestId }` (no `category`; `requestId` sits beside `error`). Type them with `ApiSuccessResponse<T>` / `ApiErrorResponse` from `@/shared/types` and unwrap `.data` in `transformResponse`.
- Branch on `error.code` (`API_ERROR_CODES` from `@/shared/config`), never on the message. `details` come only with `VALIDATION_FAILED`, as `"<field.path>: <message>"` or `"<message>"` strings; `applyServerFieldErrors` (`@/shared/lib`) puts them under form fields.
- Ids are UUID **strings**: `id: string`, and `(id: string) => …` route builders.
- Paths have **no `/api` prefix** and no version (`/jobs`, `/auth/login`); the base URL comes from `NEXT_PUBLIC_API_URL`. This app's own `/api/session/*` handlers go through `SESSION_ROUTES` and a same-origin `fetch`.
- Query params go through `compactParams` (`@/shared/lib`): it drops `undefined`, `null` and `''`.
- A cursor list answers `Page<T> = { items: T[]; nextCursor: string | null }` (`@/shared/types`) and is paged as an infinite query (below): `nextCursor: null` ends it; no totals, no page numbers. `GET /api-keys` is a plain array, not a page.
- `Idempotency-Key` only on `POST /jobs` and `POST /pipelines`, one per user intent (`useIdempotencyKey` from `@/shared/lib/hooks`).

### The two layers

- **Layer 1 — contract:** `entities/<e>/api/<e>.ts` calls `api.injectEndpoints(...)` using `API_ROUTES` + `HTTP_METHODS` from `@/shared/config`, with tags per the tag contract in `docs/specs/realtime.md` (`{ type, id }`, lists `{ type, id: LIST_TAG_ID }`, never a written `'LIST'`); exports the generated hooks. No UX here. A mutation that returns the resource upserts it into the cache instead of refetching.
- **Layer 2 — consumer hook:** `entities/<e>/model/use-<action>.ts` wraps the raw RTK hook. Import it from `../api/<entity>` — **not** the slice's public barrel (cycle risk).
  - A **query hook** returns its data (the generator names it `data`; rename it for what it is, e.g. `job`), `isLoading`, `error: RelayError | null` and `refetch`, and never toasts: the component shows `ErrorState` inline (Reference + Retry; its not-found variant for `isNotFound`).
  - A **mutation hook** returns `Promise<Result<T>>`, never throws, and toasts failures (`getErrorMessage` from `@/shared/api`, `toast` from `@/shared/ui`) except the codes its caller passes in `handledCodes` and network failures (the error middleware toasts those).
- **Cursor lists** are infinite queries: `initialPageParam: null`, `getNextPageParam: (last) => last.nextCursor`, filters as the query argument (each filter set its own cache entry), only the list tag the tag contract names (`LIST`; `ADMIN_LIST` for the admin key list), never a per-row tag, no `maxPages`. The hook returns `{ items, hasMore, loadMore, isLoading, isLoadingMore, isRefreshing, error, refetch }`; the UI shows `LoadMoreButton` (it needs `isRefreshing`: RTK drops a next page asked during a refresh), never totals.
- **Socket reactions return tags.** An entity's reaction (`applyJobEvent`, `refreshUnfinishedPipelines`, `refreshProductsOnJobEvent`) returns the tags to invalidate and never invalidates itself; the realtime provider in `src/app` owns the one batcher.
- **Redux slices** are written by hand; below `app`, read them with `useSelector` and the slice's selectors, never `useAppSelector`.
- Response types build on `ApiSuccessResponse<T>` / `ApiErrorResponse` from `@/shared/types`; one type file per operation, never a monolithic `types.ts`. `Result<T>`, `RelayError`, `AuthUser`, `SignedIn` come from `@/shared/types` too.

## Forms

zod schema in `features/<f>/model/<f>.schema.ts` (reuse `emailSchema` / `passwordSchema` from `@/shared/lib`); the form hook `features/<f>/model/use-<f>-form.ts` owns `useForm` **and** the entity mutation: it passes `handledCodes` (at least `VALIDATION_FAILED` and `TOO_MANY_REQUESTS`), sets its form error with `applyValidationFailure` (server errors under their fields) and `applyRateLimitFailure` (starts `useRetryAfterCountdown`), focuses the first invalid field through `useFocusFirstInvalid`, holds `useIdempotencyKey` when the form starts work, ignores a submit while one runs or the countdown blocks it, and returns a narrow `{ formRef, control, errors, formError, onSubmit, isLoading, isBlocked }`; the `ui/<f>-form.tsx` component consumes it with `Label` + `Input` from `@/shared/ui`, an `aria-disabled` (never `disabled`) submit `Button`, and a `StatusAnnouncer` for the end of the wait. (Use `npm run g` → `feature` with the form option.)

## Next.js 16, the server and RSC

- A file using React hooks (`useState`, `useEffect`, …) needs `'use client'` and must not be pulled into a Server Component through a shared barrel — client hooks live in `@/shared/lib/hooks`, not the top-level `@/shared/lib` barrel (which stays server-safe).
- **Data is fetched on the client.** Server Components, route files, `proxy.ts` and render code never call the API. The only server code that does is `features/session-server` (the session route handlers): it may import `@/shared/config`, `@/shared/lib`, `@/shared/types` and **types only** from entities; an ESLint override refuses `@/shared/api`, `@/shared/ui` and `@/shared/lib/hooks` in its source files. Its `*.test.ts` files (node environment) are outside the guard and import MSW from `@/shared/api/msw`. Route files under `app/api/session/*` only re-export its handlers.
- Handlers read `request.cookies` and write `response.cookies`, never `cookies()` from `next/headers`. `proxy.ts` sits at the repo root (not `src/`) and never calls the API.
- `params` and `searchParams` are Promises: `params: Promise<{ id: string }>`, `const { id } = await params`. Client components below a page use `useParams()`. The old synchronous shape builds, then reads `undefined`.
- A component reading nuqs or `useSearchParams` renders below `SessionGate` (which never renders children on the server) or inside `<Suspense>`; otherwise `next build` fails on a prerendered page.
- No `rewrites()` or proxy to the Relay API: the browser calls `NEXT_PUBLIC_API_URL` directly, set before `next build`.

## Styling & typography

Tailwind v4 token classes only (defined in `src/app/styles/globals.css`) — no raw hex/arbitrary values, no inline `style=` unless no token/utility exists (e.g. a runtime percentage, as in `Progress`). Use `Text` / `H1`–`H6` from `@/shared/ui`, not raw `<p>`/`<h1>`. New components follow the `cn()` + `cva()` pattern (`cn` from `@/shared/lib`, the only class-merging helper). Full rules: `docs/PATTERNS.md` (Styling & Typography).

## Tests

WHEN → THEN names; MSW per test with `server.use(...)` and the envelope helpers, every mocked Relay answer checked against the OpenAPI snapshot (`expectOffContractAnswer(reason)` for one sent off-contract on purpose); a real store via `renderWithProviders`; `// @vitest-environment node` for server code; Playwright e2e in `e2e/` against the real API (Chromium, Firefox, WebKit; a fresh account per test), `page.route` only for rare failures. Full guide: `.claude/agents/test-writer.md`.

## Enforcement

Boundaries are enforced, not just documented: `npm run lint` (ESLint `boundaries` + `import/no-cycle` + the `session-server` import guard) and `npm run lint:fsd` (Steiger). Steiger doesn't recognize the renamed `_pages` layer, so ESLint boundaries is the source of truth there.

## Where does this code go? (Pages First)

1. Used in **one page**? Keep it in that `_pages/<page>`.
2. Used in one **widget** across pages? Keep it in that widget.
3. Reusable **infrastructure** (UI kit, util, api client, route consts)? → `shared`.
4. A complete, reused **user interaction**? → `features` (only when reused in 2+ places).
5. A **business domain model** reused across the app? → `entities`.
6. App-wide setup (provider, store, routing)? → `app`.

Don't predict reuse — start in the page/widget and extract downward when a second place actually needs it.
