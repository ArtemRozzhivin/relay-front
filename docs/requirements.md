# Relay dashboard: requirement catalog

The full list of requirements `IMPLEMENTATION_PLAN.md` has to cover. Each one has a stable ID. Every
requirement is sourced from the docs below and cited as `path:line`. Requirements the docs don't
state, inferred from them or from general practice, are marked **(derived)**.

**Sources** (paths relative to `relay-front/`):
`docs/relay/README.md`, `docs/relay/api.md`, `docs/relay/domain.md`, `docs/relay/integration.md`,
`docs/relay/screens.md`, `docs/pages/README.md`, `docs/specs/README.md`, `docs/PATTERNS.md`,
`docs/STRUCTURE.md`, `docs/SCRIPTS.md`, `CLAUDE.md`. For brevity, citations drop the `docs/relay/`
prefix for the five Relay files (`screens.md:46` = `docs/relay/screens.md:46`). `relay/README.md`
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

Existing code worth knowing (checked, read-only): `next` 16.3.0, `nuqs` ^2.8.9, `sonner`,
`react-hook-form`, `zod` ^4, `msw`, `vitest` in `package.json:35-98`.
`src/shared/lib/date/format-relative-time.ts:16` (`formatRelativeTime`),
`src/shared/lib/hooks/use-debounced-callback.ts`, `src/shared/lib/date/compare-date.ts:1` already exist.
`socket.io-client` is **not** installed. API routes in `../relay-api/src/**/**.controller.ts` match
api.md's route list one for one.

---

## T0: Task 0, wire the template to Relay (build step 0)

