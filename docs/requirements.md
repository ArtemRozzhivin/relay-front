# Relay dashboard: requirement catalog

The full list of requirements `IMPLEMENTATION_PLAN.md` had to cover, written on 2026-12-04 before
the build. Each one has a stable ID. **Where it disagrees with a later doc** (a spec in
`docs/specs/`, a page doc in `docs/pages/`, an ADR in `docs/adr/`, or the Relay guide in
`docs/relay/`), **the later doc wins**: decisions taken during the build live there, and only the
lines below that contradicted them have been brought up to date. Every
requirement is sourced from the docs below and cited by file and section (`api.md` § Lists), never by
line: line numbers drift. Requirements the docs don't
state, inferred from them or from general practice, are marked **(derived)**.

**Sources** (paths relative to `relay-front/`):
`docs/relay/README.md`, `docs/relay/api.md`, `docs/relay/domain.md`, `docs/relay/integration.md`,
`docs/relay/screens.md`, `docs/pages/README.md`, `docs/specs/README.md`, `docs/PATTERNS.md`,
`docs/STRUCTURE.md`, `docs/SCRIPTS.md`, `CLAUDE.md`. For brevity, citations drop the `docs/relay/`
prefix for the five Relay files (`screens.md` § Jobs = `docs/relay/screens.md` § Jobs; "(intro)" is
the text before a file's first section). `relay/README.md`
means `docs/relay/README.md`; the other files are cited with their full path.

**Priority:** `Must` = required for the screen/flow to ship · `Optional` = docs mark it optional
or nice-to-have · `(derived)` = not stated in the docs. The plan should still cover it or reject it
explicitly.

**Entry shape:** `ID · Priority · Source` → requirement → **API** (routes) → **Errors/edge**
(codes, cases, and the required behaviour/copy) → **Live** (socket behaviour). Lines that don't
apply are left out.

**Prefixes:** T0 (Task 0 wiring; an extra prefix, because build step 0 is a requirement too) ·
X (cross-cutting) · SESSION · AUTH · SHELL · RT · JOBS · JOB · IMPORT · PIPE · FAIL · PROD ·
KEYS · ACCT · OVER · PLAY · HIST · ADMIN · SPEC (required specs) · PDOC (required page docs).

Existing code worth knowing when the catalogue was written (2026-12-04, read-only): `next` 16.3.0,
`nuqs` ^2.8.9, `sonner`, `react-hook-form`, `zod` ^4, `msw`, `vitest` in `package.json`.
`src/shared/lib/date/format-relative-time.ts` (`formatRelativeTime`) and
`src/shared/lib/hooks/use-debounced-callback.ts` already existed. `socket.io-client` was added in
F0 (#8); the template's `compare-date.ts` has since been removed. API routes in
`../relay-api/src/**/**.controller.ts` matched api.md's route list one for one.

---

## T0: Task 0, wire the template to Relay (build step 0)

- **T0-01** · Must (blocking) · `relay/README.md` § Task 0, § Run both locally. Port 3001: `dev`, `dev:https`, `start` scripts get `-p 3001`; the Playwright e2e base URL (`playwright.config.ts`); `docker-compose.yml` ports; README.
- **T0-02** · Must (blocking) · `relay/README.md` § Task 0, § Run both locally. `.env.example` has `NEXT_PUBLIC_API_URL=http://localhost:3000` with a comment naming the Relay API.
- **T0-03** · Must (blocking) · `relay/README.md` § Task 0, `api.md` § The envelope, § Lists. `src/shared/types/api-response.ts`: `ApiSuccessResponse<T> = { success: true; data: T; requestId: string }`, `ApiErrorResponse = { success: false; error: { code: string; message: string; details?: string[] }; requestId: string }`, `Page<T> = { items: T[]; nextCursor: string | null }`. No `message`/`meta`/`category`.
- **T0-04** · Must (blocking) · `relay/README.md` § Task 0. `src/shared/api/api-error.ts`: read `requestId` from the top level (or the `X-Request-Id` header); drop `category`; `details: string[]`; add a helper that maps `VALIDATION_FAILED` details onto form fields (see X-VAL-01).
- **T0-05** · Must (blocking) · `relay/README.md` § Task 0. Make the same corrections where the template teaches them: `.claude/skills/fsd/SKILL.md`, `plop/templates/entity/model/entity.ts.hbs` (`id: string`), the comment example in `src/shared/config/api-routes.ts` (no `/api/`, `id: string`).
- **T0-06** · Must · `relay/README.md` § Task 0. `HTTP_STATUS_CODES` in `src/shared/config/http.ts` gets `202`, `413`, `422`, `503`.
- **T0-07** · Must · `relay/README.md` § Task 0. Decide how a failed **query** shows (an in-page error state or a toast) and apply it the same way everywhere. Today query failures are silent; the network-error toast covers mutations only. See X-STATE-02 and D1. **Settled (U2):** query errors show inline in the page, mutation errors toast (`docs/PATTERNS.md` § Errors: inline for queries, toasts for mutations).
- **T0-08** · Must · `relay/README.md` § Task 0. Shared UI: add `Input` (the form templates reference it, but it's missing), Label, Textarea, Select, Checkbox, Table, Badge, Card, Tabs, Tooltip, DropdownMenu, Progress via `npx shadcn add …`, each moved into `src/shared/ui/<name>/`. Reuse the existing `Modal` for dialogs; don't add a second dialog.
- **T0-09** · Must · `relay/README.md` § Task 0, `integration.md` § Realtime. Add `socket.io-client@4.8.x` as a dependency, matching the server.
- **T0-10** · Must · `relay/README.md` § Task 0. Status colour tokens in `src/app/styles/globals.css`: waiting, running, retrying, done, failed, cancelled, completed-with-errors. **Ask the user** before replacing the existing brand colours.
- **T0-11** · Optional (cleanup, own commit) · `relay/README.md` § Task 0. `package.json` name `relay-front`; README (what this is, how to run beside the API); page title in `app/layout.tsx`.
- **T0-12** · Optional (cleanup) · `relay/README.md` § Task 0. Remove template leftovers: `cypress/e2e/home.cy.ts` (fails today), Cypress `projectId` and example fixture, `src/shared/lib/validation/phone.ts` and its exports, unused packages (`cmdk`, `embla-carousel-react`, `input-otp`, `@types/qs`) unless a shadcn component needs them.
- **T0-13** · Optional (cleanup) · `relay/README.md` § Task 0. Add the `// plop:reducer` marker to `src/app/store/root-reducer.ts`. **Superseded:** the `redux-slice` generator and its marker were removed; Redux slices are written by hand (L11).
- **T0-14** · Optional (cleanup; Must before writing MSW tests) · `relay/README.md` § Task 0. MSW handlers use the app's base URL (`${apiUrl}/jobs`) and return Relay's envelope.
- **T0-15** · Optional (cleanup) · `relay/README.md` § Task 0. `.github/workflows/ci.yml` is commented out and on Node 20; the API uses Node 24.
- **T0-16** · Must (constraint) · `relay/README.md` § Task 0. Leave the `Dockerfile` (which then copied `.env` into the image) alone until hosting is decided, and don't rely on it. **Since fixed:** it builds in stages with `npm ci`, runs as `node`, takes `NEXT_PUBLIC_*` as build args and no longer copies `.env`; the dashboard is hosted on Vercel, which doesn't use it (ADR 0008).
- **T0-17** · Must · `relay/README.md` § Task 0. Until T0-05 is done, where the fsd skill, the plop templates or the code disagree with `docs/relay/` about the API, `docs/relay/` wins.

---

## X: cross-cutting

### Transport and contract

- **X-ENV-01** · Must · `relay/README.md` § Rules that hold everywhere, `api.md` § Base URL and paths, `docs/PATTERNS.md` § Config: Routes & API Routes. Base URL comes from `NEXT_PUBLIC_API_URL`. Paths have no `/api` and no version. Ids are UUID strings. Timestamps are ISO-8601 UTC. All paths go through `API_ROUTES` and all app routes through `ROUTING_PATH` (`SCREAMING_SNAKE_CASE`, dynamic routes as `(id: string) => …`, `as const`); never hard-code URLs. The app's own `/api/session/*` handlers are called with same-origin `fetch`, not `API_ROUTES`.
- **X-ENV-02** · Must · `relay/README.md` § Rules that hold everywhere, `api.md` § The envelope, `docs/PATTERNS.md` § API Layer. Parse the envelope: success `{ success, data, requestId }`; failure `{ success:false, error:{ code, message, details? }, requestId }`. Unwrap `.data` in `transformResponse`. `204` (logout) has no body.
- **X-ENV-03** · Must · `api.md` § Bodies. JSON bodies with `Content-Type: application/json`, under 60 000 bytes. Schemas are strict: never send an unknown key, in a body or a query. An empty query value (`?status=`) is a 400, so build query strings from defined values only. No cache-busters.
- **X-ENV-04** · Must · `api.md` § Auth header. Send `Authorization: Bearer <accessToken>` (`Bearer` is case-sensitive) on every API route except `POST /auth/login`, `/auth/register` and `/auth/refresh`. **Never** send cookies or `credentials: 'include'` to the API.
- **X-DATA-01** · Must · `relay/README.md` § Rules that hold everywhere, `integration.md` (intro), `docs/STRUCTURE.md` § Next.js integration. Client-side data fetching only: RTK Query in client components. Server Components, the request interceptor (`proxy.ts`) and render code never call the API with the user's token. The only server code that calls the API is the session route handlers (SESSION-02..04).
- **X-DATA-02** · Must · `api.md` § Jobs, `docs/PATTERNS.md` § Types. Hand-write the types in each entity's `model`, one file per endpoint operation plus a shared `<entity>.ts`; don't generate them from OpenAPI. Narrow job `payload`/`result` as a discriminated union on `type`.
- **X-DATA-03** · Must · `relay/README.md` § Notes on the stack. Use RTK Query (not TanStack Query), and its cache utilities for socket updates.
- **X-CACHE-01** · Must · `relay/README.md` § Notes on the stack, `docs/PATTERNS.md` § API Layer. Register tag types `Job`, `Pipeline`, `Product`, `ApiKey` in `@/shared/api`, with `{ type, id }` tags for single items and `'LIST'` for lists.

### Errors

- **X-ERR-01** · Must · `relay/README.md` § Rules that hold everywhere, `api.md` § The envelope, `docs/PATTERNS.md` § Config: Routes & API Routes. Branch on `error.code`, never on the message or on the HTTP status alone.
- **X-ERR-02** · Must · `domain.md` § What to tell the user. One central code → copy map. Prefer `error.message` where the table says so. Required copy:

  | `error.code`                                                                                                         | Copy / behaviour                                                                              |
  | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
  | `VALIDATION_FAILED`                                                                                                  | Each `details` entry under its field; otherwise "Some fields aren't valid."                   |
  | `INVALID_CREDENTIALS`                                                                                                | "Email or password is incorrect." (never say which)                                           |
  | `EMAIL_ALREADY_REGISTERED`                                                                                           | "An account with this email already exists. Sign in instead?"                                 |
  | `UNAUTHORIZED`, `INVALID_REFRESH_TOKEN`                                                                              | Session layer handles them; if it gives up: "Your session has ended. Please sign in again."   |
  | `TOO_MANY_REQUESTS`                                                                                                  | "Too many requests — try again in {N} s."; from 120 s, "… in {M} min." in whole minutes (L25) |
  | `TOO_MANY_UNFINISHED_JOBS`                                                                                           | `error.message` (names the type and its cap)                                                  |
  | `TOO_MANY_RUNNING_PIPELINES`                                                                                         | "A pipeline is already running. Wait for it to finish." + link to it if known                 |
  | `TOO_MANY_UPLOADS`                                                                                                   | "You've reached today's upload limit (20 in 24 hours)."                                       |
  | `TOO_MANY_API_KEYS`                                                                                                  | `error.message` (it names the plan and its limit)                                             |
  | `UPLOAD_NOT_FOUND`                                                                                                   | "The upload didn't finish, or has expired. Please choose the file again."                     |
  | `IDEMPOTENCY_KEY_REUSED`                                                                                             | "Something went wrong. Please try again." + make a new key                                    |
  | `JOB_ALREADY_FINISHED`                                                                                               | "This job has already finished." then refetch                                                 |
  | `JOB_NOT_DEAD_LETTERED`                                                                                              | "Only failed jobs can be retried." then refetch                                               |
  | `JOB_NOT_CANCELLABLE`                                                                                                | "This step can't be cancelled."                                                               |
  | `JOB_NOT_FOUND`                                                                                                      | Not-found state on the page: "This job doesn't exist, or isn't yours."                        |
  | `PIPELINE_NOT_FOUND`                                                                                                 | Not-found state on the page: "This pipeline doesn't exist, or isn't yours." (D6)              |
  | `API_KEY_NOT_FOUND`                                                                                                  | "This key no longer exists." then refetch the list                                            |
  | `ERROR_REPORT_NOT_FOUND`                                                                                             | "The error report has expired (they're kept 7 days)."                                         |
  | `API_KEYS_DISABLED`                                                                                                  | "API keys are turned off on this server."                                                     |
  | `FORBIDDEN`                                                                                                          | "You don't have access to this page."                                                         |
  | `IDEMPOTENCY_KEY_REQUIRED`, `IDEMPOTENCY_KEY_RESERVED`, `PAYLOAD_TOO_LARGE`, `UNSUPPORTED_MEDIA_TYPE`, `BAD_REQUEST` | "Something went wrong. Reference: {requestId}"                                                |
  | `INTERNAL_ERROR` / unknown (incl. `NOT_FOUND` route, `API_KEY_NOT_ALLOWED`, `API_KEY_SCOPE_MISSING`)                 | "Something went wrong. Reference: {requestId}"                                                |
  | `SERVICE_UNAVAILABLE` (the session handlers' `503` when the API doesn't answer)                                      | "Can't reach Relay. Check your connection."                                                   |
  | network failure (no answer)                                                                                          | "Can't reach Relay. Check your connection." for queries too                                   |

- **X-ERR-03** · Must · `api.md` § The envelope, `relay/README.md` § Rules that hold everywhere. Show `requestId` as "Reference: …" in error states for anything unexpected. Read it from the body, or from the `X-Request-Id` header (CORS exposes it, `api.md` § Rate limits and 429).
- **X-ERR-04** · Must · `domain.md` § What to tell the user, `relay/README.md` § Task 0. A network failure with no answer shows "Can't reach Relay. Check your connection." for **queries and mutations** alike.
- **X-ERR-05** · Optional · `api.md` § The envelope. Optionally send your own `X-Request-Id` (≤128 chars of `[A-Za-z0-9_.:-]`). It comes back unchanged and is stored as the job's `correlationId`.

### Validation

- **X-VAL-01** · Must · `api.md` § The envelope, `domain.md` § What to tell the user, `docs/PATTERNS.md` § Forms, `relay/README.md` § Task 0. Map `VALIDATION_FAILED`: split each `details` entry on the **first** `": "`. A known field path → `setError(field)`. No field part, or an unknown field (e.g. `"Unrecognized key…"`, `"Invalid UUID"`, `"At least one filter is required"`) → a form-level "Some fields aren't valid." (or the message). Replace the common Zod English defaults with our own copy. Dotted paths (`payload.skus`) map to nested form fields.
- **X-VAL-02** · Must · `docs/PATTERNS.md` § Forms, `api.md` § Sessions. Forms use react-hook-form + Zod (`zodResolver`). The schema file exports schema, inferred type and defaults. The form hook owns the side effects and returns a narrow interface. Schemas mirror the API limits: email valid, password ≥8; key name 1–100 trimmed; scopes ≥1; MOCK/CHARGE ranges (PLAY-01).
- **X-VAL-03** · Must (derived) · `api.md` § Base URL and paths. A path id that isn't a UUID is `400 VALIDATION_FAILED "Invalid UUID"`. On `/jobs/[id]` and `/pipelines/[id]`, show the not-found state (not a generic error) for a non-UUID id; optionally skip the request.

### Idempotency

- **X-IDEM-01** · Must · `api.md` § `Idempotency-Key`, `relay/README.md` § Rules that hold everywhere, § Notes on the stack, `docs/PATTERNS.md` § API Layer, § Forms. `Idempotency-Key`: **only** on `POST /jobs` and `POST /pipelines` (nothing else takes it). Make one UUID per user intent at submit/click. Reuse it while that same request is retried (timeout, double click). Drop it on success. Hold it in the form hook. Never make a new one per fetch attempt.
- **X-IDEM-02** · Must · `api.md` § `Idempotency-Key`, § `POST /pipelines`. `replayed: true` (202) is success. A replay is answered as one even while caps are full.
- **X-IDEM-03** · Must · `api.md` § `Idempotency-Key`, `domain.md` § What to tell the user. `422 IDEMPOTENCY_KEY_REUSED` → "Something went wrong. Please try again." and make a **new** key.
- **X-IDEM-04** · Must · `api.md` § `Idempotency-Key`. Never make a key starting `pipeline:` (`400 IDEMPOTENCY_KEY_RESERVED`). A missing or blank key → `400 IDEMPOTENCY_KEY_REQUIRED`, a client bug (generic + Reference).

### Rate limits and caps (429)

- **X-429-01** · Must · `api.md` § Rate limits and 429, `domain.md` § What to tell the user, `relay/README.md` § Rules that hold everywhere. `429 TOO_MANY_REQUESTS` **with** `Retry-After` (seconds): show "Too many requests — try again in {N} s." ("… in {M} min." from 120 s, L25) and disable the action that hit it for N seconds. Never treat it as signed out.
- **X-429-02** · Must · `api.md` § Rate limits and 429, `relay/README.md` § Rules that hold everywhere, `domain.md` § Per-account limits. `429` **without** `Retry-After` is a cap (`TOO_MANY_UNFINISHED_JOBS`, `TOO_MANY_RUNNING_PIPELINES`, `TOO_MANY_UPLOADS`, `TOO_MANY_API_KEYS`): show the copy / `error.message` and **never** retry on a timer.
- **X-429-03** · Must · `api.md` § Rate limits and 429. Don't build a "requests left" meter. `X-RateLimit-*` can't be read by the browser.
- **X-429-04** · Must · `api.md` § Rate limits and 429, `integration.md` § Realtime. Respect the per-route budgets (300/min for all GETs etc., shared by every tab). Don't poll single jobs. Batch list and pipeline refetches: each tag at most once per window, never a debounce (ADR 0003).

### Lists, URL state, UI states

- **X-LIST-01** · Must · `api.md` § Lists, `relay/README.md` § Rules that hold everywhere. Cursor lists: `limit` 1–100 (default 20), `cursor` = previous `nextCursor`; the last page has `nextCursor: null`. "Load more" (or infinite scroll), **no** page numbers or "showing 20 of N", and no total unless the API answers one (`GET /products`: PROD-12). Keep the same filters for the next page; a foreign cursor is a 400, so reset the cursor chain when filters change.
- **X-LIST-02** · Must · `api.md` § Lists, § API keys. Orders: jobs newest first; dead letters **oldest dead first**; products sku A→Z; `GET /api-keys` a plain array, newest first.
- **X-LIST-03** · Must (derived) · `integration.md` § Realtime. Loaded pages ("Load more" accumulated) must survive cache patches and refresh correctly on list invalidation: no duplicate or lost rows, and the user's place isn't reset. The plan must pick the RTK Query mechanism (infinite query, or `merge`/`serializeQueryArgs`).
- **X-URL-01** · Must · `screens.md` § Jobs, § Failed jobs, `docs/STRUCTURE.md` § The `app` layer. Filters are URL state via `nuqs` (`/jobs`: status, type; `/failed`: type, errorCode, date range). Invalid or unknown URL values are dropped, never sent (the strict query would answer 400). (Dropping them is derived.)
- **X-STATE-01** · Must · `docs/pages/README.md` § Template › States & messages, `domain.md` § What to tell the user. Every data view has Loading, Empty, Error (with Reference / network copy) and, where relevant, Not-found and Success states, with the exact copy written in the page doc.
- **X-STATE-02** · Must · `relay/README.md` § Task 0, `docs/PATTERNS.md` § Errors: inline for queries, toasts for mutations. Query errors are surfaced consistently (the T0-07 decision); mutation errors use toasts or inline messages per the two-layer hook pattern.
- **X-STATE-03** · Must · `relay/README.md` § Rules that hold everywhere, `screens.md` (intro), `docs/pages/README.md` (intro). No mocked or invented data or endpoints in shipped screens. What's missing is left out and listed in the page doc's "Known limitations". If a gap blocks a screen, stop and tell the user.
- **X-STATE-04** · Must · `screens.md` § Job details. Disable an action button while its request runs. After a mutation that returns the resource, use the answer (update the cache from it).

### Display conventions

- **X-BADGE-01** · Must · `domain.md` § Statuses, § Cancelling, `screens.md` § Jobs, `relay/README.md` § Task 0. Job status badge: `QUEUED` → **Waiting**; `QUEUED` + `error.code==='ATTEMPT_FAILED'` → **Retrying** ("Attempt {n} failed: {error.message}"); `RUNNING` → **Running** (with progress; while the `ATTEMPT_FAILED` error persists, "Attempt {attempts} of {maxAttempts}"); `SUCCEEDED` → **Done**; `DEAD_LETTERED` → **Failed**; `CANCELLED` → **Cancelled**; `cancelRequested && !final` → **Stopping…**. Decide by `status`, never by `error` being set (a CANCELLED job may carry an old `ATTEMPT_FAILED`). Colours from the T0-10 tokens; label text always present.
- **X-BADGE-02** · Must · `domain.md` § Pipelines, `screens.md` § Pipeline. Pipeline status badge: Running / **Completed** / **Completed with errors** / **Failed**.
- **X-ATT-01** · Must · `domain.md` § Statuses, `api.md` § Jobs, `screens.md` § Job details. Attempts shown as "n of m" with `n = min(attempts, maxAttempts)`.
- **X-PROG-01** · Must · `domain.md` § Progress. Progress: `null` → no bar (before the first report); with `total` → determinate `processed/total`; without `total` (`import.csv`) → indeterminate bar + "{processed} rows read" (moves per 500-row batch); `ai.enrich` → `null`, then a big jump. A re-drive wipes progress.
- **X-TIME-01** · Must · `api.md` § Base URL and paths, `screens.md` § Jobs, `domain.md` § API keys and roles, § Statuses. Relative time for list timestamps ("created 3 minutes ago") and `lastUsedAt` ("used 3 minutes ago" / "never"). "Took" = `finishedAt − startedAt` of the last attempt only. Reuse `formatRelativeTime`. (Absolute time on hover is derived.)
- **X-FMT-01** · Must · `domain.md` § Products, § Job types, `relay/README.md` § Run both locally. Money via `Intl.NumberFormat(locale,{style:'currency',currency})`; price = `priceCents/100`. AI cost (`modelUsage.estimatedCostUsd`) in USD, labelled an estimate, **never naming the model**.
- **X-FMT-02** · Must (derived) · `domain.md` § Job types, § Products. One config map for job type display labels (import.csv, ai.enrich, image.process, pipeline.finalize, MOCK, CHARGE) and one for the 12 categories (see PROD-06).
- **X-A11Y-01** · Must (derived; **the docs have no a11y rules**). Status, connection and progress are never colour-only (text label). The connection badge and live status changes are announced politely (`aria-live`). Progress bars expose `aria-valuenow`/`max`, or an indeterminate state. Dialogs (Modal) trap and restore focus. The file drop zone works by keyboard (a file input fallback). Form errors are linked via `aria-describedby`. Tabs and DropdownMenu are keyboard-operable (shadcn/Radix). Icon-only buttons have labels.
- **X-STYLE-01** · Must · `CLAUDE.md` (Styling), `docs/PATTERNS.md` § Styling & Typography. Tokens only (no raw hex or arbitrary values, no inline `style=`); `Text`/`H1–H6`; `cn()` + `cva()` for variants.

### Code organisation and process

- **X-FSD-01** · Must · `CLAUDE.md` (Architecture), `docs/STRUCTURE.md` § Layers, § Slices, § Segments. FSD layers with downward-only imports; segments exactly `ui/api/model/lib/config`; a barrel per slice; `@x` for entity cross-imports; repo-root `/app` route files thin, delegating to `@/_pages/<slice>`. Scaffold with `npx plop <generator> <args>` headlessly; don't hand-create slices.
- **X-FSD-02** · Must · `docs/PATTERNS.md` § Summary: Two-Layer Rule. Two-layer rule: `api/<entity>.ts` RTK declarations only; `model/use-<action>.ts` hooks own toasts and side effects and return narrow shapes. Mappers are pure, in `lib/map-*.ts`.
- **X-FSD-03** · Must · `docs/STRUCTURE.md` § The `shared` layer, `CLAUDE.md` (RSC). Files using hooks are `'use client'`; client hooks live in `@/shared/lib/hooks`, not the server-imported `@/shared/lib` barrel.
- **X-PROC-01** · Must · `CLAUDE.md` § Task Completion. Every task ends with `npm run verify` passing: format check, lint, lint:fsd, type-check, test and build, stopping at the first failure (the pre-push hook and CI run the same script).
- **X-PROC-02** · Must · `CLAUDE.md` (Project Docs), `screens.md` (intro), `docs/pages/README.md` § Writing a page doc. Every page ships with `docs/pages/<page>.md` and an Index row in `docs/pages/README.md`, in the same change (see PDOC-*).
- **X-PROC-03** · Must · `screens.md` (intro), `docs/specs/README.md` (intro), `integration.md` § Session. Flows marked **spec** get `docs/specs/<flow>.md`, written before or alongside the code (see SPEC-*).
- **X-PROC-04** · Must · `relay/README.md` § Rules that hold everywhere, `api.md` (intro), `CLAUDE.md` (Relay guide). Where the API answers differently from `docs/relay/`, the API wins: correct `docs/relay/` in the same change and tell the user.
- **X-PROC-05** · Must · `CLAUDE.md` § Commits & Pull Requests. Conventional Commits, no AI attribution. Sub-agents never push or open a PR. The lead has the developer's standing permission to push its feature branch and open the PR once the work is done and `npm run verify` passes. Only the developer merges; nobody pushes to `main`.
- **X-PROC-06** · Must · `CLAUDE.md` § Comments, `~/.claude/CLAUDE.md` (global docs rules; the project's Comments section overrides them). No TSDoc by default, only on an export whose complex behaviour its name, types and tests can't carry. A comment only where the code can't be understood without it (a workaround, an ordering or race constraint, a value whose reason the code can't show): one short line saying why. A new env var goes into `.env.example`; new scripts, ports and setup steps go into the README. An architectural decision with trade-offs gets `docs/adr/NNNN-*.md` (candidates: the session BFF route handlers + Web Lock, the socket→RTK cache merge, URL state via nuqs). A changed convention or command → update `CLAUDE.md`.
- **X-TEST-01** · Must (derived; the docs only say `npm run test` must pass). Unit-test the pure logic: the details→field splitter, the error-code→copy map, the job status→badge mapping, the pipeline stage derivation, `applyJobEvent` merge rules (newer `updatedAt`, absent=null), the CSV header check, the header-rewrite byte math, the bulk re-drive loop termination. MSW handlers return Relay's envelope (T0-14).
- **X-DEPLOY-01** · Must · `integration.md` § Deployment, § Session. No Next rewrite or proxy to work around CORS (the socket and the S3 upload can't go through it). `NEXT_PUBLIC_API_URL` is set before `next build`. The deployed dashboard is HTTPS-only (Web Locks, `Secure` cookie, no mixed content).
- **X-DEPLOY-02** · Must (communication) · `integration.md` § Session, § Deployment, `screens.md` § Missing from the API. Tell the user that, once deployed, every sign-in and refresh through the handlers shares one address (10 sign-ins / 60 refreshes per minute for everyone). Tell them `CORS_ORIGINS` and the prod bucket CORS rule must be set (`integration.md` § Deployment).

---

## SESSION: tokens, refresh, cross-tab, route handlers (build step 1; spec `session.md`)

- **SESSION-01** · Must · `integration.md` § Session, `relay/README.md` § Rules that hold everywhere. The access token lives **in memory only**. The refresh token lives only in the httpOnly cookie that only the app's route handlers read. Never put either in localStorage, Redux-persist, or a JS-readable cookie.
- **SESSION-02** · Must · `integration.md` § Session. `POST /api/session/login`: body `{ email, password }` → API `POST /auth/login` → set cookie → answer `{ accessToken, user }`. **Errors pass through unchanged** (status, envelope, and the `Retry-After` header of a 429).
  - **API:** `POST /auth/login` (`api.md` § Sessions).
  - **Errors/edge:** `401 INVALID_CREDENTIALS`; `400 VALIDATION_FAILED`; `429 TOO_MANY_REQUESTS` + `Retry-After`; API unreachable → 503 (derived, matching the refresh handler).
- **SESSION-03** · Must · `integration.md` § Session. `POST /api/session/refresh`: read the cookie → API `POST /auth/refresh` → set the new cookie → answer `{ accessToken, user }`, with `user = { id: sub, email, role }` decoded from the new access token. No cookie → `401 INVALID_REFRESH_TOKEN`, no API call, no `Set-Cookie`; an API `401` → clear the cookie, `401`; a `429` → keep it, `Retry-After` passed on; any other API status or no answer → keep it, `503 SERVICE_UNAVAILABLE`.
  - **Errors/edge:** no cookie → `401 INVALID_REFRESH_TOKEN` without calling the API and without a `Set-Cookie`; API `401` (`INVALID_REFRESH_TOKEN`, or `INVALID_CREDENTIALS` for an account that's gone, `api.md` § Sessions) → **clear the cookie**, answer `401`. API `429` (pass `Retry-After` on), `5xx`, or no answer → **keep the cookie**, answer `429`/`503`.
- **SESSION-04** · Must · `integration.md` § Session, `api.md` § Sessions. `POST /api/session/logout`: forward the browser's `Authorization` header to API `POST /auth/logout`. If the API answers `401`, refresh with the cookie's token and log out with the new access token (otherwise nothing gets revoked). Then **always** clear the cookie. Answer `204` only when an API logout answered `204`; otherwise `200 { revoked: false }`, so the UI can say other devices weren't signed out.
- **SESSION-05** · Must · `integration.md` § Session. Cookie `relay_rt` (`__Host-relay_rt` in production): `HttpOnly; SameSite=Lax; Path=/; Secure` in production, never a `Domain`; `Max-Age` = the refresh JWT's `exp` − now (decode the payload, don't verify it).
- **SESSION-06** · Must · `integration.md` § Session. The handlers refuse any request whose `Origin` isn't the app's own.
- **SESSION-07** · Must · `integration.md` § Session, `docs/STRUCTURE.md` § Next.js integration. Route files under `/app/api/session/*/route.ts` stay thin and delegate to a slice's public API.
- **SESSION-08** · Must · `integration.md` § Session. `refreshSession()`: every refresh runs inside `navigator.locks.request('relay-refresh', …)`, and within a tab callers share one in-flight promise. Result: `SignedIn | 'signed-out' | 'unavailable'` (401 → signed-out; any other failure or network error → unavailable).
- **SESSION-09** · Must (signed-out broadcast) / Optional (token broadcast) · `integration.md` § Session. `BroadcastChannel('relay-auth')`: optionally post the new access token so other tabs skip their own refresh. Post `signed-out` on logout so every tab returns to sign-in (see discrepancy D4).
- **SESSION-10** · Must · `integration.md` § Session. Token holder (get/set/subscribe) in `@/shared/api`; the session entity writes to it (shared can't import entities).
- **SESSION-11** · Must · `integration.md` § Session. `baseQuery.prepareHeaders` adds `Authorization: Bearer <token>` from the holder.
- **SESSION-12** · Must · `integration.md` § Session, `domain.md` § What to tell the user. Re-auth: only when status 401 **and** `error.code === 'UNAUTHORIZED'` → `refreshSession()`. A session → retry the request **once**. `'signed-out'` → clear the session, go to sign-in with "Your session has ended. Please sign in again." `'unavailable'` → fail this request as a network error and stay signed in. Never refresh on `INVALID_CREDENTIALS` / `INVALID_REFRESH_TOKEN`.
- **SESSION-13** · Must · `integration.md` § Session, `api.md` § Sessions. Proactive refresh at the access token's `exp` − 60 s. Read `exp`; never hard-code 15 minutes.
- **SESSION-14** · Must · `integration.md` § Session. On app start, call `refreshSession()` **once per tab** and show a full-page loader until it answers (on `/login` and `/register`, the loader holds only the form's place: the logo, the title and the brand panel render at once, on the server too). A session → signed in, with the decoded user. `'signed-out'` → sign-in page. `'unavailable'` → "Can't reach Relay" with a **Retry** button (not the sign-in page).
- **SESSION-15** · Must · `integration.md` § Session. Next 16 `proxy.ts` **may** redirect to `/login` when the `relay_rt` cookie is absent (avoids a flash). It must **never** call the API or refresh. Never refresh in a Server Component or during render.
- **SESSION-16** · Must · `integration.md` § Session, `screens.md` § Account. Sign-out sequence: `/api/session/logout` → drop the access token → `api.util.resetApiState()` → disconnect the socket → broadcast `signed-out` → go to `/login`. The UI label is "Sign out (all devices)", with an explanation that it signs out every device.
- **SESSION-17** · Must · `integration.md` § Session. A `429` (or `503`) from the handlers means "try again shortly", **never** "signed out".
- **SESSION-18** · Must · `api.md` § Sessions, `screens.md` § Account. User model: after login, the full `User` (with `createdAt`). After a reload or refresh, only `{ id, email, role }` from the token. The role refreshes on every refresh.
- **SESSION-19** · Must · `integration.md` § Session. `navigator.locks` needs a secure context (`http://localhost` or HTTPS). The plan must define the behaviour when it's absent (e.g. dev over a LAN IP) (derived).
- **SESSION-20** · Must · `integration.md` § Session. Edge cases the spec must handle: two simultaneous refreshes with one token → one `401 INVALID_REFRESH_TOKEN` (the Web Lock prevents it); a refresh answer lost mid-flight (tab closed) → that session is gone, the next start-up gives signed-out.
- **SESSION-21** · Must · `api.md` § Sessions. After logout, the old access token stays valid for up to 15 min. The client must drop it itself (SESSION-16). A connected socket outlives logout until disconnected (RT-13).

## AUTH: sign-in, register, sign-out UI (build step 1)

- **AUTH-01** · Must · `screens.md` § Sign in, `api.md` § Sessions. `/login` form: email (trimmed + lowercased before sending), password (≥8 chars in the form). Submit to `/api/session/login`, never straight to the API.
- **AUTH-02** · Must · `screens.md` § Sign in. After sign-in, go to the page the user was sent away from, or `/`. The return path must be a same-origin relative path (open-redirect guard; derived).
- **AUTH-03** · Must · `domain.md` § What to tell the user, `api.md` § Sessions. `INVALID_CREDENTIALS` → "Email or password is incorrect." Never reveal which one.
- **AUTH-04** · Must · `screens.md` § Sign in, `api.md` § Rate limits and 429, `domain.md` § What to tell the user. Sign-in limit of 10/min per address → `429 TOO_MANY_REQUESTS` + `Retry-After`: show "Too many requests — try again in {N} s." and disable the button for N s.
- **AUTH-05** · Must · `screens.md` § Sign in, `integration.md` § Session, `api.md` § Sessions. `/register`: the browser calls API `POST /auth/register` **directly** (no handler), with the email trimmed and lowercased and the password ≥8. On `201`, sign in automatically through `/api/session/login`, then go on as after sign-in.
- **AUTH-06** · Must · `domain.md` § What to tell the user. `409 EMAIL_ALREADY_REGISTERED` → "An account with this email already exists. Sign in instead?" with a link to `/login`.
- **AUTH-07** · Must · `screens.md` § Sign in, `api.md` § Rate limits and 429. Register limit of 5/hour per address → wait copy + button disabled for `Retry-After`.
- **AUTH-08** · Must · `api.md` § The envelope, `X-VAL-01`. `VALIDATION_FAILED` details mapped under the email/password fields.
- **AUTH-09** · Must (derived) · `integration.md` § Session, `domain.md` § What to tell the user. Handler `503` or no answer on sign-in → "Can't reach Relay. Check your connection." Register succeeded but the auto sign-in failed (e.g. a 429) → stay on `/login` with the email prefilled and the message shown.
- **AUTH-10** · Must · `domain.md` § What to tell the user. After a forced sign-out (refresh gave `'signed-out'`), `/login` shows "Your session has ended. Please sign in again."
- **AUTH-11** · Optional (derived). A signed-in user opening `/login` or `/register` is sent to `/`.
- **AUTH-12** · Must · `screens.md` § Build order, `integration.md` § Session. Sign-out entry points: the user menu (SHELL-03) and the account page (ACCT-02), both labelled "Sign out (all devices)".

## SHELL: app shell, nav, connection badge, user menu (build step 1)

- **SHELL-01** · Must · `screens.md` § Build order. Signed-in layout with navigation: Overview `/`, Jobs `/jobs`, New import `/imports/new`, Failed jobs `/failed`, Products `/products`, Settings (`/settings`, `/settings/api-keys`). Optional entries: Playground `/playground` (only in a build with `NEXT_PUBLIC_TEST_JOB_TYPES=true`; without it the entry is hidden and the route is a 404), Imports `/imports`, Admin `/admin/api-keys` (SHELL-04).
- **SHELL-02** · Must · `integration.md` § Realtime. A connection badge in the header: **Live** (connected) / **Reconnecting…** / **Offline**. It needs the socket (RT-01), see discrepancy D7. Settled in `docs/specs/realtime.md` § Connection states → the badge (U9a): `idle` and `connecting` show nothing, `live` → Live, `reconnecting` → Reconnecting…, `offline` (the browser offline, or 30 s without a connection) → Offline.
- **SHELL-03** · Must · `screens.md` § Build order, § Account. User menu: email (and role), a link to Account, and "Sign out (all devices)" (SESSION-16).
- **SHELL-04** · Must (when ADMIN is built) · `domain.md` § API keys and roles, `screens.md` § Optional. Admin navigation is shown only when `user.role === 'ADMIN'`.
- **SHELL-05** · Must · `integration.md` § Session. Start-up gate UI: a full-page loader until the first `refreshSession()` answers (on `/login` and `/register`, in the form's place only), and a "Can't reach Relay" full page with Retry on `'unavailable'` (SESSION-14).
- **SHELL-06** · Must · `docs/STRUCTURE.md` § The `app` layer, `integration.md` § Realtime. Providers in `src/app/providers`: Redux, Nuqs, ErrorBoundary, ModalProvider, Toaster, the session start-up and the one socket per tab.
- **SHELL-07** · Must · `docs/pages/README.md` § Template › Access, `integration.md` § Session. A signed-out visitor to any dashboard route is sent to `/login` (with the return path, AUTH-02): by `proxy.ts` when the cookie is absent, and by the client start-up refresh otherwise.
- **SHELL-08** · Optional · `relay/README.md` § Task 0. App title in `app/layout.tsx` (cleanup).

## RT: socket, cache merge, refetch on reconnect (build step 2)

- **RT-01** · Must · `integration.md` § Realtime. **One socket per tab**, opened after sign-in from a provider in `src/app`: `io(`${NEXT_PUBLIC_API_URL}/events`)`, connecting straight to the API (no Next rewrite), `withCredentials` off, default path and transports.
- **RT-02** · Must · `integration.md` § Realtime. `auth` passed as a **function**: `cb({ token: getAccessToken() })`, without `Bearer`, so every reconnect sends the current token.
- **RT-03** · Must · `integration.md` § Realtime. On `connect_error` with `message === 'unauthorized'`: `refreshSession()`. `'signed-out'` → `signOut()`. `'unavailable'` → `socket.connect()` after the backoff: 5 s, doubling to 60 s, reset only by a connection that stayed up 10 s; at most one refresh per 15 s (`docs/specs/realtime.md` § `connect_error`). A session → `socket.connect()`. Other errors (including a CORS origin missing from `CORS_ORIGINS`): socket.io keeps retrying, and the badge shows Reconnecting…/Offline.
- **RT-04** · Must · `integration.md` § Realtime, `relay/README.md` § Rules that hold everywhere. After **every** `connect` (the first and each reconnect), refetch what's on screen (invalidate the tags of active queries), because events sent while disconnected are lost.
- **RT-05** · Must · `integration.md` § Realtime. `applyJobEvent`: ignore the event when the cached job's `updatedAt` is newer (events can arrive out of order).
- **RT-06** · Must · `integration.md` § Realtime. Merge with absent = null: `result ?? null`, `error ?? null`, `progress ?? null`, `cancelRequested ?? false`. A retry clears `error` by leaving it out.
- **RT-07** · Must · `integration.md` § Realtime. Patch `getJob(id)` with `api.util.updateQueryData`.
- **RT-08** · Must · `integration.md` § Realtime. In cached **list** pages (jobs lists, dead letters, overview recent activity), patch in place only when the status **didn't** change. When it did, invalidate the lists instead (batched), since a status-filtered or dead-letter list may gain or lose the job.
- **RT-09** · Must · `integration.md` § Realtime. When the event moves the job's times (an attempt starts, the status turns final, a final job is retried or ends again), or lands while the job's first read is out, refetch that job: the event has no `startedAt`, `finishedAt` or `modelUsage` (see discrepancy D9 on scope).
- **RT-10** · Must · `integration.md` § Realtime. An unknown job (not in the cache: new, or a pipeline batch) → invalidate the job lists, batched. **Never** `GET` each unknown job.
- **RT-11** · Must · `integration.md` § Realtime, `screens.md` § Pipeline. While a pipeline on screen is `RUNNING`, refetch it on **any** `job.updated`, batched to at most once a second. Stop once it's final.
- **RT-12** · Must · `integration.md` § Realtime, `screens.md` § Products. On any `SUCCEEDED` event, refetch the products list if it's on screen, batched. When the cache knows the job's `type`, skip `MOCK` and `CHARGE`.
- **RT-13** · Must · `integration.md` § Session, § Realtime. Disconnect the socket on sign-out (the server won't).
- **RT-14** · Must · `integration.md` § Realtime. Don't poll single jobs to make up for missed events. The one exception is bounded: the re-read of this tab's own unfinished product jobs that Products' settling makes on connect and before planning, after its job-list read, for the jobs that list didn't show (`product-actions.md` § Rules).
- **RT-15** · Must · `integration.md` § Realtime. A bulk retry fires one event per re-driven job, and a pipeline fires hundreds: every refetch triggered by events goes through the batcher, which invalidates each tag at most once per window (ADR 0003; a debounce would never fire while a pipeline runs).
- **RT-16** · Must · `integration.md` § Realtime. The event has no `type`, `pipelineId` or `modelUsage`. There are no pipeline or product events. Nothing is emitted or joined from the client.
- **RT-17** · Must (derived) · `integration.md` § Realtime. The socket exists only while signed in, and is re-created after a new sign-in in the same tab.

## JOBS: jobs list `/jobs` (build step 2)

- **JOBS-01** · Must · `screens.md` § Jobs, `api.md` § `GET /jobs`. `GET /jobs` with at most **one** `status` and **one** `type` filter, held in the URL via nuqs, plus "Load more" (`nextCursor`). Newest first. No total ("never write 'showing 20 of N'").
  - **API:** `GET /jobs?status=&type=&limit=&cursor=`.
  - **Errors/edge:** an invalid URL value is dropped (X-URL-01); a changed filter resets the cursor; query error → X-STATE-01 / X-ERR-04.
- **JOBS-02** · Must · `screens.md` § Jobs. Columns: type (label), status badge (with **Retrying** and **Stopping…** variants), progress, attempts ("n of m"), created (relative), and a pipeline link when `pipelineId` is set.
- **JOBS-03** · Must (derived) · `screens.md` § Job details. Each row links to `/jobs/[id]`.
- **JOBS-04** · Must · `screens.md` § Jobs, `integration.md` § Realtime. Live: `job.updated` patches rows in place (same status). A status change or a new or unknown job invalidates the list, batched (RT-08, RT-10).
- **JOBS-05** · Must · `api.md` § Jobs, `domain.md` § Statuses. Filter options: status ∈ the 5 statuses, shown with their UI names (Waiting, Running, Done, Failed, Cancelled; "Retrying" can't be filtered); type ∈ the job types, with labels: the 4 product types, plus `MOCK` and `CHARGE` only in a build with `NEXT_PUBLIC_TEST_JOB_TYPES=true` (the API takes them only with `TEST_JOB_TYPES=true`; `relay/README.md` § Run both locally).
- **JOBS-06** · Must (derived copy). Empty states: no jobs at all → a prompt to start an import (`/imports/new`); none match the filters → a "no jobs match" message with a clear-filters action.
- **JOBS-07** · Must · `screens.md` § Jobs, `api.md` § `GET /jobs`. Known limitations: no date filter, no multi-status filter, no filter by pipeline, no total.

## JOB: job details `/jobs/[id]` + actions (build step 2; spec `job-actions.md`)

- **JOB-01** · Must · `screens.md` § Job details, `api.md` § `GET /jobs/:id`. `GET /jobs/:id`: status, progress, the result by type, the error and what it means, payload, attempts as "n of m", timestamps, AI cost (`modelUsage`) when not zero, and `correlationId` shown as **"Reference"**.
- **JOB-02** · Must · `domain.md` § Job types, `api.md` § Jobs. Result by type: `import.csv` rows / imported / invalid, plus up to 10 `invalidSamples` (`line` counts the header as line 1, `domain.md` § The CSV the import reads); `ai.enrich` enriched / failed / already done (`alreadyReady`), with `superseded` and `notFound` skus; `image.process` processed / failed / already done / without image, plus skus not found; `pipeline.finalize` nothing of its own (link to the pipeline); `MOCK` steps + `sleptMs`; `CHARGE` charged amount + reference, and `deduplicated: true` shown as the exactly-once proof.
- **JOB-03** · Must · `domain.md` § Why it failed. The error with its meaning: `TERMINAL_FAILURE` "Retrying can't fix it" (`reason==='IMPORT_MOSTLY_INVALID'` → probably the wrong file), `ATTEMPTS_EXHAUSTED` "every attempt failed on something temporary, retry later", `DELIVERY_ABANDONED` "workers kept dying; part may be done". `error.message` is shown as is. A `QUEUED` + `ATTEMPT_FAILED` job shows "Attempt {n} failed: {message}" (`error.attempt` is absent on `DELIVERY_ABANDONED`).
- **JOB-04** · Must · `domain.md` § Statuses. Timestamps: created, latest start (`startedAt` is the **latest** start), finished. "Took" = `finishedAt − startedAt` of the last attempt only.
- **JOB-05** · Must · `screens.md` § Job details, `domain.md` § Job types, § Retrying a failed job, `relay/README.md` § Run both locally. AI cost and tokens shown only when not zero, labelled an estimate, with no model name. `modelUsage` survives a retry.
- **JOB-06** · Must · `domain.md` § Cancelling, `api.md` § `POST /jobs/:id/cancel`. **Cancel**: shown when `status ∈ {QUEUED, RUNNING}`, `!cancelRequested`, `!effectCommitted` (a CHARGE past its effect can't be cancelled, DC12) and `type !== 'pipeline.finalize'`. A pipeline's import (`import.csv` with a `pipelineId`) has no Cancel on job details (U13, `docs/specs/job-actions.md`). While `cancelRequested` and not final, show **Stopping…** instead.
  - **API:** `POST /jobs/:id/cancel` → 202 with the job: `CANCELLED` (not started yet, or already cancelled: idempotent), `RUNNING`+`cancelRequested` (stops at the next safe point), or `QUEUED`+`cancelRequested` (a `CHARGE` whose effect is committed: it ends `SUCCEEDED`). Use the returned job.
  - **Edge:** types without a safe point (a running `ai.enrich`, `CHARGE`, a one-step `MOCK`) show Stopping…, then Done.
- **JOB-07** · Must · `api.md` § `POST /jobs/:id/cancel`, `domain.md` § What to tell the user. Cancel errors: `409 JOB_ALREADY_FINISHED` → "This job has already finished." + refetch; `409 JOB_NOT_CANCELLABLE` → "This step can't be cancelled."; `404 JOB_NOT_FOUND` → the not-found state.
- **JOB-08** · Must · `api.md` § `POST /jobs/:id/retry`, `domain.md` § Retrying a failed job. **Retry**: only for `DEAD_LETTERED`. `POST /jobs/:id/retry` → 202 Job `QUEUED`, `attempts: 0`, with error, result, progress, `startedAt` and `finishedAt` cleared (`modelUsage` kept). Use the returned job. No `Idempotency-Key`.
- **JOB-09** · Must · `domain.md` § Retrying a failed job, § Why it failed, `screens.md` § Job details. **Start over** (`POST /jobs/:id/retry?from=start`) only for dead-lettered `import.csv` jobs, as a secondary action. It's the fix for "The file was replaced after this import began; retry with ?from=start …". (Confirming before discarding the import's progress is derived and optional.)
- **JOB-10** · Must · `api.md` § `POST /jobs/:id/retry`, § Rate limits and 429, `domain.md` § What to tell the user. Retry errors: `409 JOB_NOT_DEAD_LETTERED` → "Only failed jobs can be retried." + refetch; `429 TOO_MANY_UNFINISHED_JOBS` → `error.message`, no timer; `429 TOO_MANY_REQUESTS` (60/min) → wait copy.
- **JOB-11** · Must · `api.md` § `GET /jobs/:id/error-report`, `integration.md` § The import's error report, `domain.md` § What to tell the user. **Download error report**: shown only when `type==='import.csv'`, `status==='SUCCEEDED'` and `result.invalid > 0`. On click, `GET /jobs/:id/error-report` → `window.location.assign(url)` (never `fetch` it). `404 ERROR_REPORT_NOT_FOUND` → "The error report has expired (they're kept 7 days)." An `IMPORT_MOSTLY_INVALID` dead letter has no report, so there's no button.
- **JOB-12** · Must · `screens.md` § Job details. Each action button is disabled while its request runs.
- **JOB-13** · Must · `screens.md` § Job details. A link to its pipeline when `pipelineId` is set.
- **JOB-14** · Must · `domain.md` § What to tell the user, `api.md` § `GET /jobs/:id`, § Base URL and paths. `404 JOB_NOT_FOUND` (also another account's job) or a non-UUID id → "This job doesn't exist, or isn't yours."
- **JOB-15** · Must · `integration.md` § Realtime. Live: `job.updated` patches this job (RT-07); a start, an end or a retry → refetch (RT-09); reconnect → refetch (RT-04).
- **JOB-16** · Must · `domain.md` § Statuses. A cancelled job keeps its last progress ("stopped at 3 200 rows"). An old `ATTEMPT_FAILED` error on a `CANCELLED` job isn't shown as a failure.
- **JOB-17** · Must · `screens.md` § Job details, `domain.md` § Statuses. Known limitations: no attempts timeline and no logs. Show only the latest error and the latest start → finish.
- **JOB-18** · Optional (copy) · `domain.md` § Retrying a failed job, `api.md` § `GET /pipelines/:id`. Retrying a batch of a finished pipeline updates the products but not the pipeline's status or summary. Say so.
- **JOB-19** · Must (derived) · `domain.md` § Pipelines, `screens.md` § Pipeline. Retrying the import of a `FAILED` pipeline imports rows but starts no batches. Warn on that Retry and point to "Start a new import" (D10, settled).
- **JOB-20** · Must · `screens.md` § Job details, `api.md` § Jobs. The payload is shown readably per type (MOCK/CHARGE parameters, the import `key`, the skus list of a batch, the `pipelineId` of finalize).

## IMPORT: new import + upload `/imports/new` (build step 3; spec `csv-import.md`)

- **IMPORT-01** · Must · `screens.md` § New import. Drop or pick one `.csv` file (keyboard-accessible, X-A11Y-01).
- **IMPORT-02** · Must · `integration.md` § Uploading a CSV, `domain.md` § The CSV the import reads. Browser checks **before any slip is requested**: the name ends in `.csv`; size is 1 byte to 50 MB; the header row, the first line with content, **split on commas** with CSV quoting (BOM stripped, cells trimmed, case-insensitive) contains `sku`, `name`, `price`, `currency`. A semicolon-separated file is refused with an explanation (the API reads commas only). A `"` the API's parser refuses (inside a cell that doesn't start with one, or text after a closing quote), in a complete row within the part of the file the browser reads, is refused naming its line and column (derived: the API fails the whole import on it, after the slip is spent). The copy is derived.
- **IMPORT-03** · Must · `screens.md` § New import, `integration.md` § Uploading a CSV. Preview the first 10 rows, parsed in the browser (standard CSV quoting). Read only the start of the file, not all 50 MB (derived).
- **IMPORT-04** · Must · `screens.md` § New import. Choice: **Import and enrich** (`POST /pipelines`) or **Import only** (`POST /jobs`, `type: 'import.csv'`).
- **IMPORT-05** · Must · `screens.md` § New import, `integration.md` § Uploading a CSV. Start = slip → S3 → submit. One `Idempotency-Key`, made at the Start click, covers the submit and its retries.
- **IMPORT-06** · Must · `integration.md` § Uploading a CSV, `api.md` § `POST /uploads`. Request the slip (`POST /uploads`, no body) **right before** uploading: it's valid 60 s, measured to the start of the upload. Every slip counts against 20 per rolling 24 h, used or not.
- **IMPORT-07** · Must · `integration.md` § Uploading a CSV. Upload to `slip.url` (S3), **not** through `baseQuery`: a multipart POST with every `slip.fields` entry first and `file` last, no headers at all, no extra fields (no `Content-Type`, no `acl`). Use `XMLHttpRequest` for progress.
- **IMPORT-08** · Must · `screens.md` § New import, `integration.md` § Uploading a CSV. Upload progress bar via `xhr.upload.onprogress`.
- **IMPORT-09** · Must · `integration.md` § Uploading a CSV. S3 answers in XML when not `204`: `EntityTooLarge` → the file is too big; `AccessDenied` → the slip expired, get a new one (it costs another slip). If `fetch`/XHR throws with no status (a bucket CORS problem), the file may be stored, but the app can't tell: show a clear failure. The spec must define the copy and whether to offer a retry.
- **IMPORT-10** · Must · `integration.md` § Uploading a CSV, `api.md` § `POST /jobs`, § `POST /pipelines`. Only after S3 answers `204`, submit `POST /pipelines { key }` or `POST /jobs { type:'import.csv', payload:{ key } }` with the key from the slip, then go to `/pipelines/[id]` or `/jobs/[id]`.
- **IMPORT-11** · Must · `api.md` § `Idempotency-Key`. A submit that times out or fails on the network is retried with the **same** key and body, without re-uploading. `replayed: true` = success.
- **IMPORT-12** · Must · `api.md` § `POST /jobs`, § `POST /pipelines`, `domain.md` § What to tell the user. Submit errors: `422 UPLOAD_NOT_FOUND` → "The upload didn't finish, or has expired. Please choose the file again."; `429 TOO_MANY_RUNNING_PIPELINES` → "A pipeline is already running. Wait for it to finish." + link if known; `429 TOO_MANY_UNFINISHED_JOBS` (3 unfinished imports) → `error.message`; `422 IDEMPOTENCY_KEY_REUSED` → generic + new key; `400 VALIDATION_FAILED` (`"key: expected a key from POST /uploads"`) / `IDEMPOTENCY_KEY_*` → "Something went wrong. Reference: {requestId}"; `TOO_MANY_REQUESTS` (60/min) → wait copy.
- **IMPORT-13** · Must · `api.md` § `POST /uploads`, `domain.md` § What to tell the user. Slip errors: `429 TOO_MANY_UPLOADS` (no `Retry-After`) → "You've reached today's upload limit (20 in 24 hours)."; `429 TOO_MANY_REQUESTS` (10/min) → wait copy.
- **IMPORT-14** · Must · `screens.md` § New import. If a pipeline is already running, say so **before** the upload when you know it, and link to it. Only "Import and enrich" is blocked; "Import only" isn't (derived). Detect it the way OVER-01 does: settled as the M1 workaround in `docs/specs/csv-import.md` § Choose.
- **IMPORT-15** · Must · `screens.md` § New import, `domain.md` § The CSV the import reads, `relay/README.md` § Run both locally. Offer a sample CSV download with the exact header `sku,name,price,currency,description,imageUrl` and **public-internet** image links (not localhost).
- **IMPORT-16** · Optional · `screens.md` § New import, `integration.md` § Uploading a CSV. Column mapping in the browser: upload `new Blob([newHeader, file.slice(headerBytes)])`, where `headerBytes` is the original header's length in **bytes**, including the BOM and the line ending.
- **IMPORT-17** · Must · `screens.md` § New import. Known limitations: no API-side column mapping, no separate AI or images switch (only the two choices), no API-side preview.
- **IMPORT-18** · Must (derived) · `api.md` § `Idempotency-Key`. Start is disabled from the click until navigation or failure (no double start). Leaving the page mid-flow asks for confirmation (`beforeunload`, L22; `docs/specs/csv-import.md` § Start: one click, one key).
- **IMPORT-19** · Should (derived) · `domain.md` § The CSV the import reads. Explain the CSV rules on the page: required columns, price format (`19.99`, no thousands separators), 3-letter currency, image links that are public `http(s)` on port 80/443, up to 50 MB, re-import updates by sku and never deletes, 5 000-product store cap (extra rows count as invalid).
- **IMPORT-20** · Must (process) · `relay/README.md` § Run both locally, `integration.md` § Uploading a CSV. If the S3 bucket's CORS rule isn't set yet, build the upload anyway and tell the user.

## PIPE: pipeline page `/pipelines/[id]` (build step 3; spec `pipeline.md`)

- **PIPE-01** · Must · `screens.md` § Pipeline. `GET /pipelines/:id` plus `GET /jobs/{importJobId}`.
- **PIPE-02** · Must · `screens.md` § Pipeline, `domain.md` § Its stages. Four stages, **Import → (AI enrichment ∥ Images) → Summary**, each with its status and progress.
- **PIPE-03** · Must · `screens.md` § Pipeline, `domain.md` § Its stages. Import stage: while running, an indeterminate bar with "{processed} rows read" (no total). When done, imported / invalid, sample bad rows (≤10, line + reason), and the error report download (JOB-11 rules). A failed import shows the error meaning (JOB-03; e.g. `IMPORT_MOSTLY_INVALID`, missing columns).
- **PIPE-04** · Must · `screens.md` § Pipeline, `domain.md` § Its stages, `api.md` § Pipelines. Batch stages come from `pipeline.jobs['ai.enrich']` / `['image.process']`: total = sum of the counts; done = SUCCEEDED + DEAD_LETTERED + CANCELLED; failed = DEAD_LETTERED + CANCELLED; running = RUNNING; a missing key counts as 0. Copy: "12 of 50 batches done, 1 failed". Progress is per batch, not per product. Photos first: while image batches run, AI enrichment has no total yet and reads "{done} batches done so far" (`docs/specs/pipeline.md` § Photos first).
- **PIPE-05** · Must · `domain.md` § Its stages. Before the import fans out, the keys are absent → the stage shows as waiting for the import. Import succeeded and a key still absent → the stage had nothing to do ("No products needed images"; the AI equivalent is derived). Photos first: AI enrichment instead waits for images while image batches run, and reads Not started when an image batch failed and no AI batch came (`docs/specs/pipeline.md` § Photos first).
- **PIPE-06** · Must · `screens.md` § Pipeline, `domain.md` § Its stages, `api.md` § Pipelines, § `GET /pipelines/:id`. Summary once final: `summary.import` (null if the import didn't succeed), `enrich` and `images` batches / failedBatches / counts, plus the final status (**Completed**, **Completed with errors**, **Failed**). The summary counts products only from batches that succeeded.
- **PIPE-07** · Must · `screens.md` § Pipeline, `domain.md` § Pipelines. On **Failed**, offer "Start a new import" (→ `/imports/new`), not a retry of its import.
- **PIPE-08** · Must · `screens.md` § Pipeline, `integration.md` § Realtime. Live: while `RUNNING`, refetch the pipeline (batched, at most once a second) on any `job.updated`; the import job follows its own events (RT-07/RT-09); reconnect → refetch both.
- **PIPE-09** · Must · `screens.md` § Pipeline. **Failed batches** (workaround): `GET /jobs/dead-letters?type=ai.enrich` and `?type=image.process`, keeping items whose `pipelineId` matches, each with **Retry** (JOB-08/JOB-10 errors). Label it "Failed batches"; fine for a handful. Paging and when to fetch are settled in `docs/specs/pipeline.md` § Failed batches (U11).
- **PIPE-10** · Must · `screens.md` § Pipeline. **AI cost** (workaround): only once final, page `GET /jobs?type=ai.enrich&limit=100` (newest first) until past the pipeline's `createdAt`, summing `modelUsage.estimatedCostUsd` where `pipelineId` matches. At most 301 batches. Labelled an estimate, no model name.
- **PIPE-11** · Must · `screens.md` § Pipeline, `domain.md` § Its stages. If `pipeline.jobs['pipeline.finalize']?.DEAD_LETTERED`, show "The summary step failed — Retry". Find the job in `GET /jobs/dead-letters?type=pipeline.finalize` by `pipelineId` and retry it with `POST /jobs/:id/retry`. The pipeline stays `RUNNING` and blocks new ones until then.
- **PIPE-12** · Must · `domain.md` § What to tell the user, `api.md` § `GET /pipelines/:id`. `404 PIPELINE_NOT_FOUND` (also another account's) or a non-UUID id → the not-found state ("This pipeline doesn't exist, or isn't yours.", D6).
- **PIPE-13** · Must · `screens.md` § Pipeline, `api.md` § `GET /pipelines/:id`, `domain.md` § Cancelling. Known limitations: no list of the pipeline's jobs, no product-level progress, no pipeline cancel (don't offer one), no pipeline event (the page refetches on every job event).
- **PIPE-14** · Must · `domain.md` § Retrying a failed job, `api.md` § `GET /pipelines/:id`. A batch retried after the pipeline finished doesn't change its status or summary. Say so near "Failed batches".
- **PIPE-15** · Must · `domain.md` § Per-account limits. A retried batch counts against its cap. Retrying more than 10 AI batches at once hits `TOO_MANY_UNFINISHED_JOBS`: show `error.message` per row.
- **PIPE-16** · Optional (derived). Header: created / finished time, and Reference (`correlationId`).

## FAIL: failed jobs + redrive `/failed` (build step 4; spec `dead-letter-redrive.md`)

- **FAIL-01** · Must · `screens.md` § Failed jobs, `api.md` § `GET /jobs/dead-letters`. `GET /jobs/dead-letters` with **type**, **reason** (`errorCode`) and **date-range** (`deadLetteredFrom`/`deadLetteredTo`) filters held in the URL. Oldest dead first. "Load more".
- **FAIL-02** · Must · `screens.md` § Failed jobs, `domain.md` § Why it failed. Grouped by reason as three tabs or sections: **Can't be fixed by retrying** (`TERMINAL_FAILURE`), **Gave up after retries** (`ATTEMPTS_EXHAUSTED`), **Workers lost it** (`DELIVERY_ABANDONED`).
- **FAIL-03** · Must · `screens.md` § Failed jobs, `api.md` § Changed since this guide was written (2026-12-22). Counts per tab come from one `GET /jobs/dead-letters/counts` with the list's `type`, `deadLetteredFrom` and `deadLetteredTo` (never `errorCode`, which Relay refuses) → `byErrorCode`, read again when those filters change and when the dead letters change, on the 300-a-minute baseline. **Never** count with dry runs of `POST /jobs/retry`: they spend the re-drive's 10 a minute. Until the API offered the route (relay-api #42), the counts were three dry runs taken once on open, and ignored the type and dates.
- **FAIL-04** · Must · `api.md` § `GET /jobs/dead-letters`. Date range: ISO instants **with an offset**, `from < to` (validated in the UI), window `[from, to)` on `finishedAt`. Encode `+` as `%2B` (URLSearchParams).
- **FAIL-05** · Must · `screens.md` § Failed jobs, `api.md` § `POST /jobs/:id/retry`. **Retry** per row (`POST /jobs/:id/retry`), with the JOB-10 error handling.
- **FAIL-06** · Optional · `api.md` § `POST /jobs/retry`, `domain.md` § Retrying a failed job. **Start over** per row for `import.csv` (there's no bulk start over).
- **FAIL-07** · Must · `screens.md` § Failed jobs, `domain.md` § Retrying a failed job, `api.md` § `POST /jobs/retry`. **Retry all**, with the current filters:
  1. On the Retry all click, read the counts afresh and fix `deadLetteredTo` at the earlier of the filter's own end and their `settledBefore` (`docs/specs/dead-letter-redrive.md` § Decisions; before 2026-12-22, 10 s before the browser's now).
  2. Count that window with `GET /jobs/dead-letters/counts` (the first read serves when the filter's own end is the fixed one), and show "Retry {count} failed jobs?" from its `byErrorCode` for the tab's reason. Nothing is POSTed before the confirm. Until 2026-12-22 this was a dry run of `POST /jobs/retry`, which spent one of its 10 a minute on every opening of the dialog.
  3. Loop `POST /jobs/retry` with the same filters, the same fixed `deadLetteredTo` included, while `remaining > 0` **and** the last call's `redriven > 0`.
- **FAIL-08** · Must · `domain.md` § Retrying a failed job, `api.md` § `POST /jobs/retry`. `redriven: 0` with `remaining > 0` means the caps are full: stop and say "{remaining} more can be retried once running jobs finish." (no 429 here).
- **FAIL-09** · Must · `api.md` § `POST /jobs/retry`. At least one of `type`, `errorCode`, `deadLetteredFrom`, `deadLetteredTo` is required, or `400 "At least one filter is required"`. "Retry all" must always send one (the tab's `errorCode` does).
- **FAIL-10** · Must · `api.md` § `POST /jobs/retry`. `limit` (1–1000, default 500) is a JSON number. The dashboard sends no `dryRun` (FAIL-07).
- **FAIL-11** · Must · `api.md` § Rate limits and 429, `X-429-01`. `TOO_MANY_REQUESTS` during the counts or the loop → wait copy. Settled (`docs/specs/dead-letter-redrive.md`): the loop never resumes on its own; it stops, and **Resume**, enabled once `Retry-After` has passed, carries it on with the same filter and counts nothing again.
- **FAIL-12** · Must · `integration.md` § Realtime. Live: status changes (a re-driven job leaves the list) invalidate the dead-letter list and the counts, batched.
- **FAIL-13** · Must (derived) · `domain.md` § Why it failed. Row content: type, the reason in plain words + `error.message`, attempts, when it failed (relative `finishedAt`), a pipeline link if any, and a link to job details.
- **FAIL-14** · Must (derived). Empty state when there are no failed jobs, per tab and overall.
- **FAIL-15** · Must (derived) · `domain.md` § Retrying a failed job. While the bulk loop runs: progress ("Retried {n} so far"), controls disabled, and a final result message.
- **FAIL-16** · Must (derived) · `api.md` § `POST /jobs/retry`, `docs/specs/dead-letter-redrive.md` § Decisions. If the user's filter already has a `deadLetteredTo`, the fixed one is the earlier of that and the `settledBefore` of the counts read on the Retry all click.
- **FAIL-17** · Must · `api.md` § `POST /jobs/retry`, `domain.md` § Per-account limits. A bulk re-drive always **resumes**. Retried pipeline batches count against their caps.

## PROD: products `/products` (build step 5)

- **PROD-01** · Must · `screens.md` § Products, `api.md` § `GET /products`. `GET /products` (sku A→Z) with "Load more". No other query parameters exist but `q` (since 2026-12-15: PROD-12) and the filters (since 2026-12-18: PROD-16).
- **PROD-02** · Must · `screens.md` § Products. Columns: thumbnail, sku, name, price, category badge + tags, image status and enrichment status, each with its failure reason.
- **PROD-03** · Must · `domain.md` § Products. Price = `priceCents / 100` through `Intl.NumberFormat(locale, { style:'currency', currency })`.
- **PROD-04** · Must · `domain.md` § Products. Image: `null` (no image link) → "No image link", with an empty placeholder, dashed and unfilled, that reads "No image link in the import"; `PENDING` → a filled placeholder reading "Image not processed yet", the status "Processing" while a pipeline runs, "Not processed" otherwise; `READY` → `thumb` in the list (`medium`/`large` in a detail view); `FAILED` → a broken-image placeholder with `error` as its tooltip ("Image failed" without one).
- **PROD-05** · Must · `domain.md` § Products. Enrichment: `PENDING` → "Not enriched yet"; `READY` → category badge + tag chips (possibly none); `FAILED` → "Couldn't enrich" with `error`.
- **PROD-06** · Must · `domain.md` § Products, `api.md` § Products. The 12 fixed categories get display labels in **one config map**.
- **PROD-07** · Must · `domain.md` § Products, `api.md` § Products. **Never** render `imageUrl` (the seller's raw link) as an image. Use `image.*` only.
- **PROD-08** · Must · `integration.md` § Product images. A plain `<img>` (or `next/image` with `unoptimized`) in a fixed square box with `object-fit: contain`. No `remotePatterns` optimisation.
- **PROD-09** · Must · `integration.md` § Product images. Signed links are valid 1 h and differ on each fetch. Keep a product's existing links while they're valid, so a refetch doesn't reload every thumbnail. On an image load error, refetch the page **once**.
- **PROD-10** · Must · `screens.md` § Products. Empty state: "No products yet — import your first CSV", linking to `/imports/new`.
- **PROD-11** · Must · `screens.md` § Products, `integration.md` § Realtime. Live: refetch (batched) when an import, image or AI job succeeds (RT-12).
- **PROD-12** · Must · `screens.md` § Products, `api.md` § Changed since this guide was written (2026-12-15). Search the whole catalogue with `?q=` (sku or name), debounced, with the same `q` on every "Load more", and show `total` ("1,240 products", or "12 match"). Known limitations: no filter by tag (PROD-16 covers price, enrichment state and category), no sort. **Never** page through all 5 000 automatically. Until the API offered `q` and `total`, this asked for a labelled filter of the loaded rows instead.
- **PROD-13** · Optional (derived) · `api.md` § `GET /products`, `domain.md` § Products. A product detail view (modal, using the list row; there's no single-product route) showing `medium`/`large` and the description.
- **PROD-14** · Must · `domain.md` § Products. Explain that `FAILED` images or enrichments are retried only by the next pipeline (or batch) that names the product, and that `PENDING` can mean out of date after a re-import.
- **PROD-15** · Must (derived) · `domain.md` § Products. "Processing" vs "Not processed" needs to know whether a pipeline is running (the OVER-01 lookup, or the pipeline cache).
- **PROD-16** · Must · `screens.md` § Products, `api.md` § Changed since this guide was written (2026-12-18). Filter the whole catalogue by price (`priceMin`, `priceMax` in cents, typed in the main unit with at most two decimals, 0–9 999 999.99, min ≤ max), enrichment state (`enrichment`) and category (`category`), and-ed with `q` and kept in the URL; an unknown or invalid value is never sent. Several values repeat the parameter, never a comma list. Never offer a category beside PENDING or FAILED: it matches nothing. Show "N match" with any filter, and a no-match state with one action that clears the filters and the search. Known limitations: a price range applies in each product's own currency (no currency control); no filter by tag, attribute or image status.
- **PROD-17** · Must · `screens.md` § Products. Select products in the list: a checkbox per row named after its SKU, and a header box that ticks or clears every loaded row and reads mixed when only some are. Ticking never opens the product. While one or more is ticked, a bar with the count, the actions and **Clear selection** stays in view at the bottom of the screen without moving the rows or covering the last of them, and the count is read out. Load more keeps the selection; another search or filter empties it.
- **PROD-18** · Must · `screens.md` § Products, `api.md` § `POST /jobs`. **Enrich with AI** for the selection: `ai.enrich` jobs of at most 20 SKUs, sent one at a time, each with its own Idempotency-Key, at most 10 a press. Confirm first with the count and the AI products left this month (`GET /billing`); send only what the allowance covers and say plainly that the rest would come back as "Couldn't enrich". Already-enriched products are skipped. On a refusal (`TOO_MANY_UNFINISHED_JOBS`, `TOO_MANY_REQUESTS`, no answer), stop, say what started and what didn't, keep the unsent selected, and never retry on a timer; a resend after a lost answer replays with the same key, the whole batch only, and its products go in no other job meanwhile; a replay that finds its job ended is sent again under a new key. Nothing is sent until `GET /billing` has answered since the dialog opened (on failure: the error with Retry). At most 10 a press means 10 less this tab's own unfinished AI jobs and the lost-answer AI batches that press doesn't send again. Products whose job from this tab hasn't ended are skipped, and count against the allowance left until a billing read that started 10 s after the job's first `RUNNING` event, or after it ended. A lost-answer batch is settled against `GET /jobs?type=` by its `idempotencyKey` (`product-actions.md` § Rules). Both actions wait while an import runs. What the tab keeps is cleared on a sign-out or another account's session, and kept across an expiry the same account signs back into.
- **PROD-19** · Must · `screens.md` § Products. **Process images** for the selection: `image.process` jobs of at most 50 SKUs, with PROD-18's sending, keys and failure rules, at most 50 a press less this tab's own unfinished image jobs and unreplayed lost-answer image batches, without a confirmation. Products with no image link or a made image are skipped and said so. The outcome links to the Jobs page filtered by the type.
- **PROD-20** · Must · `screens.md` § Products, `api.md` § Changed since this guide was written (2026-12-21). **Export CSV** downloads `GET /products/export` with the list's own search and filters (the last valid ones, never a price still being typed), without `limit` or `cursor`, so the file holds every product the list matches, not only the loaded rows.
- **PROD-21** · Must · `integration.md` § The products export. The file comes through the base query (Bearer token, refresh on `401`, the shared error mapping), is read whole and saved from an object URL with a `<a download>` click, then revoked. Its name is `Content-Disposition`'s, or `products-YYYY-MM-DD.csv` in UTC when that can't be read. A body cut off after `200` saves nothing and says the export stopped before its end.
- **PROD-22** · Must · `api.md` § Rate limits and 429 (`GET /products/export`, 10 a minute). While the file is on its way the button reads "Exporting…", busy, and a second press asks nothing; a `429` with a wait counts it down beside the button, which can't be pressed until it ends and is never retried on a timer; other errors show the shared copy with the reference; it can't be pressed, with the reason beside it, while the list shows no products.

## KEYS: API keys `/settings/api-keys` (build step 6; spec `api-keys.md`)

- **KEYS-01** · Must · `screens.md` § API keys, `api.md` § API keys, `domain.md` § API keys and roles. `GET /api-keys` (a plain array, newest first, revoked keys included): name, `prefix` shown as `relay_AbC123…`, scopes, created, last used (relative, "never" when null), revoked.
- **KEYS-02** · Must · `screens.md` § API keys, `api.md` § API keys. **New key** form: name (trimmed, 1–100) + scopes `read`/`write` (at least one) → `POST /api-keys` → 201 `ApiKey & { key }`.
- **KEYS-03** · Must · `domain.md` § API keys and roles, `screens.md` § API keys. Show the secret (`relay_…`, 49 chars) **once**, in a dialog with **Copy** and "You won't see this key again." Never store it: the mutation runs untracked, so the RTK state never holds the result, and the dialog drops it on close (derived); keep it out of logs and toasts.
- **KEYS-04** · Must · `domain.md` § API keys and roles, `screens.md` § API keys. "New key" is disabled at the plan's limit of active keys (1 on Free, 5 on Pro; a key a downgrade switched off doesn't count), with "Revoke a key to create a new one."
- **KEYS-05** · Must · `screens.md` § API keys, `domain.md` § API keys and roles, § What to tell the user, `api.md` § API keys. **Revoke** after a confirmation (irreversible; the key stops working on the very next request). `POST /api-keys/:id/revoke` → 200 (revoking twice is safe). `404 API_KEY_NOT_FOUND` → "This key no longer exists." + refetch the list.
- **KEYS-06** · Must · `screens.md` § API keys, `api.md` § API keys. A "Using your key" block: `Authorization: Bearer relay_…`; `read` allows the GETs of jobs, pipelines and products; `write` allows the POSTs of jobs, pipelines and uploads; neither works on auth, api-keys, admin or the socket. Link to the API's `/docs`.
- **KEYS-07** · Must · `screens.md` § API keys, `domain.md` § What to tell the user, `api.md` § API keys. `403 API_KEYS_DISABLED` on create → "API keys are turned off on this server." Keep showing the list (listing and revoking still work).
- **KEYS-08** · Must · `domain.md` § What to tell the user, `api.md` § Rate limits and 429. `429 TOO_MANY_API_KEYS` (cap) → `error.message`, which names the plan and its limit; `429 TOO_MANY_REQUESTS` (10 an hour) → wait copy.
- **KEYS-09** · Must · `X-VAL-01`. `VALIDATION_FAILED` mapped under name and scopes.
- **KEYS-10** · Must (derived). Empty state when there are no keys yet. A clipboard failure falls back to selecting the text.
- **KEYS-11** · Must · `api.md` § API keys. Rotation, explained in the UI: while the plan has room, create the new key, move the scripts, then revoke the old one; at the plan's key limit, revoke the old key first, then create the new one, as no key can be made past the limit.

## ACCT: account `/settings` (build step 6)

- **ACCT-01** · Must · `screens.md` § Account, `api.md` § Sessions. Email and role from the session. `createdAt` only when known (right after a sign-in); otherwise leave it out.
- **ACCT-02** · Must · `screens.md` § Account, `integration.md` § Session. **Sign out (all devices)**, explaining that it ends every session (SESSION-16).
- **ACCT-03** · Must · `screens.md` § Account. Known limitations: no password change or reset, no email change, no account deletion. Leave them out of the UI.
- **ACCT-04** · Must · `api.md` § Sessions, § Admin. A role changed in the database shows after the next refresh or sign-in.

## OVER: overview `/` (build step 7)

- **OVER-01** · Must · `screens.md` § Overview. **Current pipeline**: the newest `import.csv` job with a `pipelineId`, from `GET /jobs?type=import.csv&limit=5`, then `GET /pipelines/:id` → the latest pipeline on the relay track (the PIPE-02..05 derivation, reused) while it runs or for 7 days after it finished, linking to the pipeline page.
- **OVER-02** · Must · `screens.md` § Overview. **Recent activity**: `GET /jobs?limit=20`, kept live by the socket (RT-08/RT-10).
- **OVER-03** · Must · `screens.md` § Overview, `api.md` § Changed since this guide was written (2026-12-22). **Failed jobs**: `GET /jobs/dead-letters/counts` with no filter → `total`, exact, linking to `/failed`. Until 2026-12-22, `GET /jobs/dead-letters?limit=100` → the item count, or "100+" when `nextCursor` was set.
- **OVER-04** · Must · `screens.md` § Overview. **Figures strip**: products in the store and AI products this month against the plan (`GET /billing`), jobs running now (`GET /jobs?status=RUNNING&limit=100`, "100+" past it) and failed jobs (OVER-03), each a link to its page; New import in the page header.
- **OVER-05** · Must · `screens.md` § Overview, `relay/README.md` § Notes on the stack. **Never** show or fake: jobs in the last 24 h, success rate, average duration, AI spend, a throughput chart, queue depth. No empty cards, no chart library.
- **OVER-06** · Must · `integration.md` § Realtime. Live: the latest pipeline refetches while `RUNNING` (RT-11); the failed count follows dead-letter list invalidations; reconnect refetches all.
- **OVER-07** · Must (derived). Empty states: no pipeline yet → a prompt to start an import; no activity yet; zero failed jobs.

## PLAY: playground `/playground` (build step 8, optional)

- **PLAY-01** · Optional · `screens.md` § Optional, `api.md` § `POST /jobs`. Submit `MOCK` (`durationMs` 0–60000 default 10, `steps` 1–100 default 1, `failureRate` 0–1 default 0) and `CHARGE` (`amountCents` an integer > 0, `reference` 1–200 chars, `delayMs` 0–60000 default 0), optional `maxAttempts` 1–20 (default 5), via `POST /jobs` with an `Idempotency-Key` per click. `payload` is required (`{}` for MOCK). The page and its nav entry exist only in a build with `NEXT_PUBLIC_TEST_JOB_TYPES=true`: without it `/playground` is a 404 and the menu hides it, because the API takes MOCK and CHARGE only with `TEST_JOB_TYPES=true`.
- **PLAY-02** · Optional · `domain.md` § Job types, § The product in one page. Demonstrate retries, progress, cancel and exactly-once: link to the job's details, and highlight `deduplicated: true` on a CHARGE. Only in a build with the flag (PLAY-01).
- **PLAY-03** · Optional · `domain.md` § Per-account limits, `api.md` § Rate limits and 429. MOCK and CHARGE have no cap; the rate limit is 60/min → wait copy. Only in a build with the flag (PLAY-01).

## HIST: import history `/imports` (build step 8, optional)

- **HIST-01** · Optional · `screens.md` § Optional. `GET /jobs?type=import.csv` (one page of 20); for each with a `pipelineId`, `GET /pipelines/:id` (N+1). Standalone imports link to their job.
- **HIST-02** · Optional · `screens.md` § Optional, § Missing from the API. Note the gap (no `GET /pipelines`). "Load more" is manual only, to stay within budget.

## ADMIN: admin API keys `/admin/api-keys` (build step 8, optional)

- **ADMIN-01** · Optional · `screens.md` § Optional, `domain.md` § API keys and roles, § What to tell the user. Only for `user.role === 'ADMIN'` (the nav is hidden otherwise). `403 FORBIDDEN` → "You don't have access to this page."
- **ADMIN-02** · Optional · `api.md` § Admin. `GET /admin/api-keys?email=&status=active|revoked&limit=&cursor=` → `Page<ApiKey & { owner }>`, newest first. `email` is an exact, whole, valid address. Leave out unused filters.
- **ADMIN-03** · Optional · `api.md` § Admin. `POST /admin/api-keys/revoke { email?, dryRun? }` → `{ matched, revoked }`. Dry run first to show the matched count.
- **ADMIN-04** · Optional (Must if built) · `screens.md` § Optional, `api.md` § Admin. A bulk revoke **without an email** revokes **every account's** keys: confirm it with a typed phrase.
- **ADMIN-05** · Optional · `api.md` § Rate limits and 429, § Admin. Revoke is limited to 10/min (wait copy). The route isn't in the OpenAPI document, so the types are hand-written.

---

## SPEC: specs to write (`docs/specs/<flow>.md`)

Every spec follows the template (`docs/specs/README.md` § Template): Summary · Actors & permissions ·
Preconditions · Flow (Mermaid when it branches) · States & transitions · Rules & invariants (with
**Never:** lines) · Failure & edge cases (case / behaviour / exact copy) · Security & privacy ·
Implementation (pages, slices, API linked to `docs/relay/api.md`) · Open questions. Specs cover
failure at **every step**: timeouts, repeats (double submit, back button, refresh, two tabs).
They link to `docs/relay/` rather than restating the API (`docs/specs/README.md` § Writing a spec), are written before or alongside the code, and are linked from every page
doc the flow touches.

- **SPEC-01 `session.md`** · Must · `screens.md` § Sign in, `integration.md` § Session (write it **before** building). Covers sign-in, start-up refresh, refresh across tabs, sign-out of every device: SESSION-01..21, AUTH-01..12, SHELL-05/07, RT-03/13. Must include: the three handlers and their status mapping; cookie attributes; the Origin check; the Web Lock + in-flight promise; the BroadcastChannel; proactive refresh; the 401→refresh→retry-once rule and the codes that never refresh; the 429/503 = "try again shortly" rule; `proxy.ts` limits; the sign-out sequence; register → auto sign-in; return-path handling. Invariants: the refresh token is never readable by JS; never two refreshes of one token; never refresh in a server component, proxy or render. Edge cases: two tabs at start-up, a lost refresh answer, a logout with an expired access token, an API outage at start-up, no `navigator.locks`, a role change.
- **SPEC-02 `job-actions.md`** · Must · `screens.md` § Job details. Cancel and retry: which state allows which (the domain.md §2 status table and transitions), what each 202 answer means (CANCELLED / RUNNING+cancelRequested / QUEUED+cancelRequested for a committed CHARGE), Stopping… for types without a safe point, Retry vs Start over (import only), the error report download, using the returned job, and every 409/404/429 with copy: JOB-06..12, JOB-18/19. Invariant: never show Cancel on `pipeline.finalize` or a final job; never show Retry on a non-dead-lettered job.
- **SPEC-03 `csv-import.md`** · Must · `screens.md` § New import. Checks, upload, slip expiry, submit, every failure on the way: IMPORT-01..20. Must cover the order "check → slip → S3 → submit"; the 60 s slip; the 20/day slip budget (never spend one on a refused file); the S3 XML errors; a CORS failure with an unknown outcome; the Idempotency-Key lifecycle (make at click, reuse on retry, new key after REUSED); `replayed`; UPLOAD_NOT_FOUND; the running-pipeline pre-check; leaving mid-upload; double click; the optional header rewrite. Invariants: a single click never starts two jobs or pipelines; never upload through the API or the `baseQuery`; never request a slip before the checks pass.
- **SPEC-04 `pipeline.md`** · Must · `screens.md` § Pipeline. Stages, how each is derived, what live updates do: PIPE-01..16, RT-11, OVER-01 (the track on the overview). Must cover the stage derivation table, the absent-key semantics, the final statuses, FAILED → new import, the summary-step-failed recovery, the failed-batches and AI-cost workarounds (their limits), debounced refetch while RUNNING and stopping when final, reconnect refetch.
- **SPEC-05 `dead-letter-redrive.md`** · Must · `screens.md` § Failed jobs. Single and bulk retry, the loop, the caps: FAIL-01..17, JOB-08/10. Must cover the counts (reads on the baseline limit, the confirm's included, never dry runs: the re-drive allows 10/min), the confirm copy, the fixed `deadLetteredTo`, the loop termination (`remaining > 0 && redriven > 0`), the caps-full copy, 429 mid-loop, the at-least-one-filter rule, resume-only for bulk, retried batches counting against caps, live list updates.
- **SPEC-06 `api-keys.md`** · Must · `screens.md` § API keys. The one-time secret, the plan's key limit, revocation: KEYS-01..11. Invariants: the secret is never stored, logged or re-shown; "New key" is never enabled at the plan's limit of active keys; revoke always asks for confirmation. Edge cases: `API_KEYS_DISABLED`, `TOO_MANY_API_KEYS`, 10/hour, revoke twice, a key revoked in another tab (a second revoke answers 200 with the first revoke's row), an unknown key (API_KEY_NOT_FOUND / list refetch).
- **SPEC-07 `realtime.md`** · Recommended (derived; it meets the "async/background work" criterion in `docs/specs/README.md` § When a flow needs a spec, but isn't named in screens.md). The socket lifecycle and `applyJobEvent` merge rules (RT-01..17). Settled: written as its own spec, `docs/specs/realtime.md`, with `docs/adr/0003-socket-as-cache-hint.md`.
- **SPEC-08 admin bulk revoke** · Optional (derived; an irreversible action meets the "sensitive" criterion in `docs/specs/README.md` § When a flow needs a spec). Needed only if ADMIN-03/04 is built: either its own spec or a section of `api-keys.md`.
- **SPEC-09 `product-actions.md`** · Must (derived; it spends the monthly AI allowance and can't be undone, the "sensitive" criterion in `docs/specs/README.md` § When a flow needs a spec). Selection, the batched sends, their keys and every refusal: PROD-17..19.

## PDOC: page docs to write (`docs/pages/<page>.md`)

Each follows `docs/pages/README.md` § Template: frontmatter (`routes`, `page` = the `_pages` slice name,
`status: real|partial|mock`) · Purpose · Access · User flows (Starts from / Goal / Steps / Result /
Next / Blocked when) · What's on the page · Fields, filters & statuses (a row for **every** field,
filter, toggle and status mentioned) · States & messages (Loading / Empty / Error / Success with
exact copy) · Known limitations · For developers (Code, Data, Spec link, Gotchas). Plain language
above "For developers": no code identifiers, API paths or status codes (`docs/pages/README.md` § Writing a page doc).
Add an Index row to `docs/pages/README.md` in the same change. A shipped page is `real`, or `partial`
only because something is left out (`docs/pages/README.md` (intro)). File names follow the `_pages`
slice (suggested names below).

| ID      | Doc (suggested)                                 | Routes               | Status expected | Spec links                       | Must cover                                                                                                         |
| ------- | ----------------------------------------------- | -------------------- | --------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| PDOC-01 | `login.md` (or one `auth.md` if a single slice) | `/login`             | real            | session                          | AUTH-01..04, 09, 10; return path; the "session ended" message                                                      |
| PDOC-02 | `register.md` (or in `auth.md`)                 | `/register`          | real            | session                          | AUTH-05..08; automatic sign-in afterwards                                                                          |
| PDOC-03 | `overview.md`                                   | `/`                  | partial         | pipeline                         | OVER-01..07; the shell (nav, connection badge, user menu, start-up loader / "Can't reach Relay") if no better home |
| PDOC-04 | `jobs.md`                                       | `/jobs`              | real            | —                                | JOBS-01..07                                                                                                        |
| PDOC-05 | `job-details.md`                                | `/jobs/[id]`         | real            | job-actions                      | JOB-01..20                                                                                                         |
| PDOC-06 | `new-import.md`                                 | `/imports/new`       | real            | csv-import                       | IMPORT-01..20                                                                                                      |
| PDOC-07 | `pipeline.md`                                   | `/pipelines/[id]`    | partial         | pipeline, job-actions            | PIPE-01..16                                                                                                        |
| PDOC-08 | `failed-jobs.md`                                | `/failed`            | real            | dead-letter-redrive, job-actions | FAIL-01..17                                                                                                        |
| PDOC-09 | `products.md`                                   | `/products`          | partial         | product-actions                  | PROD-01..22                                                                                                        |
| PDOC-10 | `api-keys.md`                                   | `/settings/api-keys` | real            | api-keys                         | KEYS-01..11                                                                                                        |
| PDOC-11 | `account.md`                                    | `/settings`          | partial         | session                          | ACCT-01..04                                                                                                        |
| PDOC-12 | `playground.md` (optional)                      | `/playground`        | real            | job-actions                      | PLAY-01..03                                                                                                        |
| PDOC-13 | `import-history.md` (optional)                  | `/imports`           | partial         | —                                | HIST-01..02                                                                                                        |
| PDOC-14 | `admin-api-keys.md` (optional)                  | `/admin/api-keys`    | real            | api-keys (or admin spec)         | ADMIN-01..05                                                                                                       |

The app shell (SHELL-*) has no route of its own. Per `docs/pages/README.md` § Writing a page doc, sub-screens
without a route go in a host page's doc. The plan must pick the host (overview, or a section
repeated in each page's Access).

---

## Known limitations each page doc must state

Plain language, from `screens.md` gaps and the API contract. "Required" = named in the docs;
"(derived)" = follows from the API but isn't named in screens.md.

- **Sign in / Register:** no password reset (`screens.md` § Account); emails: the API lower-cases them since 2026-12-07 (M6 closed), and the dashboard still trims and lower-cases them before sending (`api.md` § Sessions); attempts are limited (10 sign-ins a minute, 5 registrations an hour); once deployed, sign-in limits are shared by all users of the dashboard (`screens.md` § Missing from the API, `integration.md` § Deployment).
- **Overview:** no jobs-in-24-hours, success rate, average duration, AI spend, throughput chart or queue depth (`screens.md` § Overview); "current pipeline" looks only at the 5 newest imports (derived, `screens.md` § Overview).
- **Jobs:** no date filter, no several-statuses filter, no filter by pipeline (`screens.md` § Jobs); no total count (`screens.md` § Jobs).
- **Job details:** no attempts timeline, no logs; only the latest error and latest start → finish (`screens.md` § Job details, `domain.md` § Statuses); AI cost is an estimate, the model isn't named (`relay/README.md` § Run both locally); the error report is kept 7 days (`domain.md` § What to tell the user).
- **New import:** no column mapping on the server (an optional browser-side header rename, if built); no separate AI or images switch, only "Import and enrich" or "Import only" (`screens.md` § New import); 20 uploads per 24 hours, 50 MB per file (`domain.md` § Per-account limits); comma-separated only (`integration.md` § Uploading a CSV); images must be public internet links (`domain.md` § The CSV the import reads); a running pipeline blocks "Import and enrich" (`screens.md` § New import).
- **Pipeline:** no list of the pipeline's jobs (failed batches are found by scanning the failed jobs, fine for a handful), no product-level progress, no pipeline cancel, no pipeline live event, so the page refetches on every job event (`screens.md` § Pipeline); AI cost is computed only once the pipeline has finished, by scanning up to 301 batches, as an estimate (`screens.md` § Pipeline); retrying a batch afterwards doesn't change the pipeline's status or summary (`api.md` § `GET /pipelines/:id`).
- **Failed jobs:** tab counts lag live changes by the realtime batch window, a second or more (`docs/specs/realtime.md`); "Retry all" leaves out the jobs that failed in its last 8 s or so (`api.md` § `GET /jobs/dead-letters/counts`); "Retry all" resumes and can't start over (`api.md` § `POST /jobs/retry`); retries stop when the account's caps are full (`domain.md` § Retrying a failed job).
- **Products:** the search finds the sku and the name only; no filter by category, tag or status, no sort (`screens.md` § Products); no single-product page (derived, `api.md` § `GET /products`); image links expire after an hour on screen (`integration.md` § Product images); the export has Relay's columns only, 10 a minute (`api.md` § Changed since this guide was written, 2026-12-21).
- **API keys:** the dashboard can't know beforehand whether the server has keys turned off (`screens.md` § Missing from the API, `api.md` § API keys); as many active keys as the plan allows, 1 on Free and 5 on Pro (`domain.md` § Per-account limits).
- **Account:** no password change or reset, no email change, no account deletion; the sign-up date shows only right after signing in (`screens.md` § Account, § Missing from the API).
- **Import history (optional):** each import costs an extra request, as the list of pipelines doesn't line up with the imports, so it shows one page of 20 (`screens.md` § Optional).
- **Admin (optional):** email filter is an exact match, not a search (`api.md` § Admin).
- **Every page:** live updates are best-effort; the page refetches after reconnecting (`integration.md` § Realtime).

---

## `screens.md` "Missing from the API" → affected requirement IDs

| #   | Missing                                                     | Workaround in use                                      | Affects                                                                |
| --- | ----------------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------- |
| M1  | `GET /pipelines` list                                       | Closed 2026-12-15; history and lookup keep the N+1     | HIST-01, HIST-02, OVER-01, IMPORT-14, PROD-15                          |
| M2  | `pipelineId` filter on `GET /jobs` and `/jobs/dead-letters` | Scan dead letters / ai.enrich jobs by `pipelineId`     | PIPE-09, PIPE-10, PIPE-11, JOBS-07                                     |
| M3  | Statistics                                                  | Left out                                               | OVER-05 (and no chart library, `relay/README.md` § Notes on the stack) |
| M4  | Product search, filters, total                              | Closed: search, total 2026-12-15; filters 2026-12-18   | PROD-01, PROD-12, PROD-16                                              |
| M5  | Per-attempt history                                         | Latest error + latest start/finish                     | JOB-04, JOB-17                                                         |
| M6  | Lower-cased emails                                          | Closed 2026-12-07: the API lower-cases                 | AUTH-01, AUTH-05, ADMIN-02                                             |
| M7  | `GET /auth/me`, user in refresh answer                      | Decode the token payload in the refresh handler        | SESSION-03, SESSION-18, ACCT-01, ACCT-04, SHELL-03, SHELL-04           |
| M8  | Password change/reset, account deletion                     | Left out                                               | ACCT-03                                                                |
| M9  | Pipeline cancel, pipeline socket events                     | No cancel; refetch on every job event, batched         | PIPE-08, PIPE-13, RT-11, OVER-06                                       |
| M10 | Which AI model answered; whether API keys are on            | No model label; show `API_KEYS_DISABLED` when it comes | JOB-05, PIPE-10, X-FMT-01, KEYS-07                                     |
| M11 | Per-address limit that sees the real client behind Next     | None (tell the user)                                   | SESSION-02, SESSION-03, SESSION-17, AUTH-04, X-DEPLOY-02               |

Not in the table but stated elsewhere as API gaps: no date / multi-status filter on `GET /jobs`
(`api.md` § `GET /jobs`) → JOBS-07; no single-product route (`api.md` § `GET /products`) → PROD-13; no rate-limit headers
readable (`api.md` § Rate limits and 429) → X-429-03; no batch job ids in the pipeline view (`api.md` § `GET /pipelines/:id`)
→ PIPE-09/11; no upload preview on the API (`integration.md` § Uploading a CSV) → IMPORT-03.

---

## Build order (`screens.md` § Build order) with the requirements per step

| #   | Step                                                                               | Requirements                                                                                                                                                                    |
| --- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | Task 0, wire the template (`screens.md` § Build order, `relay/README.md` § Task 0) | T0-01..17; X-ENV-*, X-ERR-01..05 (helpers), X-VAL-01 helper, X-CACHE-01, X-STATE-02 decision                                                                                    |
| 1   | Sign in, register, sign out, the app shell (`screens.md` § Build order)            | SESSION-01..21, AUTH-01..12, SHELL-01..08, SPEC-01, PDOC-01/02 (+ shell host doc)                                                                                               |
| 2   | Jobs list and job details, with the socket (`screens.md` § Build order)            | RT-01..17, JOBS-01..07, JOB-01..20, X-BADGE-01, X-ATT-01, X-PROG-01, X-TIME-01, X-LIST-*, X-URL-01, SPEC-02 (+ SPEC-07 if chosen), PDOC-04/05; SHELL-02 badge becomes live here |
| 3   | New import → pipeline page (`screens.md` § Build order)                            | IMPORT-01..20, PIPE-01..16, X-IDEM-*, X-BADGE-02, SPEC-03, SPEC-04, PDOC-06/07                                                                                                  |
| 4   | Failed jobs: retry one, retry all (`screens.md` § Build order)                     | FAIL-01..17, SPEC-05, PDOC-08                                                                                                                                                   |
| 5   | Products (`screens.md` § Build order)                                              | PROD-01..15, X-FMT-01/02, PDOC-09                                                                                                                                               |
| 6   | API keys, account (`screens.md` § Build order)                                     | KEYS-01..11, ACCT-01..04, SPEC-06, PDOC-10/11                                                                                                                                   |
| 7   | Overview (`screens.md` § Build order)                                              | OVER-01..07, PDOC-03                                                                                                                                                            |
| 8   | Optional: playground, import history, admin keys (`screens.md` § Build order)      | PLAY-01..03, HIST-01..02, ADMIN-01..05, SPEC-08, PDOC-12..14                                                                                                                    |
| all | Every step                                                                         | X-ERR-_, X-429-_, X-STATE-_, X-A11Y-01, X-STYLE-01, X-FSD-_, X-PROC-_, X-TEST-01, X-DATA-_                                                                                      |

---

## Internal contradictions and ambiguities between the docs

All eleven were settled during the build; each ends with where. The plan's DC1–DC11 record the same
decisions.

- **D1 Query errors:** the template's `docs/PATTERNS.md` had query hooks toast `isError` in a `useEffect`. `relay/README.md` § Task 0 left "error state in the page, or a toast" as an open decision, and `domain.md` § What to tell the user requires an in-page not-found state. → T0-07 must decide, and PATTERNS.md then needs updating. **Settled (DC1, U2):** query errors show inline in the page, mutations toast; `docs/PATTERNS.md` § Errors: inline for queries, toasts for mutations says so.
- **D2 Jobs list live patching:** `screens.md` § Jobs says rows are patched in place. `integration.md` § Realtime says patch in place only when the status didn't change, and otherwise invalidate. → integration.md governs (RT-08). **Settled (DC2):** `docs/specs/realtime.md` § Cache rules R1–R9.
- **D3 Products refetch trigger:** `screens.md` § Products says "when an import, image or AI job succeeds". `integration.md` § Realtime says on **any** `SUCCEEDED` event, skipping MOCK/CHARGE only when the cached type is known, so uncached successes (e.g. `pipeline.finalize`) also trigger. → RT-12 follows integration.md. **Settled (DC3):** `docs/specs/realtime.md` § Tag contract.
- **D4 Signed-out broadcast:** `integration.md` § Session calls posting `signed-out` on a BroadcastChannel "Optionally". `integration.md` § Session lists "broadcast `signed-out`" as a required sign-out step. → SESSION-09 treats it as Must. **Settled (DC4):** required, in `docs/specs/session.md`.
- **D5 Idempotency-Key scope:** `relay/README.md` § Rules that hold everywhere says "every request that starts work" carries one. `api.md` § `Idempotency-Key` says only `POST /jobs` and `POST /pipelines` take it (retry and bulk retry start work but take none). → X-IDEM-01 follows api.md. **Settled (DC5).**
- **D6 Not-found copy:** `domain.md` § What to tell the user gives `PIPELINE_NOT_FOUND` the copy "This job doesn't exist, or isn't yours." → the pipeline page needs its own wording (e.g. "This pipeline…"); the user should confirm. **Settled (DC6, U9c):** "This pipeline doesn't exist, or isn't yours." (X-ERR-02).
- **D7 Build-order dependency:** `screens.md` § Build order puts the connection badge in step 1, but the socket only arrives in step 2 (`screens.md` § Build order). → build the badge in step 1 against a stub state, or move it to step 2. **Settled (DC7):** built in step 1 on the connection-status slice, silent while idle, live once the socket came in step 2.
- **D8 Bulk re-drive counts vs filters:** `screens.md` § Failed jobs says per-tab counts come from a dry run "with that errorCode", fetched once on open. But the list also has type and date filters in the URL (`screens.md` § Failed jobs): filtered counts would need refetching on every change, which the same lines forbid. → counts are per reason only and labelled so, or they refresh only on explicit action. **Settled (DC8, U12):** per reason, labelled, plus "Refresh counts" (`docs/specs/dead-letter-redrive.md`). **Superseded 2026-12-22:** `GET /jobs/dead-letters/counts` takes the type and dates on the baseline limit, so the counts follow the filters and the label is gone (FAIL-03).
- **D9 Refetch-on-final scope:** `integration.md` § Realtime says to refetch a job when its status turns final; the same section forbids GETting each unknown job and polling single jobs (300/min shared). Applied to jobs held only in list caches (hundreds of pipeline batches), this would spend the budget. → limit it to jobs with an active `getJob` subscription; lists are refreshed by the batched invalidation. **Settled (DC9, L13):** a final status invalidates `{Job,id}`, so only a mounted details query refetches.
- **D10 Retry of a FAILED pipeline's import:** `domain.md` § Statuses and `screens.md` § Job details allow Retry on any dead letter. `screens.md` § Pipeline and `domain.md` § Pipelines say a retried import of a FAILED pipeline starts no batches, so offer a new import instead. → job details should warn (JOB-19). **Settled (DC10, U13):** Retry warns, and the page offers a new import.
- **D11 Handler response shapes:** `integration.md` § Session says the login handler passes errors through as the API envelope but answers success as a bare `{ accessToken, user }`, and the `refreshSession` snippet (`integration.md` § Session) reads the bare object. The body of the refresh handler's own `401`/`429`/`503` answers isn't specified. → define it in `session.md` (an envelope for errors is the natural choice). **Settled (DC11, L6):** bare success, the Relay envelope for errors (`docs/specs/session.md`).