- **T0-01** · Must (blocking) · `relay/README.md:123-124`, `relay/README.md:46`. Port 3001: `dev`, `dev:https`, `start` scripts get `-p 3001`; the Playwright e2e base URL (`playwright.config.ts`); `docker-compose.yml` ports; README.
- **T0-02** · Must (blocking) · `relay/README.md:125-126`, `relay/README.md:59`. `.env.example` has `NEXT_PUBLIC_API_URL=http://localhost:3000` with a comment naming the Relay API.
- **T0-03** · Must (blocking) · `relay/README.md:127-130`, `api.md:63-77`, `api.md:137-139`. `src/shared/types/api-response.ts`: `ApiSuccessResponse<T> = { success: true; data: T; requestId: string }`, `ApiErrorResponse = { success: false; error: { code: string; message: string; details?: string[] }; requestId: string }`, `Page<T> = { items: T[]; nextCursor: string | null }`. No `message`/`meta`/`category`.
- **T0-04** · Must (blocking) · `relay/README.md:131-133`. `src/shared/api/api-error.ts`: read `requestId` from the top level (or the `X-Request-Id` header); drop `category`; `details: string[]`; add a helper that maps `VALIDATION_FAILED` details onto form fields (see X-VAL-01).
- **T0-05** · Must (blocking) · `relay/README.md:134-137`. Make the same corrections where the template teaches them: `.claude/skills/fsd/SKILL.md`, `plop/templates/entity/model/entity.ts.hbs` (`id: string`), the comment example in `src/shared/config/api-routes.ts` (no `/api/`, `id: string`).
- **T0-06** · Must · `relay/README.md:141-142`. `HTTP_STATUS_CODES` in `src/shared/config/http.ts` gets `202`, `413`, `422`, `503`.
- **T0-07** · Must · `relay/README.md:143-144`. Decide how a failed **query** shows (an in-page error state or a toast) and apply it the same way everywhere. Today query failures are silent; the network-error toast covers mutations only. See X-STATE-02 and the discrepancy with `docs/PATTERNS.md:93-94`.
- **T0-08** · Must · `relay/README.md:145-149`. Shared UI: add `Input` (the form templates reference it, but it's missing), Label, Textarea, Select, Checkbox, Table, Badge, Card, Tabs, Tooltip, DropdownMenu, Progress via `npx shadcn add …`, each moved into `src/shared/ui/<name>/`. Reuse the existing `Modal` for dialogs; don't add a second dialog.
- **T0-09** · Must · `relay/README.md:150`, `integration.md:192`. Add `socket.io-client@4.8.x` as a dependency, matching the server.
- **T0-10** · Must · `relay/README.md:150-153`. Status colour tokens in `src/app/styles/globals.css`: waiting, running, retrying, done, failed, cancelled, completed-with-errors. **Ask the user** before replacing the existing brand colours.
- **T0-11** · Optional (cleanup, own commit) · `relay/README.md:157-158`. `package.json` name `relay-front`; README (what this is, how to run beside the API); page title in `app/layout.tsx`.
- **T0-12** · Optional (cleanup) · `relay/README.md:159-161`. Remove template leftovers: `cypress/e2e/home.cy.ts` (fails today), Cypress `projectId` and example fixture, `src/shared/lib/validation/phone.ts` and its exports, unused packages (`cmdk`, `embla-carousel-react`, `input-otp`, `@types/qs`) unless a shadcn component needs them.
- **T0-13** · Optional (cleanup) · `relay/README.md:162-163`. Add the `// plop:reducer` marker to `src/app/store/root-reducer.ts`.
- **T0-14** · Optional (cleanup; Must before writing MSW tests) · `relay/README.md:164-165`. MSW handlers use the app's base URL (`${apiUrl}/jobs`) and return Relay's envelope.
- **T0-15** · Optional (cleanup) · `relay/README.md:166`. `.github/workflows/ci.yml` is commented out and on Node 20; the API uses Node 24.
- **T0-16** · Must (constraint) · `relay/README.md:166-168`. Leave the `Dockerfile` (which copies `.env` into the image) alone until hosting is decided, and don't rely on it.
- **T0-17** · Must · `relay/README.md:114-119`. Until T0-05 is done, where the fsd skill, the plop templates or the code disagree with `docs/relay/` about the API, `docs/relay/` wins.

---

## X: cross-cutting

### Transport and contract

- **X-ENV-01** · Must · `relay/README.md:95`, `api.md:31-39`, `docs/PATTERNS.md:603-623`. Base URL comes from `NEXT_PUBLIC_API_URL`. Paths have no `/api` and no version. Ids are UUID strings. Timestamps are ISO-8601 UTC. All paths go through `API_ROUTES` and all app routes through `ROUTING_PATH` (`SCREAMING_SNAKE_CASE`, dynamic routes as `(id: string) => …`, `as const`); never hard-code URLs. The app's own `/api/session/*` handlers are called with same-origin `fetch`, not `API_ROUTES`.
- **X-ENV-02** · Must · `relay/README.md:91`, `api.md:63-77`, `docs/PATTERNS.md:32-39`. Parse the envelope: success `{ success, data, requestId }`; failure `{ success:false, error:{ code, message, details? }, requestId }`. Unwrap `.data` in `transformResponse`. `204` (logout) has no body.
- **X-ENV-03** · Must · `api.md:41-53`. JSON bodies with `Content-Type: application/json`, under 60 000 bytes. Schemas are strict: never send an unknown key, in a body or a query. An empty query value (`?status=`) is a 400, so build query strings from defined values only. No cache-busters.
- **X-ENV-04** · Must · `api.md:55-61`. Send `Authorization: Bearer <accessToken>` (`Bearer` is case-sensitive) on every API route except `POST /auth/login`, `/auth/register` and `/auth/refresh`. **Never** send cookies or `credentials: 'include'` to the API.
- **X-DATA-01** · Must · `relay/README.md:107-108`, `integration.md:7-9`, `docs/STRUCTURE.md:35-36`. Client-side data fetching only: RTK Query in client components. Server Components, the request interceptor (`proxy.ts`) and render code never call the API with the user's token. The only server code that calls the API is the session route handlers (SESSION-02..04).
- **X-DATA-02** · Must · `api.md:16-20`, `api.md:324-325`, `docs/PATTERNS.md:195-218`. Hand-write the types in each entity's `model`, one file per endpoint operation plus a shared `<entity>.ts`; don't generate them from OpenAPI. Narrow job `payload`/`result` as a discriminated union on `type`.
- **X-DATA-03** · Must · `relay/README.md:174-175`. Use RTK Query (not TanStack Query), and its cache utilities for socket updates.
- **X-CACHE-01** · Must · `relay/README.md:180-181`, `docs/PATTERNS.md:29-31`. Register tag types `Job`, `Pipeline`, `Product`, `ApiKey` in `@/shared/api`, with `{ type, id }` tags for single items and `'LIST'` for lists.

### Errors

- **X-ERR-01** · Must · `relay/README.md:92-92`, `api.md:78-105`, `docs/PATTERNS.md:618-621`. Branch on `error.code`, never on the message or on the HTTP status alone.
- **X-ERR-02** · Must · `domain.md:318-346`. One central code → copy map. Prefer `error.message` where the table says so. Required copy:

  | `error.code`                                                                                                         | Copy / behaviour                                                                            |
  | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
  | `VALIDATION_FAILED`                                                                                                  | Each `details` entry under its field; otherwise "Some fields aren't valid."                 |
  | `INVALID_CREDENTIALS`                                                                                                | "Email or password is incorrect." (never say which)                                         |
  | `EMAIL_ALREADY_REGISTERED`                                                                                           | "An account with this email already exists. Sign in instead?"                               |
  | `UNAUTHORIZED`, `INVALID_REFRESH_TOKEN`                                                                              | Session layer handles them; if it gives up: "Your session has ended. Please sign in again." |
  | `TOO_MANY_REQUESTS`                                                                                                  | "Too many requests — try again in {Retry-After} s."                                         |
  | `TOO_MANY_UNFINISHED_JOBS`                                                                                           | `error.message` (names the type and its cap)                                                |
  | `TOO_MANY_RUNNING_PIPELINES`                                                                                         | "A pipeline is already running. Wait for it to finish." + link to it if known               |
  | `TOO_MANY_UPLOADS`                                                                                                   | "You've reached today's upload limit (20 in 24 hours)."                                     |
  | `TOO_MANY_API_KEYS`                                                                                                  | "Revoke your current key to create a new one."                                              |
  | `UPLOAD_NOT_FOUND`                                                                                                   | "The upload didn't finish, or has expired. Please choose the file again."                   |
  | `IDEMPOTENCY_KEY_REUSED`                                                                                             | "Something went wrong. Please try again." + make a new key                                  |
  | `JOB_ALREADY_FINISHED`                                                                                               | "This job has already finished." then refetch                                               |
  | `JOB_NOT_DEAD_LETTERED`                                                                                              | "Only failed jobs can be retried." then refetch                                             |
  | `JOB_NOT_CANCELLABLE`                                                                                                | "This step can't be cancelled."                                                             |
  | `JOB_NOT_FOUND`, `PIPELINE_NOT_FOUND`                                                                                | Not-found state on the page: "This job doesn't exist, or isn't yours."                      |
  | `API_KEY_NOT_FOUND`                                                                                                  | "This key no longer exists." then refetch the list                                          |
  | `ERROR_REPORT_NOT_FOUND`                                                                                             | "The error report has expired (they're kept 7 days)."                                       |
  | `API_KEYS_DISABLED`                                                                                                  | "API keys are turned off on this server."                                                   |
  | `FORBIDDEN`                                                                                                          | "You don't have access to this page."                                                       |
  | `IDEMPOTENCY_KEY_REQUIRED`, `IDEMPOTENCY_KEY_RESERVED`, `PAYLOAD_TOO_LARGE`, `UNSUPPORTED_MEDIA_TYPE`, `BAD_REQUEST` | "Something went wrong. Reference: {requestId}"                                              |
  | `INTERNAL_ERROR` / unknown (incl. `NOT_FOUND` route, `API_KEY_NOT_ALLOWED`, `API_KEY_SCOPE_MISSING`)                 | "Something went wrong. Reference: {requestId}"                                              |
  | network failure (no answer)                                                                                          | "Can't reach Relay. Check your connection." for queries too                                 |

- **X-ERR-03** · Must · `api.md:106-109`, `relay/README.md:92-92`. Show `requestId` as "Reference: …" in error states for anything unexpected. Read it from the body, or from the `X-Request-Id` header (CORS exposes it, `api.md:204-205`).
- **X-ERR-04** · Must · `domain.md:346`, `relay/README.md:143-144`. A network failure with no answer shows "Can't reach Relay. Check your connection." for **queries and mutations** alike.
- **X-ERR-05** · Optional · `api.md:107-109`. Optionally send your own `X-Request-Id` (≤128 chars of `[A-Za-z0-9_.:-]`). It comes back unchanged and is stored as the job's `correlationId`.

### Validation

- **X-VAL-01** · Must · `api.md:78-78`, `domain.md:325`, `docs/PATTERNS.md:461-465`, `relay/README.md:131-133`. Map `VALIDATION_FAILED`: split each `details` entry on the **first** `": "`. A known field path → `setError(field)`. No field part, or an unknown field (e.g. `"Unrecognized key…"`, `"Invalid UUID"`, `"At least one filter is required"`) → a form-level "Some fields aren't valid." (or the message). Replace the common Zod English defaults with our own copy. Dotted paths (`payload.skus`) map to nested form fields.
- **X-VAL-02** · Must · `docs/PATTERNS.md:452-468`, `api.md:241-243`. Forms use react-hook-form + Zod (`zodResolver`). The schema file exports schema, inferred type and defaults. The form hook owns the side effects and returns a narrow interface. Schemas mirror the API limits: email valid, password ≥8; key name 1–100 trimmed; scopes ≥1; MOCK/CHARGE ranges (PLAY-01).
- **X-VAL-03** · Must (derived) · `api.md:37-38`. A path id that isn't a UUID is `400 VALIDATION_FAILED "Invalid UUID"`. On `/jobs/[id]` and `/pipelines/[id]`, show the not-found state (not a generic error) for a non-UUID id; optionally skip the request.

### Idempotency

- **X-IDEM-01** · Must · `api.md:152-163`, `relay/README.md:96-97`, `relay/README.md:178-179`, `docs/PATTERNS.md:40-42`, `docs/PATTERNS.md:466-468`. `Idempotency-Key`: **only** on `POST /jobs` and `POST /pipelines` (nothing else takes it). Make one UUID per user intent at submit/click. Reuse it while that same request is retried (timeout, double click). Drop it on success. Hold it in the form hook. Never make a new one per fetch attempt.
- **X-IDEM-02** · Must · `api.md:159-160`, `api.md:526`. `replayed: true` (202) is success. A replay is answered as one even while caps are full.
- **X-IDEM-03** · Must · `api.md:161`, `domain.md:335`. `422 IDEMPOTENCY_KEY_REUSED` → "Something went wrong. Please try again." and make a **new** key.
- **X-IDEM-04** · Must · `api.md:162`. Never make a key starting `pipeline:` (`400 IDEMPOTENCY_KEY_RESERVED`). A missing or blank key → `400 IDEMPOTENCY_KEY_REQUIRED`, a client bug (generic + Reference).

### Rate limits and caps (429)

- **X-429-01** · Must · `api.md:167-169`, `domain.md:329`, `relay/README.md:103-104`. `429 TOO_MANY_REQUESTS` **with** `Retry-After` (seconds): show "Too many requests — try again in {N} s." and disable the action that hit it for N seconds. Never treat it as signed out.
- **X-429-02** · Must · `api.md:169`, `relay/README.md:103-104`, `domain.md:299-314`. `429` **without** `Retry-After` is a cap (`TOO_MANY_UNFINISHED_JOBS`, `TOO_MANY_RUNNING_PIPELINES`, `TOO_MANY_UPLOADS`, `TOO_MANY_API_KEYS`): show the copy / `error.message` and **never** retry on a timer.
- **X-429-03** · Must · `api.md:204-206`. Don't build a "requests left" meter. `X-RateLimit-*` can't be read by the browser.
- **X-429-04** · Must · `api.md:174-191`, `integration.md:238-239`. Respect the per-route budgets (300/min for all GETs etc., shared by every tab). Don't poll single jobs. Debounce list and pipeline refetches.

### Lists, URL state, UI states

- **X-LIST-01** · Must · `api.md:135-150`, `relay/README.md:105`. Cursor lists: `limit` 1–100 (default 20), `cursor` = previous `nextCursor`; the last page has `nextCursor: null`. "Load more" (or infinite scroll), **no** totals, page numbers or "showing 20 of N". Keep the same filters for the next page; a foreign cursor is a 400, so reset the cursor chain when filters change.
- **X-LIST-02** · Must · `api.md:149-150`, `api.md:650`. Orders: jobs newest first; dead letters **oldest dead first**; products sku A→Z; `GET /api-keys` a plain array, newest first.
- **X-LIST-03** · Must (derived) · `integration.md:219-224`. Loaded pages ("Load more" accumulated) must survive cache patches and refresh correctly on list invalidation: no duplicate or lost rows, and the user's place isn't reset. The plan must pick the RTK Query mechanism (infinite query, or `merge`/`serializeQueryArgs`).
- **X-URL-01** · Must · `screens.md:46`, `screens.md:113`, `docs/STRUCTURE.md:98`. Filters are URL state via `nuqs` (`/jobs`: status, type; `/failed`: type, errorCode, date range). Invalid or unknown URL values are dropped, never sent (the strict query would answer 400). (Dropping them is derived.)
- **X-STATE-01** · Must · `docs/pages/README.md:76-81`, `domain.md:339`. Every data view has Loading, Empty, Error (with Reference / network copy) and, where relevant, Not-found and Success states, with the exact copy written in the page doc.
- **X-STATE-02** · Must · `relay/README.md:143-144`, `docs/PATTERNS.md:93-95`. Query errors are surfaced consistently (the T0-07 decision); mutation errors use toasts or inline messages per the two-layer hook pattern.
- **X-STATE-03** · Must · `relay/README.md:88-90`, `screens.md:7-9`, `docs/pages/README.md:11`. No mocked or invented data or endpoints in shipped screens. What's missing is left out and listed in the page doc's "Known limitations". If a gap blocks a screen, stop and tell the user.
- **X-STATE-04** · Must · `screens.md:59-61`. Disable an action button while its request runs. After a mutation that returns the resource, use the answer (update the cache from it).

### Display conventions

- **X-BADGE-01** · Must · `domain.md:70-83`, `domain.md:131-132`, `screens.md:48-49`, `relay/README.md:150-153`. Job status badge: `QUEUED` → **Waiting**; `QUEUED` + `error.code==='ATTEMPT_FAILED'` → **Retrying** ("Attempt {n} failed: {error.message}"); `RUNNING` → **Running** (with progress; while the `ATTEMPT_FAILED` error persists, "Attempt {attempts} of {maxAttempts}"); `SUCCEEDED` → **Done**; `DEAD_LETTERED` → **Failed**; `CANCELLED` → **Cancelled**; `cancelRequested && !final` → **Stopping…**. Decide by `status`, never by `error` being set (a CANCELLED job may carry an old `ATTEMPT_FAILED`). Colours from the T0-10 tokens; label text always present.
- **X-BADGE-02** · Must · `domain.md:231-236`, `screens.md:92`. Pipeline status badge: Running / **Completed** / **Completed with errors** / **Failed**.
- **X-ATT-01** · Must · `domain.md:80-82`, `api.md:289`, `screens.md:56`. Attempts shown as "n of m" with `n = min(attempts, maxAttempts)`.
- **X-PROG-01** · Must · `domain.md:167-178`. Progress: `null` → no bar (before the first report); with `total` → determinate `processed/total`; without `total` (`import.csv`) → indeterminate bar + "{processed} rows read" (moves per 500-row batch); `ai.enrich` → `null`, then a big jump. A re-drive wipes progress.
- **X-TIME-01** · Must · `api.md:39`, `screens.md:49`, `domain.md:295`, `domain.md:85-86`. Relative time for list timestamps ("created 3 minutes ago") and `lastUsedAt` ("used 3 minutes ago" / "never"). "Took" = `finishedAt − startedAt` of the last attempt only. Reuse `formatRelativeTime`. (Absolute time on hover is derived.)
- **X-FMT-01** · Must · `domain.md:265`, `domain.md:184`, `relay/README.md:61-65`. Money via `Intl.NumberFormat(locale,{style:'currency',currency})`; price = `priceCents/100`. AI cost (`modelUsage.estimatedCostUsd`) in USD, labelled an estimate, **never naming the model**.
- **X-FMT-02** · Must (derived) · `domain.md:182-184`, `domain.md:279-281`. One config map for job type display labels (import.csv, ai.enrich, image.process, pipeline.finalize, MOCK, CHARGE) and one for the 12 categories (see PROD-06).
- **X-A11Y-01** · Must (derived; **the docs have no a11y rules**). Status, connection and progress are never colour-only (text label). The connection badge and live status changes are announced politely (`aria-live`). Progress bars expose `aria-valuenow`/`max`, or an indeterminate state. Dialogs (Modal) trap and restore focus. The file drop zone works by keyboard (a file input fallback). Form errors are linked via `aria-describedby`. Tabs and DropdownMenu are keyboard-operable (shadcn/Radix). Icon-only buttons have labels.
- **X-STYLE-01** · Must · `CLAUDE.md` (Styling), `docs/PATTERNS.md:659-668`. Tokens only (no raw hex or arbitrary values, no inline `style=`); `Text`/`H1–H6`; `cn()` + `cva()` for variants.

### Code organisation and process

- **X-FSD-01** · Must · `CLAUDE.md` (Architecture), `docs/STRUCTURE.md:5-62`. FSD layers with downward-only imports; segments exactly `ui/api/model/lib/config`; a barrel per slice; `@x` for entity cross-imports; repo-root `/app` route files thin, delegating to `@/_pages/<slice>`. Scaffold with `npx plop <generator> <args>` headlessly; don't hand-create slices.
- **X-FSD-02** · Must · `docs/PATTERNS.md:172-191`. Two-layer rule: `api/<entity>.ts` RTK declarations only; `model/use-<action>.ts` hooks own toasts and side effects and return narrow shapes. Mappers are pure, in `lib/map-*.ts`.
- **X-FSD-03** · Must · `docs/STRUCTURE.md:117`, `CLAUDE.md` (RSC). Files using hooks are `'use client'`; client hooks live in `@/shared/lib/hooks`, not the server-imported `@/shared/lib` barrel.
- **X-PROC-01** · Must · `CLAUDE.md` (Task Completion). Every task ends with `npm run type-check`, `npm run lint`, `npm run lint:fsd`, `npm run test` passing.
- **X-PROC-02** · Must · `CLAUDE.md` (Project Docs), `screens.md:11-12`, `docs/pages/README.md:22-31`. Every page ships with `docs/pages/<page>.md` and an Index row in `docs/pages/README.md`, in the same change (see PDOC-*).
- **X-PROC-03** · Must · `screens.md:11-12`, `docs/specs/README.md:5`, `integration.md:139-140`. Flows marked **spec** get `docs/specs/<flow>.md`, written before or alongside the code (see SPEC-*).
- **X-PROC-04** · Must · `relay/README.md:86-87`, `api.md:11-14`, `CLAUDE.md` (Relay guide). Where the API answers differently from `docs/relay/`, the API wins: correct `docs/relay/` in the same change and tell the user.
- **X-PROC-05** · Must · `CLAUDE.md` (Commits & PRs). Conventional Commits. Never push or open a PR without explicit go-ahead.
- **X-PROC-06** · Must · `~/.claude/CLAUDE.md` (global docs rules). TSDoc on non-obvious exports. "Why" comments for locking, debounce and magic values. A new env var goes into `.env.example`; new scripts, ports and setup steps go into the README. An architectural decision with trade-offs gets `docs/adr/NNNN-*.md` (candidates: the session BFF route handlers + Web Lock, the socket→RTK cache merge, URL state via nuqs). A changed convention or command → update `CLAUDE.md`.
- **X-TEST-01** · Must (derived; the docs only say `npm run test` must pass). Unit-test the pure logic: the details→field splitter, the error-code→copy map, the job status→badge mapping, the pipeline stage derivation, `applyJobEvent` merge rules (newer `updatedAt`, absent=null), the CSV header check, the header-rewrite byte math, the bulk re-drive loop termination. MSW handlers return Relay's envelope (T0-14).
- **X-DEPLOY-01** · Must · `integration.md:327-327`, `integration.md:341-343`, `integration.md:348`, `integration.md:96-97`. No Next rewrite or proxy to work around CORS (the socket and the S3 upload can't go through it). `NEXT_PUBLIC_API_URL` is set before `next build`. The deployed dashboard is HTTPS-only (Web Locks, `Secure` cookie, no mixed content).
- **X-DEPLOY-02** · Must (communication) · `integration.md:62-68`, `integration.md:344-347`, `screens.md:197`. Tell the user that, once deployed, every sign-in and refresh through the handlers shares one address (10 sign-ins / 60 refreshes per minute for everyone). Tell them `CORS_ORIGINS` and the prod bucket CORS rule must be set (`integration.md:327-335`).

---

## SESSION: tokens, refresh, cross-tab, route handlers (build step 1; spec `session.md`)

- **SESSION-01** · Must · `integration.md:34-36`, `relay/README.md:98-100`. The access token lives **in memory only**. The refresh token lives only in the httpOnly cookie that only the app's route handlers read. Never put either in localStorage, Redux-persist, or a JS-readable cookie.
- **SESSION-02** · Must · `integration.md:44`. `POST /api/session/login`: body `{ email, password }` → API `POST /auth/login` → set cookie → answer `{ accessToken, user }`. **Errors pass through unchanged** (status, envelope, and the `Retry-After` header of a 429).
  - **API:** `POST /auth/login` (`api.md:237`).
  - **Errors/edge:** `401 INVALID_CREDENTIALS`; `400 VALIDATION_FAILED`; `429 TOO_MANY_REQUESTS` + `Retry-After`; API unreachable → 503 (derived, matching the refresh handler).
- **SESSION-03** · Must · `integration.md:45`. `POST /api/session/refresh`: read the cookie → API `POST /auth/refresh` → set the new cookie → answer `{ accessToken, user }`, with `user = { id: sub, email, role }` decoded from the new access token. No cookie → `401 INVALID_REFRESH_TOKEN`, no API call, no `Set-Cookie`; an API `401` → clear the cookie, `401`; a `429` → keep it, `Retry-After` passed on; any other API status or no answer → keep it, `503 SERVICE_UNAVAILABLE`.
  - **Errors/edge:** no cookie → `401 INVALID_REFRESH_TOKEN` without calling the API and without a `Set-Cookie`; API `401` (`INVALID_REFRESH_TOKEN`, or `INVALID_CREDENTIALS` for an account that's gone, `api.md:238`) → **clear the cookie**, answer `401`. API `429` (pass `Retry-After` on), `5xx`, or no answer → **keep the cookie**, answer `429`/`503`.
- **SESSION-04** · Must · `integration.md:46`, `api.md:239`, `api.md:250-255`. `POST /api/session/logout`: forward the browser's `Authorization` header to API `POST /auth/logout`. If the API answers `401`, refresh with the cookie's token and log out with the new access token (otherwise nothing gets revoked). Then **always** clear the cookie. Answer `204` only when an API logout answered `204`; otherwise `200 { revoked: false }`, so the UI can say other devices weren't signed out.
- **SESSION-05** · Must · `integration.md:57-58`. Cookie `relay_rt` (`__Host-relay_rt` in production): `HttpOnly; SameSite=Lax; Path=/; Secure` in production, never a `Domain`; `Max-Age` = the refresh JWT's `exp` − now (decode the payload, don't verify it).
- **SESSION-06** · Must · `integration.md:59`. The handlers refuse any request whose `Origin` isn't the app's own.
- **SESSION-07** · Must · `integration.md:38-40`, `docs/STRUCTURE.md:35`. Route files under `/app/api/session/*/route.ts` stay thin and delegate to a slice's public API.
- **SESSION-08** · Must · `integration.md:70-94`. `refreshSession()`: every refresh runs inside `navigator.locks.request('relay-refresh', …)`, and within a tab callers share one in-flight promise. Result: `SignedIn | 'signed-out' | 'unavailable'` (401 → signed-out; any other failure or network error → unavailable).
- **SESSION-09** · Must (signed-out broadcast) / Optional (token broadcast) · `integration.md:99-100`, `integration.md:126-126`. `BroadcastChannel('relay-auth')`: optionally post the new access token so other tabs skip their own refresh. Post `signed-out` on logout so every tab returns to sign-in (see discrepancy D4).
- **SESSION-10** · Must · `integration.md:107-109`. Token holder (get/set/subscribe) in `@/shared/api`; the session entity writes to it (shared can't import entities).
- **SESSION-11** · Must · `integration.md:107`. `baseQuery.prepareHeaders` adds `Authorization: Bearer <token>` from the holder.
- **SESSION-12** · Must · `integration.md:29-30`, `integration.md:110-113`, `domain.md:328`. Re-auth: only when status 401 **and** `error.code === 'UNAUTHORIZED'` → `refreshSession()`. A session → retry the request **once**. `'signed-out'` → clear the session, go to sign-in with "Your session has ended. Please sign in again." `'unavailable'` → fail this request as a network error and stay signed in. Never refresh on `INVALID_CREDENTIALS` / `INVALID_REFRESH_TOKEN`.
- **SESSION-13** · Must · `integration.md:114-115`, `api.md:256-258`. Proactive refresh at the access token's `exp` − 60 s. Read `exp`; never hard-code 15 minutes.
- **SESSION-14** · Must · `integration.md:116-118`, `integration.md:67-68`. On app start, call `refreshSession()` **once per tab** and show a full-page loader until it answers. A session → signed in, with the decoded user. `'signed-out'` → sign-in page. `'unavailable'` → "Can't reach Relay" with a **Retry** button (not the sign-in page).
- **SESSION-15** · Must · `integration.md:120-124`. Next 16 `proxy.ts` **may** redirect to `/login` when the `relay_rt` cookie is absent (avoids a flash). It must **never** call the API or refresh. Never refresh in a Server Component or during render.
- **SESSION-16** · Must · `integration.md:126-126`, `screens.md:146-147`. Sign-out sequence: `/api/session/logout` → drop the access token → `api.util.resetApiState()` → disconnect the socket → broadcast `signed-out` → go to `/login`. The UI label is "Sign out (all devices)", with an explanation that it signs out every device.
- **SESSION-17** · Must · `integration.md:62-68`. A `429` (or `503`) from the handlers means "try again shortly", **never** "signed out".
- **SESSION-18** · Must · `api.md:246-249`, `screens.md:146`. User model: after login, the full `User` (with `createdAt`). After a reload or refresh, only `{ id, email, role }` from the token. The role refreshes on every refresh.
- **SESSION-19** · Must · `integration.md:96-97`. `navigator.locks` needs a secure context (`http://localhost` or HTTPS). The plan must define the behaviour when it's absent (e.g. dev over a LAN IP) (derived).
- **SESSION-20** · Must · `integration.md:20-26`. Edge cases the spec must handle: two simultaneous refreshes with one token → one `401 INVALID_REFRESH_TOKEN` (the Web Lock prevents it); a refresh answer lost mid-flight (tab closed) → that session is gone, the next start-up gives signed-out.
- **SESSION-21** · Must · `api.md:250-254`. After logout, the old access token stays valid for up to 15 min. The client must drop it itself (SESSION-16). A connected socket outlives logout until disconnected (RT-13).

## AUTH: sign-in, register, sign-out UI (build step 1)

- **AUTH-01** · Must · `screens.md:34`, `screens.md:36`, `api.md:241-243`. `/login` form: email (trimmed + lowercased before sending), password (≥8 chars in the form). Submit to `/api/session/login`, never straight to the API.
- **AUTH-02** · Must · `screens.md:37`. After sign-in, go to the page the user was sent away from, or `/`. The return path must be a same-origin relative path (open-redirect guard; derived).
- **AUTH-03** · Must · `domain.md:326`, `api.md:237`. `INVALID_CREDENTIALS` → "Email or password is incorrect." Never reveal which one.
- **AUTH-04** · Must · `screens.md:38-39`, `api.md:180`, `domain.md:329`. Sign-in limit of 10/min per address → `429 TOO_MANY_REQUESTS` + `Retry-After`: show "Too many requests — try again in {N} s." and disable the button for N s.
- **AUTH-05** · Must · `screens.md:34-35`, `integration.md:60-61`, `api.md:236`, `api.md:244`. `/register`: the browser calls API `POST /auth/register` **directly** (no handler), with the email trimmed and lowercased and the password ≥8. On `201`, sign in automatically through `/api/session/login`, then go on as after sign-in.
- **AUTH-06** · Must · `domain.md:327`. `409 EMAIL_ALREADY_REGISTERED` → "An account with this email already exists. Sign in instead?" with a link to `/login`.
- **AUTH-07** · Must · `screens.md:38-39`, `api.md:181`. Register limit of 5/hour per address → wait copy + button disabled for `Retry-After`.
- **AUTH-08** · Must · `api.md:127-132`, `X-VAL-01`. `VALIDATION_FAILED` details mapped under the email/password fields.
- **AUTH-09** · Must (derived) · `integration.md:62-68`, `domain.md:346`. Handler `503` or no answer on sign-in → "Can't reach Relay. Check your connection." Register succeeded but the auto sign-in failed (e.g. a 429) → stay on `/login` with the email prefilled and the message shown.
- **AUTH-10** · Must · `domain.md:328`. After a forced sign-out (refresh gave `'signed-out'`), `/login` shows "Your session has ended. Please sign in again."
- **AUTH-11** · Optional (derived). A signed-in user opening `/login` or `/register` is sent to `/`.
- **AUTH-12** · Must · `screens.md:21`, `integration.md:126-126`. Sign-out entry points: the user menu (SHELL-03) and the account page (ACCT-02), both labelled "Sign out (all devices)".

## SHELL: app shell, nav, connection badge, user menu (build step 1)

- **SHELL-01** · Must · `screens.md:16-28`, `screens.md:21`. Signed-in layout with navigation: Overview `/`, Jobs `/jobs`, New import `/imports/new`, Failed jobs `/failed`, Products `/products`, Settings (`/settings`, `/settings/api-keys`). Optional entries: Playground `/playground`, Imports `/imports`, Admin `/admin/api-keys` (SHELL-04).
- **SHELL-02** · Must · `integration.md:237`. A connection badge in the header: **Live** (connected) / **Reconnecting…** / **Offline**. It needs the socket (RT-01), see discrepancy D7. Mapping the socket states to the three labels is an open question.
- **SHELL-03** · Must · `screens.md:21`, `screens.md:146-147`. User menu: email (and role), a link to Account, and "Sign out (all devices)" (SESSION-16).
- **SHELL-04** · Must (when ADMIN is built) · `domain.md:288-289`, `screens.md:175`. Admin navigation is shown only when `user.role === 'ADMIN'`.
- **SHELL-05** · Must · `integration.md:116-118`. Start-up gate UI: a full-page loader until the first `refreshSession()` answers, and a "Can't reach Relay" full page with Retry on `'unavailable'` (SESSION-14).
- **SHELL-06** · Must · `docs/STRUCTURE.md:96-99`, `integration.md:192-193`. Providers in `src/app/providers`: Redux, Nuqs, ErrorBoundary, ModalProvider, Toaster, the session start-up and the one socket per tab.
- **SHELL-07** · Must · `docs/pages/README.md:51`, `integration.md:120-124`. A signed-out visitor to any dashboard route is sent to `/login` (with the return path, AUTH-02): by `proxy.ts` when the cookie is absent, and by the client start-up refresh otherwise.
- **SHELL-08** · Optional · `relay/README.md:157-158`. App title in `app/layout.tsx` (cleanup).

## RT: socket, cache merge, refetch on reconnect (build step 2)

- **RT-01** · Must · `integration.md:192-195`, `integration.md:148`. **One socket per tab**, opened after sign-in from a provider in `src/app`: `io(`${NEXT_PUBLIC_API_URL}/events`)`, connecting straight to the API (no Next rewrite), `withCredentials` off, default path and transports.
- **RT-02** · Must · `integration.md:149-151`, `integration.md:196-197`. `auth` passed as a **function**: `cb({ token: getAccessToken() })`, without `Bearer`, so every reconnect sends the current token.
- **RT-03** · Must · `integration.md:204-210`, `integration.md:149-154`. On `connect_error` with `message === 'unauthorized'`: `refreshSession()`. `'signed-out'` → `signOut()`. `'unavailable'` → `setTimeout(connect, 5000)`. A session → `socket.connect()`. Other errors (including a CORS origin missing from `CORS_ORIGINS`): socket.io keeps retrying, and the badge shows Reconnecting…/Offline.
- **RT-04** · Must · `integration.md:203`, `integration.md:236`, `relay/README.md:101-102`. After **every** `connect` (the first and each reconnect), refetch what's on screen (invalidate the tags of active queries), because events sent while disconnected are lost.
- **RT-05** · Must · `integration.md:215`, `integration.md:184-186`. `applyJobEvent`: ignore the event when the cached job's `updatedAt` is newer (events can arrive out of order).
- **RT-06** · Must · `integration.md:216-218`, `integration.md:166-177`. Merge with absent = null: `result ?? null`, `error ?? null`, `progress ?? null`, `cancelRequested ?? false`. A retry clears `error` by leaving it out.
- **RT-07** · Must · `integration.md:219`. Patch `getJob(id)` with `api.util.updateQueryData`.
- **RT-08** · Must · `integration.md:219-221`. In cached **list** pages (jobs lists, dead letters, overview recent activity), patch in place only when the status **didn't** change. When it did, invalidate the lists instead (debounced), since a status-filtered or dead-letter list may gain or lose the job.
- **RT-09** · Must · `integration.md:222`. When the status turns final, refetch that job: the event has no `finishedAt` or `modelUsage` (see discrepancy D9 on scope).
- **RT-10** · Must · `integration.md:223-224`. An unknown job (not in the cache: new, or a pipeline batch) → invalidate the job lists, debounced. **Never** `GET` each unknown job.
- **RT-11** · Must · `integration.md:225-227`, `screens.md:95-97`. While a pipeline on screen is `RUNNING`, refetch it on **any** `job.updated`, debounced to about once a second. Stop once it's final.
- **RT-12** · Must · `integration.md:228-230`, `screens.md:129`. On any `SUCCEEDED` event, refetch the products list if it's on screen, debounced. When the cache knows the job's `type`, skip `MOCK` and `CHARGE`.
- **RT-13** · Must · `integration.md:126-126`, `integration.md:155-156`. Disconnect the socket on sign-out (the server won't).
- **RT-14** · Must · `integration.md:238-239`. Don't poll single jobs to make up for missed events.
- **RT-15** · Must · `integration.md:182-183`. A bulk retry fires one event per re-driven job, and a pipeline fires hundreds: every refetch triggered by events is debounced.
- **RT-16** · Must · `integration.md:179-180`, `integration.md:187-188`. The event has no `type`, `pipelineId` or `modelUsage`. There are no pipeline or product events. Nothing is emitted or joined from the client.
- **RT-17** · Must (derived) · `integration.md:192-193`. The socket exists only while signed in, and is re-created after a new sign-in in the same tab.

## JOBS: jobs list `/jobs` (build step 2)

- **JOBS-01** · Must · `screens.md:46-47`, `api.md:397-402`. `GET /jobs` with at most **one** `status` and **one** `type` filter, held in the URL via nuqs, plus "Load more" (`nextCursor`). Newest first. No total ("never write 'showing 20 of N'").
  - **API:** `GET /jobs?status=&type=&limit=&cursor=`.
  - **Errors/edge:** an invalid URL value is dropped (X-URL-01); a changed filter resets the cursor; query error → X-STATE-01 / X-ERR-04.
- **JOBS-02** · Must · `screens.md:48-49`. Columns: type (label), status badge (with **Retrying** and **Stopping…** variants), progress, attempts ("n of m"), created (relative), and a pipeline link when `pipelineId` is set.
- **JOBS-03** · Must (derived) · `screens.md:53`. Each row links to `/jobs/[id]`.
- **JOBS-04** · Must · `screens.md:50`, `integration.md:219-224`. Live: `job.updated` patches rows in place (same status). A status change or a new or unknown job invalidates the list, debounced (RT-08, RT-10).
- **JOBS-05** · Must · `api.md:268-276`, `domain.md:70-76`. Filter options: status ∈ the 5 statuses, shown with their UI names (Waiting, Running, Done, Failed, Cancelled; "Retrying" can't be filtered); type ∈ the 6 job types, with labels.
- **JOBS-06** · Must (derived copy). Empty states: no jobs at all → a prompt to start an import (`/imports/new`); none match the filters → a "no jobs match" message with a clear-filters action.
- **JOBS-07** · Must · `screens.md:51`, `api.md:402`. Known limitations: no date filter, no multi-status filter, no filter by pipeline, no total.

## JOB: job details `/jobs/[id]` + actions (build step 2; spec `job-actions.md`)

- **JOB-01** · Must · `screens.md:55-57`, `api.md:404-409`. `GET /jobs/:id`: status, progress, the result by type, the error and what it means, payload, attempts as "n of m", timestamps, AI cost (`modelUsage`) when not zero, and `correlationId` shown as **"Reference"**.
- **JOB-02** · Must · `domain.md:182-184`, `api.md:313-322`. Result by type: `import.csv` rows / imported / invalid, plus up to 10 `invalidSamples` (`line` counts the header as line 1, `domain.md:222-223`); `ai.enrich` enriched / failed / already done (`alreadyReady`), with `superseded` and `notFound` skus; `image.process` processed / failed / already done / without image, plus skus not found; `pipeline.finalize` nothing of its own (link to the pipeline); `MOCK` steps + `sleptMs`; `CHARGE` charged amount + reference, and `deduplicated: true` shown as the exactly-once proof.
- **JOB-03** · Must · `domain.md:106-127`. The error with its meaning: `TERMINAL_FAILURE` "Retrying can't fix it" (`reason==='IMPORT_MOSTLY_INVALID'` → probably the wrong file), `ATTEMPTS_EXHAUSTED` "every attempt failed on something temporary, retry later", `DELIVERY_ABANDONED` "workers kept dying; part may be done". `error.message` is shown as is. A `QUEUED` + `ATTEMPT_FAILED` job shows "Attempt {n} failed: {message}" (`error.attempt` is absent on `DELIVERY_ABANDONED`).
- **JOB-04** · Must · `domain.md:85-86`. Timestamps: created, latest start (`startedAt` is the **latest** start), finished. "Took" = `finishedAt − startedAt` of the last attempt only.
- **JOB-05** · Must · `screens.md:56`, `domain.md:184`, `domain.md:149-149`, `relay/README.md:61-65`. AI cost and tokens shown only when not zero, labelled an estimate, with no model name. `modelUsage` survives a retry.
- **JOB-06** · Must · `domain.md:129-139`, `api.md:411-422`. **Cancel**: shown when `status ∈ {QUEUED, RUNNING}`, `!cancelRequested` and `type !== 'pipeline.finalize'`. While `cancelRequested` and not final, show **Stopping…** instead.
  - **API:** `POST /jobs/:id/cancel` → 202 with the job: `CANCELLED` (not started yet, or already cancelled: idempotent), `RUNNING`+`cancelRequested` (stops at the next safe point), or `QUEUED`+`cancelRequested` (a `CHARGE` whose effect is committed: it ends `SUCCEEDED`). Use the returned job.
  - **Edge:** types without a safe point (a running `ai.enrich`, `CHARGE`, a one-step `MOCK`) show Stopping…, then Done.
- **JOB-07** · Must · `api.md:421-422`, `domain.md:336`, `domain.md:338-339`. Cancel errors: `409 JOB_ALREADY_FINISHED` → "This job has already finished." + refetch; `409 JOB_NOT_CANCELLABLE` → "This step can't be cancelled."; `404 JOB_NOT_FOUND` → the not-found state.
- **JOB-08** · Must · `api.md:424-430`, `domain.md:144-155`. **Retry**: only for `DEAD_LETTERED`. `POST /jobs/:id/retry` → 202 Job `QUEUED`, `attempts: 0`, with error, result, progress, `startedAt` and `finishedAt` cleared (`modelUsage` kept). Use the returned job. No `Idempotency-Key`.
- **JOB-09** · Must · `domain.md:146-148`, `screens.md:58-59`, `domain.md:123`. **Start over** (`POST /jobs/:id/retry?from=start`) only for dead-lettered `import.csv` jobs, as a secondary action. It's the fix for "The file was replaced after this import began; retry with ?from=start …". (Confirming before discarding the import's progress is derived and optional.)
- **JOB-10** · Must · `api.md:430`, `domain.md:330`, `domain.md:337`, `api.md:183`. Retry errors: `409 JOB_NOT_DEAD_LETTERED` → "Only failed jobs can be retried." + refetch; `429 TOO_MANY_UNFINISHED_JOBS` → `error.message`, no timer; `429 TOO_MANY_REQUESTS` (60/min) → wait copy.
- **JOB-11** · Must · `api.md:466-478`, `integration.md:294-298`, `domain.md:341`. **Download error report**: shown only when `type==='import.csv'`, `status==='SUCCEEDED'` and `result.invalid > 0`. On click, `GET /jobs/:id/error-report` → `window.location.assign(url)` (never `fetch` it). `404 ERROR_REPORT_NOT_FOUND` → "The error report has expired (they're kept 7 days)." An `IMPORT_MOSTLY_INVALID` dead letter has no report, so there's no button.
- **JOB-12** · Must · `screens.md:59-60`. Each action button is disabled while its request runs.
- **JOB-13** · Must · `screens.md:62`. A link to its pipeline when `pipelineId` is set.
- **JOB-14** · Must · `domain.md:339`, `api.md:406`, `api.md:37-38`. `404 JOB_NOT_FOUND` (also another account's job) or a non-UUID id → "This job doesn't exist, or isn't yours."
- **JOB-15** · Must · `integration.md:219`, `integration.md:222`. Live: `job.updated` patches this job (RT-07); final → refetch (RT-09); reconnect → refetch (RT-04).
- **JOB-16** · Must · `domain.md:76`, `domain.md:83`. A cancelled job keeps its last progress ("stopped at 3 200 rows"). An old `ATTEMPT_FAILED` error on a `CANCELLED` job isn't shown as a failure.
- **JOB-17** · Must · `screens.md:63`, `domain.md:87-88`. Known limitations: no attempts timeline and no logs. Show only the latest error and the latest start → finish.
- **JOB-18** · Optional (copy) · `domain.md:154-155`, `api.md:548-550`. Retrying a batch of a finished pipeline updates the products but not the pipeline's status or summary. Say so.
- **JOB-19** · Must (derived) · `domain.md:236`, `screens.md:92-94`. Retrying the import of a `FAILED` pipeline imports rows but starts no batches. Warn on that Retry and point to "Start a new import" (see open questions).
- **JOB-20** · Must · `screens.md:56`, `api.md:315-322`. The payload is shown readably per type (MOCK/CHARGE parameters, the import `key`, the skus list of a batch, the `pipelineId` of finalize).

## IMPORT: new import + upload `/imports/new` (build step 3; spec `csv-import.md`)

- **IMPORT-01** · Must · `screens.md:68`. Drop or pick one `.csv` file (keyboard-accessible, X-A11Y-01).
- **IMPORT-02** · Must · `integration.md:247-252`, `domain.md:205-215`. Browser checks **before any slip is requested**: the name ends in `.csv`; size is 1 byte to 50 MB; the header row, the first line with content, **split on commas** with CSV quoting (BOM stripped, cells trimmed, case-insensitive) contains `sku`, `name`, `price`, `currency`. A semicolon-separated file is refused with an explanation (the API reads commas only). The copy is derived.
- **IMPORT-03** · Must · `screens.md:69`, `integration.md:251-252`. Preview the first 10 rows, parsed in the browser (standard CSV quoting). Read only the start of the file, not all 50 MB (derived).
- **IMPORT-04** · Must · `screens.md:70-71`. Choice: **Import and enrich** (`POST /pipelines`) or **Import only** (`POST /jobs`, `type: 'import.csv'`).
- **IMPORT-05** · Must · `screens.md:72-73`, `integration.md:253-260`. Start = slip → S3 → submit. One `Idempotency-Key`, made at the Start click, covers the submit and its retries.
- **IMPORT-06** · Must · `integration.md:253-254`, `api.md:559-572`. Request the slip (`POST /uploads`, no body) **right before** uploading: it's valid 60 s, measured to the start of the upload. Every slip counts against 20 per rolling 24 h, used or not.
- **IMPORT-07** · Must · `integration.md:255-278`. Upload to `slip.url` (S3), **not** through `baseQuery`: a multipart POST with every `slip.fields` entry first and `file` last, no headers at all, no extra fields (no `Content-Type`, no `acl`). Use `XMLHttpRequest` for progress.
- **IMPORT-08** · Must · `screens.md:72`, `integration.md:277-278`. Upload progress bar via `xhr.upload.onprogress`.
- **IMPORT-09** · Must · `integration.md:270-272`, `integration.md:280-282`. S3 answers in XML when not `204`: `EntityTooLarge` → the file is too big; `AccessDenied` → the slip expired, get a new one (it costs another slip). If `fetch`/XHR throws with no status (a bucket CORS problem), the file may be stored, but the app can't tell: show a clear failure. The spec must define the copy and whether to offer a retry.
- **IMPORT-10** · Must · `integration.md:257-260`, `api.md:327-329`, `api.md:518-521`. Only after S3 answers `204`, submit `POST /pipelines { key }` or `POST /jobs { type:'import.csv', payload:{ key } }` with the key from the slip, then go to `/pipelines/[id]` or `/jobs/[id]`.
- **IMPORT-11** · Must · `api.md:156-160`. A submit that times out or fails on the network is retried with the **same** key and body, without re-uploading. `replayed: true` = success.
- **IMPORT-12** · Must · `api.md:391-395`, `api.md:523-526`, `domain.md:330-335`. Submit errors: `422 UPLOAD_NOT_FOUND` → "The upload didn't finish, or has expired. Please choose the file again."; `429 TOO_MANY_RUNNING_PIPELINES` → "A pipeline is already running. Wait for it to finish." + link if known; `429 TOO_MANY_UNFINISHED_JOBS` (3 unfinished imports) → `error.message`; `422 IDEMPOTENCY_KEY_REUSED` → generic + new key; `400 VALIDATION_FAILED` (`"key: expected a key from POST /uploads"`) / `IDEMPOTENCY_KEY_*` → "Something went wrong. Reference: {requestId}"; `TOO_MANY_REQUESTS` (60/min) → wait copy.
- **IMPORT-13** · Must · `api.md:574-575`, `domain.md:332`. Slip errors: `429 TOO_MANY_UPLOADS` (no `Retry-After`) → "You've reached today's upload limit (20 in 24 hours)."; `429 TOO_MANY_REQUESTS` (10/min) → wait copy.
- **IMPORT-14** · Must · `screens.md:80-81`. If a pipeline is already running, say so **before** the upload when you know it, and link to it. Only "Import and enrich" is blocked; "Import only" isn't (derived). Detect it the way OVER-01 does (see open questions).
- **IMPORT-15** · Must · `screens.md:75-76`, `domain.md:225`, `relay/README.md:66-67`. Offer a sample CSV download with the exact header `sku,name,price,currency,description,imageUrl` and **public-internet** image links (not localhost).
- **IMPORT-16** · Optional · `screens.md:77-79`, `integration.md:284-288`. Column mapping in the browser: upload `new Blob([newHeader, file.slice(headerBytes)])`, where `headerBytes` is the original header's length in **bytes**, including the BOM and the line ending.
- **IMPORT-17** · Must · `screens.md:77-79`. Known limitations: no API-side column mapping, no separate AI or images switch (only the two choices), no API-side preview.
- **IMPORT-18** · Must (derived) · `api.md:156-158`. Start is disabled from the click until navigation or failure (no double start). The plan decides how to handle leaving the page mid-upload (a warning).
- **IMPORT-19** · Should (derived) · `domain.md:203-223`. Explain the CSV rules on the page: required columns, price format (`19.99`, no thousands separators), 3-letter currency, image links that are public `http(s)` on port 80/443, up to 50 MB, re-import updates by sku and never deletes, 5 000-product store cap (extra rows count as invalid).
- **IMPORT-20** · Must (process) · `relay/README.md:54-57`, `integration.md:280-282`. If the S3 bucket's CORS rule isn't set yet, build the upload anyway and tell the user.

## PIPE: pipeline page `/pipelines/[id]` (build step 3; spec `pipeline.md`)

- **PIPE-01** · Must · `screens.md:86-88`. `GET /pipelines/:id` plus `GET /jobs/{importJobId}`.
- **PIPE-02** · Must · `screens.md:86-88`, `domain.md:241-247`. Four stages, **Import → (AI enrichment ∥ Images) → Summary**, each with its status and progress.
- **PIPE-03** · Must · `screens.md:89-90`, `domain.md:248-249`. Import stage: while running, an indeterminate bar with "{processed} rows read" (no total). When done, imported / invalid, sample bad rows (≤10, line + reason), and the error report download (JOB-11 rules). A failed import shows the error meaning (JOB-03; e.g. `IMPORT_MOSTLY_INVALID`, missing columns).
- **PIPE-04** · Must · `screens.md:91`, `domain.md:250-252`, `api.md:509-511`. Batch stages come from `pipeline.jobs['ai.enrich']` / `['image.process']`: total = sum of the counts; done = SUCCEEDED + DEAD_LETTERED + CANCELLED; failed = DEAD_LETTERED + CANCELLED; running = RUNNING; a missing key counts as 0. Copy: "12 of 50 batches done, 1 failed". Progress is per batch, not per product.
- **PIPE-05** · Must · `domain.md:252-254`. Before the import fans out, the keys are absent → the stage shows as waiting for the import. Import succeeded and a key still absent → the stage had nothing to do ("No products needed images"; the AI equivalent is derived).
- **PIPE-06** · Must · `screens.md:92`, `domain.md:255`, `api.md:487-501`, `api.md:548-550`. Summary once final: `summary.import` (null if the import didn't succeed), `enrich` and `images` batches / failedBatches / counts, plus the final status (**Completed**, **Completed with errors**, **Failed**). The summary counts products only from batches that succeeded.
- **PIPE-07** · Must · `screens.md:92-94`, `domain.md:236`. On **Failed**, offer "Start a new import" (→ `/imports/new`), not a retry of its import.
- **PIPE-08** · Must · `screens.md:95-97`, `integration.md:225-227`. Live: while `RUNNING`, refetch the pipeline (debounced ~1 s) on any `job.updated`; the import job follows its own events (RT-07/RT-09); reconnect → refetch both.
- **PIPE-09** · Must · `screens.md:98-100`. **Failed batches** (workaround): `GET /jobs/dead-letters?type=ai.enrich` and `?type=image.process`, keeping items whose `pipelineId` matches, each with **Retry** (JOB-08/JOB-10 errors). Label it "Failed batches"; fine for a handful. Paging and when to fetch are open questions.
- **PIPE-10** · Must · `screens.md:101-103`. **AI cost** (workaround): only once final, page `GET /jobs?type=ai.enrich&limit=100` (newest first) until past the pipeline's `createdAt`, summing `modelUsage.estimatedCostUsd` where `pipelineId` matches. At most 250 batches. Labelled an estimate, no model name.
- **PIPE-11** · Must · `screens.md:104-106`, `domain.md:256-259`. If `pipeline.jobs['pipeline.finalize']?.DEAD_LETTERED`, show "The summary step failed — Retry". Find the job in `GET /jobs/dead-letters?type=pipeline.finalize` by `pipelineId` and retry it with `POST /jobs/:id/retry`. The pipeline stays `RUNNING` and blocks new ones until then.
- **PIPE-12** · Must · `domain.md:339`, `api.md:530`. `404 PIPELINE_NOT_FOUND` (also another account's) or a non-UUID id → the not-found state (the copy question is discrepancy D6).
- **PIPE-13** · Must · `screens.md:107-108`, `api.md:552-553`, `domain.md:139`. Known limitations: no list of the pipeline's jobs, no product-level progress, no pipeline cancel (don't offer one), no pipeline event (the page refetches on every job event).
- **PIPE-14** · Must · `domain.md:154-155`, `api.md:548-550`. A batch retried after the pipeline finished doesn't change its status or summary. Say so near "Failed batches".
- **PIPE-15** · Must · `domain.md:312-313`. A retried batch counts against its cap. Retrying more than 10 AI batches at once hits `TOO_MANY_UNFINISHED_JOBS`: show `error.message` per row.
- **PIPE-16** · Optional (derived). Header: created / finished time, and Reference (`correlationId`).

## FAIL: failed jobs + redrive `/failed` (build step 4; spec `dead-letter-redrive.md`)

- **FAIL-01** · Must · `screens.md` § Failed jobs, `api.md` § `GET /jobs/dead-letters`. `GET /jobs/dead-letters` with **type**, **reason** (`errorCode`) and **date-range** (`deadLetteredFrom`/`deadLetteredTo`) filters held in the URL. Oldest dead first. "Load more".
- **FAIL-02** · Must · `screens.md` § Failed jobs, `domain.md` § Why it failed. Grouped by reason as three tabs or sections: **Can't be fixed by retrying** (`TERMINAL_FAILURE`), **Gave up after retries** (`ATTEMPTS_EXHAUSTED`), **Workers lost it** (`DELIVERY_ABANDONED`).
- **FAIL-03** · Must · `screens.md` § Failed jobs, `api.md` § `POST /jobs/retry`. Counts per tab come from `POST /jobs/retry { errorCode, dryRun: true }` → `remaining`, fetched **once on open**, not on every change (10 calls a minute). Settled (`docs/specs/dead-letter-redrive.md`): the counts ignore the type and date filters, and say so ("by reason; other filters not applied").
- **FAIL-04** · Must · `api.md` § `GET /jobs/dead-letters`. Date range: ISO instants **with an offset**, `from < to` (validated in the UI), window `[from, to)` on `finishedAt`. Encode `+` as `%2B` (URLSearchParams).
- **FAIL-05** · Must · `screens.md` § Failed jobs, `api.md` § `POST /jobs/:id/retry`. **Retry** per row (`POST /jobs/:id/retry`), with the JOB-10 error handling.
- **FAIL-06** · Optional · `api.md` § `POST /jobs/retry`, `domain.md` § Retrying a failed job. **Start over** per row for `import.csv` (there's no bulk start over).
- **FAIL-07** · Must · `screens.md` § Failed jobs, `domain.md` § Retrying a failed job, `api.md` § `POST /jobs/retry`. **Retry all**, with the current filters:
  1. On the Retry all click, before the dry run, fix `deadLetteredTo` at the earlier of the filter's own end and 10 s before now (`docs/specs/dead-letter-redrive.md` → Decisions).
  2. Dry run with that filter, and show "Retry {remaining} failed jobs?".
  3. Loop `POST /jobs/retry` with the same filters, the same fixed `deadLetteredTo` included, while `remaining > 0` **and** the last call's `redriven > 0`.
- **FAIL-08** · Must · `domain.md` § Retrying a failed job, `api.md` § `POST /jobs/retry`. `redriven: 0` with `remaining > 0` means the caps are full: stop and say "{remaining} more can be retried once running jobs finish." (no 429 here).
- **FAIL-09** · Must · `api.md` § `POST /jobs/retry`. At least one of `type`, `errorCode`, `deadLetteredFrom`, `deadLetteredTo` is required, or `400 "At least one filter is required"`. "Retry all" must always send one (the tab's `errorCode` does).
- **FAIL-10** · Must · `api.md` § `POST /jobs/retry`. `limit` (1–1000, default 500) and `dryRun` are JSON number and boolean.
- **FAIL-11** · Must · `api.md` § Rate limits and 429, `X-429-01`. `TOO_MANY_REQUESTS` during the counts or the loop → wait copy. Settled (`docs/specs/dead-letter-redrive.md`): the loop never resumes on its own; it stops, and **Resume**, enabled once `Retry-After` has passed, carries it on with the same filter and no new dry run.
- **FAIL-12** · Must · `integration.md` § Realtime. Live: status changes (a re-driven job leaves the list) invalidate the dead-letter list, batched. The counts aren't refetched on events.
- **FAIL-13** · Must (derived) · `domain.md` § Why it failed. Row content: type, the reason in plain words + `error.message`, attempts, when it failed (relative `finishedAt`), a pipeline link if any, and a link to job details.
- **FAIL-14** · Must (derived). Empty state when there are no failed jobs, per tab and overall.
- **FAIL-15** · Must (derived) · `domain.md` § Retrying a failed job. While the bulk loop runs: progress ("Retried {n} so far"), controls disabled, and a final result message.
- **FAIL-16** · Must (derived) · `api.md` § `POST /jobs/retry`, `docs/specs/dead-letter-redrive.md` → Decisions. If the user's filter already has a `deadLetteredTo`, the fixed one is the earlier of that and 10 s before the Retry all click.
- **FAIL-17** · Must · `api.md` § `POST /jobs/retry`, `domain.md` § Per-account limits. A bulk re-drive always **resumes**. Retried pipeline batches count against their caps.

## PROD: products `/products` (build step 5)

- **PROD-01** · Must · `screens.md:126`, `api.md:621-626`. `GET /products` (sku A→Z) with "Load more". No other query parameters exist.
- **PROD-02** · Must · `screens.md:126-127`. Columns: thumbnail, sku, name, price, category badge + tags, image status and enrichment status, each with its failure reason.
- **PROD-03** · Must · `domain.md:265`. Price = `priceCents / 100` through `Intl.NumberFormat(locale, { style:'currency', currency })`.
- **PROD-04** · Must · `domain.md:266-270`. Image: `null` → "No image"; `PENDING` → a placeholder reading "Processing" while a pipeline runs, "Not processed" otherwise; `READY` → `thumb` in the list (`medium`/`large` in a detail view); `FAILED` → a broken-image placeholder with `error` as its tooltip.
- **PROD-05** · Must · `domain.md:271-274`. Enrichment: `PENDING` → "Not enriched yet"; `READY` → category badge + tag chips (possibly none); `FAILED` → "Couldn't categorise" with `error`.
- **PROD-06** · Must · `domain.md:279-281`, `api.md:584-596`. The 12 fixed categories get display labels in **one config map**.
- **PROD-07** · Must · `domain.md:282`, `api.md:606`. **Never** render `imageUrl` (the seller's raw link) as an image. Use `image.*` only.
- **PROD-08** · Must · `integration.md:304-306`. A plain `<img>` (or `next/image` with `unoptimized`) in a fixed square box with `object-fit: contain`. No `remotePatterns` optimisation.
- **PROD-09** · Must · `integration.md:302-308`. Signed links are valid 1 h and differ on each fetch. Keep a product's existing links while they're valid, so a refetch doesn't reload every thumbnail. On an image load error, refetch the page **once**.
- **PROD-10** · Must · `screens.md:128`. Empty state: "No products yet — import your first CSV", linking to `/imports/new`.
- **PROD-11** · Must · `screens.md:129`, `integration.md:228-230`. Live: refetch (debounced) when an import, image or AI job succeeds (RT-12).
- **PROD-12** · Must · `screens.md:130-131`. Known limitations: no search, filter, sort or total. Filtering only the loaded rows is allowed if it says so ("filtering the 100 loaded products"). **Never** page through all 5 000 automatically.
- **PROD-13** · Optional (derived) · `api.md:625`, `domain.md:267-268`. A product detail view (modal, using the list row; there's no single-product route) showing `medium`/`large` and the description.
- **PROD-14** · Must · `domain.md:275-278`. Explain that `FAILED` images or enrichments are retried only by the next pipeline (or batch) that names the product, and that `PENDING` can mean out of date after a re-import.
- **PROD-15** · Must (derived) · `domain.md:267`. "Processing" vs "Not processed" needs to know whether a pipeline is running (the OVER-01 lookup, or the pipeline cache).

## KEYS: API keys `/settings/api-keys` (build step 6; spec `api-keys.md`)

- **KEYS-01** · Must · `screens.md:135`, `api.md:634-650`, `domain.md:295`. `GET /api-keys` (a plain array, newest first, revoked keys included): name, `prefix` shown as `relay_AbC123…`, scopes, created, last used (relative, "never" when null), revoked.
- **KEYS-02** · Must · `screens.md:136`, `api.md:649`, `api.md:653`. **New key** form: name (trimmed, 1–100) + scopes `read`/`write` (at least one) → `POST /api-keys` → 201 `ApiKey & { key }`.
- **KEYS-03** · Must · `domain.md:292-293`, `screens.md:136-137`. Show the secret (`relay_…`, 49 chars) **once**, in a dialog with **Copy** and "You won't see this key again." Never store it: the mutation runs untracked, so the RTK state never holds the result, and the dialog drops it on close (derived); keep it out of logs and toasts.
- **KEYS-04** · Must · `domain.md:290-291`, `screens.md:137`. "New key" is disabled while an unrevoked key exists, with "Revoke your current key to create a new one."
- **KEYS-05** · Must · `screens.md:138`, `domain.md:294`, `api.md:651`, `domain.md:340`. **Revoke** after a confirmation (irreversible; the key stops working on the very next request). `POST /api-keys/:id/revoke` → 200 (revoking twice is safe). `404 API_KEY_NOT_FOUND` → "This key no longer exists." + refetch the list.
- **KEYS-06** · Must · `screens.md:139-140`, `api.md:655-659`. A "Using your key" block: `Authorization: Bearer relay_…`; `read` allows the GETs of jobs, pipelines and products; `write` allows the POSTs of jobs, pipelines and uploads; neither works on auth, api-keys, admin or the socket. Link to the API's `/docs`.
- **KEYS-07** · Must · `screens.md:141`, `domain.md:342`, `api.md:660-662`. `403 API_KEYS_DISABLED` on create → "API keys are turned off on this server." Keep showing the list (listing and revoking still work).
- **KEYS-08** · Must · `domain.md:333`, `api.md:186`. `429 TOO_MANY_API_KEYS` (cap) → "Revoke your current key to create a new one."; `429 TOO_MANY_REQUESTS` (10 an hour) → wait copy.
- **KEYS-09** · Must · `X-VAL-01`. `VALIDATION_FAILED` mapped under name and scopes.
- **KEYS-10** · Must (derived). Empty state when there are no keys yet. A clipboard failure falls back to selecting the text.
- **KEYS-11** · Must · `api.md:663`. Rotation = revoke the old key, then create a new one (explain it in the UI).

## ACCT: account `/settings` (build step 6)

- **ACCT-01** · Must · `screens.md:146-147`, `api.md:246-249`. Email and role from the session. `createdAt` only when known (right after a sign-in); otherwise leave it out.
- **ACCT-02** · Must · `screens.md:146-147`, `integration.md:126-126`. **Sign out (all devices)**, explaining that it ends every session (SESSION-16).
- **ACCT-03** · Must · `screens.md:151`. Known limitations: no password change or reset, no email change, no account deletion. Leave them out of the UI.
- **ACCT-04** · Must · `api.md:248-249`, `api.md:670-672`. A role changed in the database shows after the next refresh or sign-in.

## OVER: overview `/` (build step 7)

- **OVER-01** · Must · `screens.md:157-158`. **Current pipeline**: the newest `import.csv` job with a `pipelineId`, from `GET /jobs?type=import.csv&limit=5`, then `GET /pipelines/:id` → a pipeline card with its stages (the PIPE-02..05 derivation, reused), linking to the pipeline page.
- **OVER-02** · Must · `screens.md:159`. **Recent activity**: `GET /jobs?limit=20`, kept live by the socket (RT-08/RT-10).
- **OVER-03** · Must · `screens.md:160-161`. **Failed jobs**: `GET /jobs/dead-letters?limit=100` → the item count, or "100+" when `nextCursor` is set, linking to `/failed`.
- **OVER-04** · Must · `screens.md:162`. **Quick actions**: New import, Products.
- **OVER-05** · Must · `screens.md:164-166`, `relay/README.md:176-177`. **Never** show or fake: jobs in the last 24 h, success rate, average duration, AI spend, a throughput chart, queue depth. No empty cards, no chart library.
- **OVER-06** · Must · `integration.md:225-236`. Live: the pipeline card refetches while `RUNNING` (RT-11); the failed count follows dead-letter list invalidations; reconnect refetches all.
- **OVER-07** · Must (derived). Empty states: no pipeline yet → a prompt to start an import; no activity yet; zero failed jobs.

## PLAY: playground `/playground` (build step 8, optional)

- **PLAY-01** · Optional · `screens.md:170-171`, `api.md:331-366`. Submit `MOCK` (`durationMs` 0–60000 default 10, `steps` 1–100 default 1, `failureRate` 0–1 default 0) and `CHARGE` (`amountCents` an integer > 0, `reference` 1–200 chars, `delayMs` 0–60000 default 0), optional `maxAttempts` 1–20 (default 5), via `POST /jobs` with an `Idempotency-Key` per click. `payload` is required (`{}` for MOCK).
- **PLAY-02** · Optional · `domain.md:184-184`, `domain.md:46-49`. Demonstrate retries, progress, cancel and exactly-once: link to the job's details, and highlight `deduplicated: true` on a CHARGE.
- **PLAY-03** · Optional · `domain.md:314`, `api.md:183`. MOCK and CHARGE have no cap; the rate limit is 60/min → wait copy.

## HIST: import history `/imports` (build step 8, optional)

- **HIST-01** · Optional · `screens.md:172-174`. `GET /jobs?type=import.csv` (one page of 20); for each with a `pipelineId`, `GET /pipelines/:id` (N+1). Standalone imports link to their job.
- **HIST-02** · Optional · `screens.md:173-174`, `screens.md:187`. Note the gap (no `GET /pipelines`). "Load more" is manual only, to stay within budget.

## ADMIN: admin API keys `/admin/api-keys` (build step 8, optional)

- **ADMIN-01** · Optional · `screens.md:175-176`, `domain.md:288-289`, `domain.md:343`. Only for `user.role === 'ADMIN'` (the nav is hidden otherwise). `403 FORBIDDEN` → "You don't have access to this page."
- **ADMIN-02** · Optional · `api.md:674-676`. `GET /admin/api-keys?email=&status=active|revoked&limit=&cursor=` → `Page<ApiKey & { owner }>`, newest first. `email` is an exact, whole, valid address. Leave out unused filters.
- **ADMIN-03** · Optional · `api.md:677-679`. `POST /admin/api-keys/revoke { email?, dryRun? }` → `{ matched, revoked }`. Dry run first to show the matched count.
- **ADMIN-04** · Optional (Must if built) · `screens.md:176-177`, `api.md:679`. A bulk revoke **without an email** revokes **every account's** keys: confirm it with a typed phrase.
- **ADMIN-05** · Optional · `api.md:187`, `api.md:667-672`. Revoke is limited to 10/min (wait copy). The route isn't in the OpenAPI document, so the types are hand-written.

---

## SPEC: specs to write (`docs/specs/<flow>.md`)

Every spec follows the template (`docs/specs/README.md:29-81`): Summary · Actors & permissions ·
Preconditions · Flow (Mermaid when it branches) · States & transitions · Rules & invariants (with
**Never:** lines) · Failure & edge cases (case / behaviour / exact copy) · Security & privacy ·
Implementation (pages, slices, API linked to `docs/relay/api.md`) · Open questions. Specs cover
failure at **every step**: timeouts, repeats (double submit, back button, refresh, two tabs).
They link to `docs/relay/` rather than restating the API (`docs/specs/README.md:5`, `docs/specs/README.md:18-25`), are written before or alongside the code, and are linked from every page
doc the flow touches.

- **SPEC-01 `session.md`** · Must · `screens.md:42`, `integration.md:139-140` (write it **before** building). Covers sign-in, start-up refresh, refresh across tabs, sign-out of every device: SESSION-01..21, AUTH-01..12, SHELL-05/07, RT-03/13. Must include: the three handlers and their status mapping; cookie attributes; the Origin check; the Web Lock + in-flight promise; the BroadcastChannel; proactive refresh; the 401→refresh→retry-once rule and the codes that never refresh; the 429/503 = "try again shortly" rule; `proxy.ts` limits; the sign-out sequence; register → auto sign-in; return-path handling. Invariants: the refresh token is never readable by JS; never two refreshes of one token; never refresh in a server component, proxy or render. Edge cases: two tabs at start-up, a lost refresh answer, a logout with an expired access token, an API outage at start-up, no `navigator.locks`, a role change.
- **SPEC-02 `job-actions.md`** · Must · `screens.md:64`. Cancel and retry: which state allows which (the domain.md §2 status table and transitions), what each 202 answer means (CANCELLED / RUNNING+cancelRequested / QUEUED+cancelRequested for a committed CHARGE), Stopping… for types without a safe point, Retry vs Start over (import only), the error report download, using the returned job, and every 409/404/429 with copy: JOB-06..12, JOB-18/19. Invariant: never show Cancel on `pipeline.finalize` or a final job; never show Retry on a non-dead-lettered job.
- **SPEC-03 `csv-import.md`** · Must · `screens.md:82`. Checks, upload, slip expiry, submit, every failure on the way: IMPORT-01..20. Must cover the order "check → slip → S3 → submit"; the 60 s slip; the 20/day slip budget (never spend one on a refused file); the S3 XML errors; a CORS failure with an unknown outcome; the Idempotency-Key lifecycle (make at click, reuse on retry, new key after REUSED); `replayed`; UPLOAD_NOT_FOUND; the running-pipeline pre-check; leaving mid-upload; double click; the optional header rewrite. Invariants: a single click never starts two jobs or pipelines; never upload through the API or the `baseQuery`; never request a slip before the checks pass.
- **SPEC-04 `pipeline.md`** · Must · `screens.md:109`. Stages, how each is derived, what live updates do: PIPE-01..16, RT-11, OVER-01 (card reuse). Must cover the stage derivation table, the absent-key semantics, the final statuses, FAILED → new import, the summary-step-failed recovery, the failed-batches and AI-cost workarounds (their limits), debounced refetch while RUNNING and stopping when final, reconnect refetch.
- **SPEC-05 `dead-letter-redrive.md`** · Must · `screens.md:122`. Single and bulk retry, the loop, the caps: FAIL-01..17, JOB-08/10. Must cover the dry-run counts once on open (rate 10/min), the confirm copy, the fixed `deadLetteredTo`, the loop termination (`remaining > 0 && redriven > 0`), the caps-full copy, 429 mid-loop, the at-least-one-filter rule, resume-only for bulk, retried batches counting against caps, live list updates.
- **SPEC-06 `api-keys.md`** · Must · `screens.md:142`. The one-time secret, one key per account, revocation: KEYS-01..11. Invariants: the secret is never stored, logged or re-shown; "New key" is never enabled while an unrevoked key exists; revoke always asks for confirmation. Edge cases: `API_KEYS_DISABLED`, `TOO_MANY_API_KEYS`, 10/hour, revoke twice, a key revoked in another tab (a second revoke answers 200 with the first revoke's row), an unknown key (API_KEY_NOT_FOUND / list refetch).
- **SPEC-07 `realtime.md`** · Recommended (derived; it meets the "async/background work" criterion in `docs/specs/README.md:11`, but isn't named in screens.md). The socket lifecycle and `applyJobEvent` merge rules (RT-01..17). It could instead live inside `pipeline.md` + `session.md`; the plan should decide.
- **SPEC-08 admin bulk revoke** · Optional (derived; an irreversible action meets the "sensitive" criterion in `docs/specs/README.md:12`). Needed only if ADMIN-03/04 is built: either its own spec or a section of `api-keys.md`.

## PDOC: page docs to write (`docs/pages/<page>.md`)

Each follows `docs/pages/README.md:35-93`: frontmatter (`routes`, `page` = the `_pages` slice name,
`status: real|partial|mock`) · Purpose · Access · User flows (Starts from / Goal / Steps / Result /
Next / Blocked when) · What's on the page · Fields, filters & statuses (a row for **every** field,
filter, toggle and status mentioned) · States & messages (Loading / Empty / Error / Success with
exact copy) · Known limitations · For developers (Code, Data, Spec link, Gotchas). Plain language
above "For developers": no code identifiers, API paths or status codes (`docs/pages/README.md:25`).
Add an Index row to `docs/pages/README.md` in the same change. A shipped page is `real`, or `partial`
only because something is left out (`docs/pages/README.md:11`). File names follow the `_pages`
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
| PDOC-09 | `products.md`                                   | `/products`          | partial         | —                                | PROD-01..15                                                                                                        |
| PDOC-10 | `api-keys.md`                                   | `/settings/api-keys` | real            | api-keys                         | KEYS-01..11                                                                                                        |
| PDOC-11 | `account.md`                                    | `/settings`          | partial         | session                          | ACCT-01..04                                                                                                        |
| PDOC-12 | `playground.md` (optional)                      | `/playground`        | real            | job-actions                      | PLAY-01..03                                                                                                        |
| PDOC-13 | `import-history.md` (optional)                  | `/imports`           | partial         | —                                | HIST-01..02                                                                                                        |
| PDOC-14 | `admin-api-keys.md` (optional)                  | `/admin/api-keys`    | real            | api-keys (or admin spec)         | ADMIN-01..05                                                                                                       |

The app shell (SHELL-*) has no route of its own. Per `docs/pages/README.md:24`, sub-screens
without a route go in a host page's doc. The plan must pick the host (overview, or a section
repeated in each page's Access).

---

## Known limitations each page doc must state

Plain language, from `screens.md` gaps and the API contract. "Required" = named in the docs;
"(derived)" = follows from the API but isn't named in screens.md.

- **Sign in / Register:** no password reset (`screens.md:151`); emails are lower-cased by the dashboard because the API treats them as case-sensitive (`screens.md:192`, `api.md:242-243`); attempts are limited (10 sign-ins a minute, 5 registrations an hour); once deployed, sign-in limits are shared by all users of the dashboard (`screens.md:197`, `integration.md:344-347`).
- **Overview:** no jobs-in-24-hours, success rate, average duration, AI spend, throughput chart or queue depth (`screens.md:164-166`); the failed count stops at "100+" (`screens.md:160-161`); "current pipeline" looks only at the 5 newest imports (derived, `screens.md:157-158`).
- **Jobs:** no date filter, no several-statuses filter, no filter by pipeline (`screens.md:51`); no total count (`screens.md:46-47`).
- **Job details:** no attempts timeline, no logs; only the latest error and latest start → finish (`screens.md:63`, `domain.md:87-88`); AI cost is an estimate, the model isn't named (`relay/README.md:61-65`); the error report is kept 7 days (`domain.md:341`).
- **New import:** no column mapping on the server (an optional browser-side header rename, if built); no separate AI or images switch, only "Import and enrich" or "Import only" (`screens.md:77-79`); 20 uploads per 24 hours, 50 MB per file (`domain.md:308-310`); comma-separated only (`integration.md:248-250`); images must be public internet links (`domain.md:218-221`); a running pipeline blocks "Import and enrich" (`screens.md:80-81`).
- **Pipeline:** no list of the pipeline's jobs (failed batches are found by scanning the failed jobs, fine for a handful), no product-level progress, no pipeline cancel, no pipeline live event, so the page refetches on every job event (`screens.md:107-108`); AI cost is computed only once the pipeline has finished, by scanning up to 250 batches, as an estimate (`screens.md:101-103`); retrying a batch afterwards doesn't change the pipeline's status or summary (`api.md:548-550`).
- **Failed jobs:** tab counts are taken once when the page opens (`screens.md:117-118`); "Retry all" resumes and can't start over (`api.md:455-456`); retries stop when the account's caps are full (`domain.md:156-156`).
- **Products:** no search, filter, sort or total; any filter applies only to the loaded rows (`screens.md:130-131`); no single-product page (derived, `api.md:625`); image links expire after an hour on screen (`integration.md:302-308`).
- **API keys:** the dashboard can't know beforehand whether the server has keys turned off (`screens.md:196`, `api.md:660-662`); one active key per account (`domain.md:290`).
- **Account:** no password change or reset, no email change, no account deletion; the sign-up date shows only right after signing in (`screens.md:146-151`, `screens.md:193-194`).
- **Import history (optional):** no list of pipelines; each import costs an extra request, so it shows one page of 20 (`screens.md:172-174`).
- **Admin (optional):** email filter is an exact match, not a search (`api.md:675-676`).
- **Every page:** live updates are best-effort; the page refetches after reconnecting (`integration.md:184-186`).

---

## `screens.md` "Missing from the API" → affected requirement IDs

| #   | Missing (`screens.md` line)                                          | Workaround in use                                      | Affects                                                      |
| --- | -------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------ |
| M1  | `GET /pipelines` list (`:182`)                                       | N+1 from `GET /jobs?type=import.csv`                   | HIST-01, HIST-02, OVER-01, IMPORT-14, PROD-15                |
| M2  | `pipelineId` filter on `GET /jobs` and `/jobs/dead-letters` (`:183`) | Scan dead letters / ai.enrich jobs by `pipelineId`     | PIPE-09, PIPE-10, PIPE-11, JOBS-07                           |
| M3  | Statistics (`:184`)                                                  | Left out                                               | OVER-05 (and no chart library, `relay/README.md:176-177`)    |
| M4  | Product search, filters, total (`:185`)                              | Filter loaded rows only, labelled                      | PROD-01, PROD-12                                             |
| M5  | Per-attempt history (`:186`)                                         | Latest error + latest start/finish                     | JOB-04, JOB-17                                               |
| M6  | Lower-cased emails (`:187`)                                          | Closed 2026-12-07: the API lower-cases                 | AUTH-01, AUTH-05, ADMIN-02                                   |
| M7  | `GET /auth/me`, user in refresh answer (`:188`)                      | Decode the token payload in the refresh handler        | SESSION-03, SESSION-18, ACCT-01, ACCT-04, SHELL-03, SHELL-04 |
| M8  | Password change/reset, account deletion (`:189`)                     | Left out                                               | ACCT-03                                                      |
| M9  | Pipeline cancel, pipeline socket events (`:190`)                     | No cancel; refetch on every job event, debounced       | PIPE-08, PIPE-13, RT-11, OVER-06                             |
| M10 | Which AI model answered; whether API keys are on (`:191`)            | No model label; show `API_KEYS_DISABLED` when it comes | JOB-05, PIPE-10, X-FMT-01, KEYS-07                           |
| M11 | Per-address limit that sees the real client behind Next (`:192`)     | None (tell the user)                                   | SESSION-02, SESSION-03, SESSION-17, AUTH-04, X-DEPLOY-02     |

Not in the table but stated elsewhere as API gaps: no date / multi-status filter on `GET /jobs`
(`api.md:402`) → JOBS-07; no single-product route (`api.md:625`) → PROD-13; no rate-limit headers
readable (`api.md:204-206`) → X-429-03; no batch job ids in the pipeline view (`api.md:552-553`)
→ PIPE-09/11; no upload preview on the API (`integration.md:251-252`) → IMPORT-03.

---

## Build order (`screens.md:16-28`) with the requirements per step

| #   | Step                                                                   | Requirements                                                                                                                                                                    |
| --- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | Task 0, wire the template (`screens.md:20`, `relay/README.md:112-168`) | T0-01..17; X-ENV-*, X-ERR-01..05 (helpers), X-VAL-01 helper, X-CACHE-01, X-STATE-02 decision                                                                                    |
| 1   | Sign in, register, sign out, the app shell (`screens.md:21`)           | SESSION-01..21, AUTH-01..12, SHELL-01..08, SPEC-01, PDOC-01/02 (+ shell host doc)                                                                                               |
| 2   | Jobs list and job details, with the socket (`screens.md:22`)           | RT-01..17, JOBS-01..07, JOB-01..20, X-BADGE-01, X-ATT-01, X-PROG-01, X-TIME-01, X-LIST-*, X-URL-01, SPEC-02 (+ SPEC-07 if chosen), PDOC-04/05; SHELL-02 badge becomes live here |
| 3   | New import → pipeline page (`screens.md:23`)                           | IMPORT-01..20, PIPE-01..16, X-IDEM-*, X-BADGE-02, SPEC-03, SPEC-04, PDOC-06/07                                                                                                  |
| 4   | Failed jobs: retry one, retry all (`screens.md:24`)                    | FAIL-01..17, SPEC-05, PDOC-08                                                                                                                                                   |
| 5   | Products (`screens.md:25`)                                             | PROD-01..15, X-FMT-01/02, PDOC-09                                                                                                                                               |
| 6   | API keys, account (`screens.md:26`)                                    | KEYS-01..11, ACCT-01..04, SPEC-06, PDOC-10/11                                                                                                                                   |
| 7   | Overview (`screens.md:27`)                                             | OVER-01..07, PDOC-03                                                                                                                                                            |
| 8   | Optional: playground, import history, admin keys (`screens.md:28`)     | PLAY-01..03, HIST-01..02, ADMIN-01..05, SPEC-08, PDOC-12..14                                                                                                                    |
| all | Every step                                                             | X-ERR-_, X-429-_, X-STATE-_, X-A11Y-01, X-STYLE-01, X-FSD-_, X-PROC-_, X-TEST-01, X-DATA-_                                                                                      |

---

## Internal contradictions and ambiguities between the docs

- **D1 Query errors:** `docs/PATTERNS.md:93-94` says query hooks toast `isError` in a `useEffect`. `relay/README.md:143-144` leaves "error state in the page, or a toast" as an open decision, and `domain.md:339` requires an in-page not-found state. → T0-07 must decide, and PATTERNS.md then needs updating.
- **D2 Jobs list live patching:** `screens.md:50` says rows are patched in place. `integration.md:219-221` says patch in place only when the status didn't change, and otherwise invalidate. → integration.md governs (RT-08).
- **D3 Products refetch trigger:** `screens.md:129` says "when an import, image or AI job succeeds". `integration.md:228-230` says on **any** `SUCCEEDED` event, skipping MOCK/CHARGE only when the cached type is known, so uncached successes (e.g. `pipeline.finalize`) also trigger. → RT-12 follows integration.md.
- **D4 Signed-out broadcast:** `integration.md:99-100` calls posting `signed-out` on a BroadcastChannel "Optionally". `integration.md:126-126` lists "broadcast `signed-out`" as a required sign-out step. → SESSION-09 treats it as Must.
- **D5 Idempotency-Key scope:** `relay/README.md:96-97` says "every request that starts work" carries one. `api.md:154` says only `POST /jobs` and `POST /pipelines` take it (retry and bulk retry start work but take none). → X-IDEM-01 follows api.md.
- **D6 Not-found copy:** `domain.md:339` gives `PIPELINE_NOT_FOUND` the copy "This job doesn't exist, or isn't yours." → the pipeline page needs its own wording (e.g. "This pipeline…"); the user should confirm.
- **D7 Build-order dependency:** `screens.md:21` puts the connection badge in step 1, but the socket only arrives in step 2 (`screens.md:22`). → build the badge in step 1 against a stub state, or move it to step 2.
- **D8 Bulk re-drive counts vs filters:** `screens.md:117-118` says per-tab counts come from a dry run "with that errorCode", fetched once on open. But the list also has type and date filters in the URL (`screens.md:113`): filtered counts would need refetching on every change, which the same lines forbid. → counts are per reason only and labelled so, or they refresh only on explicit action.
- **D9 Refetch-on-final scope:** `integration.md:222` says to refetch a job when its status turns final. `integration.md:223-224` and `integration.md:238-239` forbid GETting each unknown job and polling single jobs (300/min shared). Applied to jobs held only in list caches (hundreds of pipeline batches), this would spend the budget. → limit it to jobs with an active `getJob` subscription; lists are refreshed by the debounced invalidation.
- **D10 Retry of a FAILED pipeline's import:** `domain.md:70-76` and `screens.md:58` allow Retry on any dead letter. `screens.md:92-94` and `domain.md:236` say a retried import of a FAILED pipeline starts no batches, so offer a new import instead. → job details should warn (JOB-19).
- **D11 Handler response shapes:** `integration.md:44` says the login handler passes errors through as the API envelope but answers success as a bare `{ accessToken, user }`, and the `refreshSession` snippet (`integration.md:86`) reads the bare object. The body of the refresh handler's own `401`/`429`/`503` answers isn't specified. → define it in `session.md` (an envelope for errors is the natural choice).
