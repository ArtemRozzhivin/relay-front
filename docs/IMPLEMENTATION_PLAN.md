# Relay dashboard — Implementation Plan

**Status (2026-12-14, `main` at `7eb6dec`): the build is finished.** This is now the historical
build plan: it records how the dashboard was built and why. Its freeze and change requests, lanes,
waves, agent limits, PR map, task briefs and gates no longer apply. New work follows `CLAUDE.md`,
`docs/specs/` and `docs/pages/`, and reaches `main` through reviewed pull requests like any other
change. Still current:

- the decision tables: [API discrepancies](#api-discrepancies-found) (AD),
  [doc contradictions](#doc-contradictions-resolved) (DC), [the user's decisions](#decisions-needed-from-the-user)
  (U) and [lead decisions](#lead-decisions-recorded-not-asked) (L);
- [Missing from the API](#missing-from-the-api) (M1–M11), which the code's `TODO(M1)` and `TODO(M2)`
  point to;
- [Risks](#risks);
- the [requirement coverage index](#requirement-coverage-index).

Left open: F4.9 (the demo kit) is parked with its reason; F10.4 (deploy readiness) shipped on
Vercel without the U4 fix and the script CSP; the by-hand part of the G2–G9 demos was never
recorded (their e2e part runs in CI).

Companion to the Relay guide in [`docs/relay/`](relay/README.md), which says what the API does and
what the dashboard must do about it. This file sets the order of work and how a lead agent splits
it among sub-agents. It is the **PG · Dashboard** track that
`relay-api/docs/IMPLEMENTATION_PLAN.md` leaves to the owner.

Eleven milestones, F0–F10. Each ends at a gate (G0–G10): the four checks and the build on the whole
tree plus a demo against the running API.

- **F0–F1** make the repository safe for parallel work: Task 0 and the spikes, then a **contract
  freeze** (G1).
- **F2–F8** follow the build order in [`screens.md`](relay/screens.md#build-order)
  (`docs/relay/screens.md` § Build order, steps 1–7).
- **F9** holds step 8's screens: the playground, import history and admin API keys (U17,
  U17b). **F10** hardens the app and hands it over.

Conventions used below:

- Requirement IDs (`T0-01`, `SESSION-08`, …) come from the requirement catalogue this plan was
  built from, [`docs/requirements.md`](requirements.md); every ID is mapped in the
  [coverage index](#requirement-coverage-index).
- PR01–PR40 are the pull requests of the [PR map](#pr-map), a historical record; GitHub numbered
  them #6–#58.
- Citations name a doc by its path from the repo root and a section (`docs/relay/api.md` § Lists),
  or a source file by its path alone (from `relay-api/` when prefixed so): line numbers drift.
- Tables at the end: AD = API discrepancy, DC = doc contradiction, U = decision for the user,
  L = lead decision, M = gap in the API, R = risk. C = a contract frozen at G1.

---

## Progress

- [x] **F0** · Bootstrap, spikes and Task 0 — serial · G0 · #6–#9
- [x] **F1** · Contract freeze — G1, after which the shared files are frozen · #10–#20, landed by #21
- [x] **F2** · Session and app shell (build step 1) — G2, the first demo against the API · #23, #28,
      #29, #30; G2's by-hand demo not recorded
- [x] **F3** · Realtime, jobs list, job details (step 2) — G3 · #25, #26, #33, #37, #40; G3's
      by-hand demo not recorded
- [x] **F4** · New import → pipeline page (step 3) — G4 · #22, #36, #39, #42, #45; F4.9 parked;
      G4's by-hand demo not recorded
- [x] **F5** · Failed jobs: retry one, retry all (step 4) — G5 · #32; G5's by-hand demo not recorded
- [x] **F6** · Products (step 5) — G6 · #24, #41; G6's by-hand demo not recorded
- [x] **F7** · API keys and account (step 6) — G7 · #27, #31; G7's by-hand demo not recorded
- [x] **F8** · Overview (step 7) — G8 · #47; G8's by-hand demo not recorded
- [x] **F9** · Playground, import history and admin API keys (step 8) — G9 · #44, #46, #48; G9's
      by-hand demo not recorded
- [ ] **F10** · Hardening and handover — G10 · F10.1–F10.3 shipped (#50, #52–#54, #58); F10.4
      shipped on Vercel (2026-12-16); G10's coverage item is still unticked

```
F0 ─▶ F1 ═G1═▶ F2 ─▶ F3 ─▶ F4 ─▶ F5 ─▶ F6 ─▶ F7 ─▶ F8 ─▶ F9 ─▶ F10
```

Gates close in `screens.md` order, because each demo stands on the one before. Code doesn't wait:
after G1 every lane's data layer and leaf UI start together (wave W2), and only the integration and
the demo wait for the gate before them. Session (F2) is still demoed first, since every later demo
signs in.

A milestone is complete when every task **and** every _Done when_ item under it is checked. A task
is checked only after it passes the [review gate](#review-gate-per-task), and its commit on its
PR's branch carries the tick. F2–F9 are ticked at the close with one exception to that rule: their
code shipped and passed its gate checks, but nobody recorded the by-hand part of their demos.

### What each gate lets you show

Each gate is passed, and its demo shown, on the branch of the PR that completes the milestone
([Gates and PRs](#gates-and-prs)).

| Gate | Demo                                                                                                                         |
| ---- | ---------------------------------------------------------------------------------------------------------------------------- |
| G0   | The app on `:3001`; CORS from `:3001` answers; the envelope types compile; the spikes' answers are recorded                  |
| G1   | A live contract probe: real API answers match the frozen types. Nothing visible yet                                          |
| G2   | Register, sign in, reload and stay signed in, two tabs, "Sign out (all devices)", "Can't reach Relay" with Retry             |
| G3   | A job submitted with `curl` appears and moves live; cancel, retry, start over; the badge goes Reconnecting… → Live           |
| G4   | Drop a CSV and watch the pipeline run live to Completed. Then the demo kit (F4.9): a failed AI batch, fixed and retried      |
| G5   | Every failure grouped by reason; Retry one; Retry all within the caps                                                        |
| G6   | The catalogue with thumbnails, categories and tags, refreshing live during an import                                         |
| G7   | Create an API key, drive Relay from `curl` with it, revoke it                                                                |
| G8   | The overview: current pipeline, recent activity, failed count. Real data only                                                |
| G9   | The playground: a MOCK's retries, a CHARGE deduplicated; import history lists the G4 imports; an admin revokes keys by email |
| G10  | E2E journeys green against the real API; keyboard paths; docs match the code                                                 |

---

## How the lead runs this plan

### Roles

- **The lead** owns this plan and the gates, every frozen file and the CCR log, `docs/relay/**`,
  `CLAUDE.md`, the docs index, the lint, test and build config, and all communication with the
  user. The lead runs the full checks and the demos; owns the branches, the worktrees and the
  commits ([Branches, commits and pull requests](#branches-commits-and-pull-requests)); pushes and
  opens each PR without asking once it is ready (U19); never merges; and never edits `relay-api`.
- **A sub-agent** executes exactly one task from a cold brief, in the worktree of the task's PR. It
  writes only its write set, runs scoped checks, and reports back. It commits only when the lead
  tells it to.

### Contracts frozen at G1

| #   | Contract                                                                                                                                                                      | Files                                                                                                                                        | Owner task       |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| C1  | Envelope, error and page types; `Result<T>`, `RelayError`; `AuthUser`, `SignedIn` (server-safe, so `features/session-server` can use them)                                    | `src/shared/types/**`                                                                                                                        | F0.2, F1.2       |
| C2  | `API_ROUTES` (every route in api.md), `ROUTING_PATH` (every screen, optional ones too), `SESSION_ROUTES`, the socket namespace                                                | `src/shared/config/{api-routes,path-routes,session-routes}.ts`                                                                               | F1.1             |
| C3  | Error codes, the code → copy map, generic messages, HTTP status codes, timing constants                                                                                       | `src/shared/config/{api-error-codes,error-copy,messages,http,realtime}.ts`                                                                   | F1.1             |
| C4  | Transport: tag types, the base query (Bearer, header capture, re-auth), error helpers, `compactParams`                                                                        | `src/shared/api/{api,base-query,api-error,fetch-error-middleware}.ts`, `src/shared/lib/query/**`                                             | F1.2, F1.7       |
| C5  | Domain model per entity and per operation, leaf enums, `JobUpdatedEvent`, pure view logic, `@x` (`job/@x/{pipeline,product}`, `pipeline/@x/job`)                              | `src/entities/{job,pipeline,product,api-key,upload,session}/`: the `model/*.ts` F1.4/F1.5 write (not `model/index.ts`); `{lib,config,@x}/**` | F1.4, F1.5       |
| C6  | UI kit: the 12 shadcn primitives, `ErrorState`, `EmptyState`, `LoadMoreButton`, `CopyButton`, `Badge` tones, the palette and status tokens                                    | `src/shared/ui/**`, `src/app/styles/globals.css`                                                                                             | F0.3, F1.3       |
| C7  | Session client: token holder, `refreshSession`, `withSessionLock`, `sessionEnded`, `RefreshResult`, `AuthUser`/`SignedIn` re-exported from C1, the channel, the session slice | `src/shared/api/session/**`, `src/entities/session/model/session.slice.ts`                                                                   | F1.2, F1.5, F1.7 |
| C8  | Socket event → cache contract: socket factory, status slice, invalidation batcher, the rules in `realtime.md`                                                                 | `src/shared/api/realtime/**`; `docs/specs/realtime.md` except its Implementation section (F3.4 writes that)                                  | F1.6, F1.8       |
| C9  | Form and URL helpers: `applyServerFieldErrors`, `useIdempotencyKey`, `useRetryAfterCountdown`, schemas, `safeReturnPath`, formatters                                          | `src/shared/lib/{form,validation,url,date,money,jwt}/**`, `src/shared/lib/hooks/**`                                                          | F1.2             |
| C10 | Test harness: envelope MSW helpers, fixture factories, `renderWithProviders` options, polyfills, a socket.io mock                                                             | `src/__tests__/**`, `src/shared/api/msw/**`                                                                                                  | F1.9             |
| C11 | App wiring: reducers, `makeStore(preloadedState)`, the provider tree with four pass-through slots                                                                             | `src/app/store/**`, `src/app/providers/{app-provider.tsx,index.ts}`                                                                          | F1.10            |
| C12 | Generators and conventions                                                                                                                                                    | `plop/**`, `plopfile.mjs`, `docs/{PATTERNS,STRUCTURE}.md`, `.claude/**`, `CLAUDE.md`, `eslint.config.mjs`                                    | F1.11, F1.12     |

The four slots (`session-gate.tsx`, `require-session.tsx`, `redirect-if-signed-in.tsx`,
`realtime-provider.tsx`) render `children` unchanged until F2.3 and F3.4 fill them. They exist so
`app-provider.tsx` is never edited after G1.

C5 freezes only the files F1.4 and F1.5 write. New `model/*.ts` files, `model/index.ts`, `api/**`
and `ui/**` in an entity belong to the owning lane in the [hotspot table](#hotspot-ownership);
changing a C5 file needs a CCR.

### Tag contract

Single items are `{ type, id }`, lists `{ type, id: 'LIST' }`. Written down in `realtime.md` (F1.6).

| Endpoint                                                  | Provides                                    | Invalidates or writes                                                                          |
| --------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `getJobs`, `getDeadLetters` (infinite)                    | `{Job,'LIST'}`, **no** per-item tags        | —                                                                                              |
| `getJob(id)`                                              | `{Job,id}`                                  | —                                                                                              |
| `submitJob`                                               | —                                           | `{Job,'LIST'}`; upserts `getJob` from the answer                                               |
| `cancelJob`, `retryJob`                                   | —                                           | `{Job,'LIST'}`, plus `{Pipeline,pipelineId}` when set; upserts `getJob` (no `{Job,id}`: a GET) |
| `retryDeadLetters`                                        | —                                           | nothing on a dry run; otherwise `{Job,'LIST'}` and `'Pipeline'`                                |
| `countDeadLetters(filter)` (a query that POSTs a dry run) | none; `keepUnusedDataFor: 60`               | —                                                                                              |
| `getErrorReport(id)`                                      | none; `keepUnusedDataFor: 0`                | —                                                                                              |
| `getPipeline(id)`                                         | `{Pipeline,id}`                             | —                                                                                              |
| `startPipeline`                                           | —                                           | `{Job,'LIST'}`; upserts `getPipeline`                                                          |
| `getProducts` (infinite)                                  | `{Product,'LIST'}`                          | —                                                                                              |
| `getApiKeys`                                              | `{ApiKey,id}` per key and `{ApiKey,'LIST'}` | —                                                                                              |
| `createApiKey` / `revokeApiKey(id)`                       | —                                           | `{ApiKey,'LIST'}` / `{ApiKey,id}`. The secret lives only in the mutation result                |
| `getAdminApiKeys` (F9.3)                                  | `{ApiKey,'ADMIN_LIST'}`                     | —                                                                                              |
| `revokeAdminApiKeys` (F9.3)                               | —                                           | `{ApiKey,'ADMIN_LIST'}`, `{ApiKey,'LIST'}` after a revoke that worked or got no answer         |
| Socket `connect` (every one)                              | —                                           | `['Job','Pipeline','Product']`: only mounted queries refetch                                   |
| `job.updated` (through the batcher)                       | —                                           | see `realtime.md` rules; never a GET per unknown job                                           |

_Why lists carry no per-item tags: invalidating `{Job,id}` would refetch every loaded page of every
list holding that job, and `GET /jobs` shares one 300-a-minute counter across tabs
(`docs/relay/api.md` § Rate limits and 429)._

### Lanes and waves

| Lane                      | Owns after G1                                                                                                                                                                                                                                                              | Tasks                    |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| **S** · Shared (freeze)   | `src/shared/**`, `src/app/**`, `globals.css`                                                                                                                                                                                                                               | F1.1–F1.5, F1.7–F1.10    |
| **D** · Docs (lead)       | `docs/relay/**`, `docs/pages/README.md`, `CLAUDE.md`, `docs/{PATTERNS,STRUCTURE,SCRIPTS}.md`, `.claude/**`, `plop/**`, `docs/adr/**`, lint config                                                                                                                          | F1.6, F1.11–F1.13, F10.3 |
| **A** · Session & shell   | `src/features/{session-server,sign-in,register,sign-out}`, `src/entities/session/{api,model,lib}`, `src/widgets/app-shell`, `src/_pages/{login,register}`, `app/(auth)/**`, `app/(dashboard)/{layout,page}.tsx`, `app/api/session/**`, `proxy.ts`, the three session slots | F2.1–F2.7                |
| **J** · Jobs              | `src/entities/job/{api,model,ui}`, `src/widgets/jobs-table`, `src/features/{cancel-job,retry-job,download-error-report}`, `src/_pages/{jobs,job-details}`, `app/(dashboard)/jobs/**`                                                                                       | F3.1–F3.3, F3.5–F3.9     |
| **R** · Realtime          | `src/app/providers/realtime-provider.tsx`, `src/app/providers/realtime/**`                                                                                                                                                                                                 | F3.4                     |
| **P** · Import & pipeline | `src/entities/{pipeline,upload}/{api,model,ui}`, `src/features/{start-import,find-current-pipeline}`, `src/widgets/{pipeline-stages,dead-letters-table}`, `src/_pages/{new-import,pipeline}`, `public/samples/**`, `app/(dashboard)/{imports/new,pipelines}/**`            | F4.1–F4.9                |
| **F** · Failed jobs       | `src/features/redrive-dead-letters`, `src/_pages/failed-jobs`, `app/(dashboard)/failed/**`                                                                                                                                                                                 | F5.1–F5.2                |
| **C** · Catalogue         | `src/entities/product/{api,model,ui}`, `src/_pages/products`, `app/(dashboard)/products/**`                                                                                                                                                                                | F6.1–F6.3                |
| **K** · Keys & account    | `src/entities/api-key/{api,model,ui}`, `src/features/{create-api-key,revoke-api-key}`, `src/_pages/{api-keys,account}`, `app/(dashboard)/settings/**`                                                                                                                      | F7.1–F7.4                |
| **O** · Overview          | `src/_pages/overview` (from F8.1)                                                                                                                                                                                                                                          | F8.1                     |
| **X** · Step 8 screens    | `src/features/{submit-test-job,admin-revoke-api-keys}`, `src/_pages/{playground,import-history,admin-api-keys}`, their route files                                                                                                                                         | F9.1–F9.3                |
| **T** · Tests & e2e       | `src/__tests__/**`, `src/shared/api/msw/**`, `e2e/**`, `playwright.config.ts`                                                                                                                                                                                              | F1.9, F10.1              |

A wave lists the tasks that **may** run together: dependencies done, write sets disjoint. Keep **at
most 4 sub-agents in flight** (6 for doc-only or pure-`lib` tasks), counted across every worktree.
_Why: the lead reviews every diff, and more writers in one tree mean more cross-task noise in
scoped `tsc`._ Tasks of different PRs run in their PRs' own worktrees
([Branch model](#branch-model)).

```
W0   F0.1 → F0.2 → F0.3 → F0.4 → F0.5        serial, whole repo; F0.6a (lead, read-only) any time;
                                               F0.6 (lead, live) once the user's stack is up, after F0.2
W1a  F1.1 ∥ F1.3 ∥ F1.6 ∥ F1.11 ∥ F1.13
W1b  F1.2 ∥ F1.4                               need F1.1
W1c  F1.5 ∥ F1.7 ∥ F1.8                        need F1.2 (F1.7, F1.8 also F1.6)
W1d  F1.10 → F1.9  ∥  F1.12                    F1.12 needs F1.3, F1.4, F1.5 (no generator runs mid-edit)
                                               ──► G1 FREEZE
W2   F2.1 ∥ F2.2 ∥ F3.1 ∥ F3.2 ∥ F4.1 ∥ F4.3 ∥ F6.1 ∥ F7.1                       the data wave
W3   F2.3 ∥ F2.4 ∥ F2.5 ∥ F2.6 ∥ F3.3 ∥ F3.5 ∥ F3.7 ∥ F3.8 ∥ F4.2 ∥ F4.4 ∥ F6.2 ∥ F7.2
W4   F2.7 ∥ F3.4 ∥ F3.6 ∥ F3.9 ∥ F4.5 ∥ F4.6 ∥ F4.7 ∥ F5.1 ∥ F7.3 ∥ F7.4
W5   F4.8 ∥ F5.2 ∥ F6.3 ∥ F8.1 ; F4.9 once F4.8 is checked (U16: yes)
W6   F9.1 ∥ F9.2 ∥ F9.3 ∥ F10.1 ∥ F10.2 → F10.3 ; F10.4 blocked on U3, U4
```

**Merge points.** G1 unblocks every lane; G2 (a working session) unblocks every demo. F3.4, the
realtime provider, is the one task that joins three lanes: it needs the socket reactions of F3.3,
F4.1 and F6.1. In the [PR map](#pr-map) it is PR22, stacked above the three entity PRs that hold
those reactions (PR19–PR21) and the session gate it starts and stops with (PR16).

### Hotspot ownership

**Frozen since G1 (2026-12-06).** "Frozen" means no task edits it after G1; a change goes through a [CCR](#contract-change-requests-ccr),
applied by the lead alone. "→" is a hand-over once the earlier task is checked.

| File or folder                                                                                                      | Owner → next                                  | After that                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `package.json`, `package-lock.json`                                                                                 | F0.2 (scripts) → F0.3 (deps) → F0.4 (cleanup) | Frozen. A new dependency is a user decision plus a CCR; never two installs at once                                                                         |
| `eslint.config.mjs`, `steiger.config.ts`, `tsconfig.json`, `vitest.config.mts`, `next.config.ts`, `components.json` | F0.2 → F0.4 → F1.11 (session-server guard)    | Lead only                                                                                                                                                  |
| `.env.example`, `src/shared/config/env.ts`                                                                          | F0.2 → F0.4                                   | Frozen, except F10.1 adds a commented block for its `E2E_*` variables, and #51 `NEXT_PUBLIC_TEST_JOB_TYPES` (AD9)                                          |
| `src/shared/config/**`                                                                                              | F1.1                                          | Frozen                                                                                                                                                     |
| `src/shared/types/**`                                                                                               | F0.2 → F1.2                                   | Frozen                                                                                                                                                     |
| `src/shared/api/{api,api-error,fetch-error-middleware,index}.ts`                                                    | F0.2 → F1.2                                   | Frozen. F1.2 writes **every** export line of `shared/api/index.ts`, `./session` and `./realtime` included                                                  |
| `src/shared/api/base-query.ts`, `src/shared/api/session/**`                                                         | F1.2 → F1.7                                   | Frozen                                                                                                                                                     |
| `src/shared/api/realtime/**`                                                                                        | F1.2 (empty barrel) → F1.8                    | Frozen                                                                                                                                                     |
| `src/shared/lib/**` (`hooks/` and `index.ts` included)                                                              | F0.4 (`phone.ts` removal) → F1.2              | Frozen. `npx plop hook` edits `hooks/index.ts`, so it is a CCR                                                                                             |
| `src/shared/ui/**`, `src/app/styles/globals.css`                                                                    | F0.3 → F1.3                                   | Frozen. `npx plop shared-ui` and `npx shadcn add` are CCRs                                                                                                 |
| `src/__tests__/**`, `src/shared/api/msw/**`                                                                         | F0.5 (spikes, deleted) → F1.9                 | Frozen. Tests use `server.use(...)`; a lane may **add** `src/__tests__/fixtures/<new>.ts` and import it by path (`fixtures/index.ts` is the lead's)        |
| `src/app/store/**`, `src/app/providers/{app-provider.tsx,index.ts}`                                                 | F0.4 (marker) → F1.10                         | Frozen                                                                                                                                                     |
| `src/app/providers/{session-gate,require-session,redirect-if-signed-in}.tsx`                                        | F1.10 (slots) → F2.3                          | Lane A                                                                                                                                                     |
| `src/app/providers/realtime-provider.tsx`, `src/app/providers/realtime/**`                                          | F1.10 (slot) → F3.4                           | Lane R                                                                                                                                                     |
| `src/entities/job/**`                                                                                               | F1.4 → F3.1 → F3.3; `ui/**` F3.2 in parallel  | `api/job.ts` and `model/index.ts` serial within lane J (plop rewrites them)                                                                                |
| `src/entities/pipeline/**`, `src/entities/upload/**`                                                                | F1.4 / F1.5 → F4.1                            | Lane P                                                                                                                                                     |
| `src/entities/product/**`                                                                                           | F1.5 → F6.1 → F6.2                            | Lane C                                                                                                                                                     |
| `src/entities/api-key/**`                                                                                           | F1.5 → F7.1 → F9.3 (admin endpoints)          | Lane K, then X                                                                                                                                             |
| `src/entities/session/**`                                                                                           | F1.5 → F2.2                                   | Lane A                                                                                                                                                     |
| `src/widgets/app-shell/config/nav-items.ts`                                                                         | F2.6                                          | Frozen. Each F9 screen adds its entry by CCR, committed in its own PR                                                                                      |
| `app/layout.tsx`                                                                                                    | F0.4 (title)                                  | Frozen                                                                                                                                                     |
| `app/(dashboard)/layout.tsx`, `app/(dashboard)/page.tsx`                                                            | F2.7                                          | Frozen (F8.1 changes the page slice, not the route file)                                                                                                   |
| `docs/pages/README.md` (index)                                                                                      | lead                                          | Page tasks **return** their index row; the lead appends it                                                                                                 |
| `docs/relay/**`, `CLAUDE.md`, `docs/{PATTERNS,STRUCTURE,SCRIPTS}.md`, `.claude/**`, `README.md`, `.github/**`       | lead (F0.1, F0.2, F0.4, F1.11, F1.13, F10.3)  | Sub-agents report a DISCREPANCY or CCR instead of editing                                                                                                  |
| `docs/IMPLEMENTATION_PLAN.md`                                                                                       | lead                                          | Each task's commit carries its own tick; gate records go in `docs(plan)` commits; sub-agents never edit it                                                 |
| `docs/specs/<flow>.md`                                                                                              | the task that builds the flow                 | Owner lane. In the write set of every task that writes it; two tasks on one spec serialise (rule 2). `realtime.md` is C8 except its Implementation section |
| `docs/adr/**`                                                                                                       | F1.6 (0001–0004), F4.3 (0005)                 | Lead                                                                                                                                                       |
| `plop/**`, `plopfile.mjs`                                                                                           | F1.12                                         | Lead                                                                                                                                                       |
| `e2e/**`, `playwright.config.ts` (the template's Cypress files before F10.1)                                        | F0.2 / F0.4 (Cypress) → F10.1 (Playwright)    | Lane T                                                                                                                                                     |

**Generators that edit shared files** run one at a time, and only by the owner of the file they edit:

| Generator                      | Edits                                                                                                                      | Rule                                    |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `npx plop shared-ui`           | `src/shared/ui/index.ts`                                                                                                   | F0.3 / F1.3 only; a CCR afterwards      |
| `npx plop hook`                | `src/shared/lib/hooks/index.ts`                                                                                            | F1.2 only; a CCR afterwards             |
| `npx plop endpoint <entity> …` | `src/entities/<entity>/api/<entity>.ts`, `model/index.ts`; adds `model/use-<name>.ts`; lint-fixes only those three (F1.12) | The entity's current owner              |
| `npx plop redux-slice`         | `root-reducer.ts`; writes into `features/`                                                                                 | Not used (L11); removed after the build |
| `npx plop page`                | writes `app/<name>/page.tsx`, or `app/<name>/[<segment>]/page.tsx` given a segment                                         | Each page task moves its own route file |

`entity`, `feature`, `widget`, `x` and `test` only create new files and (from F1.12) lint-fix only
the files they wrote, so they are parallel-safe. Headless argument order and what to finish by hand:
`.claude/skills/fsd/SKILL.md` (corrected in F0.2 and F1.11).

**Scaffold per task** — the brief's `Scaffold:` field. Run in order; a feature's last argument is
the form flag; `page` writes `app/<name>/page.tsx` (with a segment argument,
`app/<name>/[<segment>]/page.tsx` with awaited `params`), which the task moves to the route shown. Tasks
not listed scaffold nothing, or name their commands in their own bullets (F1.4, F1.5, F2.1, F2.6,
F3.1, F3.5, F4.3).

| Task | Commands (`npx plop …`)                                                                                                                                        | Route file moves to                          |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| F2.2 | `endpoint session register mutation`                                                                                                                           | —                                            |
| F2.4 | `feature sign-in true`, `page login`                                                                                                                           | `app/(auth)/login/page.tsx`                  |
| F2.5 | `feature register true`, `page register`                                                                                                                       | `app/(auth)/register/page.tsx`               |
| F2.7 | `page overview`                                                                                                                                                | `app/(dashboard)/page.tsx`                   |
| F3.6 | `page jobs`                                                                                                                                                    | `app/(dashboard)/jobs/page.tsx`              |
| F3.7 | `feature cancel-job false`, `feature retry-job false`                                                                                                          | —                                            |
| F3.8 | `feature download-error-report false`                                                                                                                          | —                                            |
| F3.9 | `page job-details id`                                                                                                                                          | `app/(dashboard)/jobs/[id]/page.tsx`         |
| F4.1 | `endpoint pipeline get-pipeline query`, `endpoint pipeline start-pipeline mutation`, `endpoint upload create-upload-slip mutation`                             | —                                            |
| F4.2 | `feature find-current-pipeline false`                                                                                                                          | —                                            |
| F4.5 | `page new-import`                                                                                                                                              | `app/(dashboard)/imports/new/page.tsx`       |
| F4.6 | `widget pipeline-stages`                                                                                                                                       | —                                            |
| F4.7 | `widget dead-letters-table`                                                                                                                                    | —                                            |
| F4.8 | `page pipeline id`                                                                                                                                             | `app/(dashboard)/pipelines/[id]/page.tsx`    |
| F5.1 | `feature redrive-dead-letters false`                                                                                                                           | —                                            |
| F5.2 | `page failed-jobs`                                                                                                                                             | `app/(dashboard)/failed/page.tsx`            |
| F6.1 | `endpoint product get-products infinite`                                                                                                                       | —                                            |
| F6.3 | `page products`                                                                                                                                                | `app/(dashboard)/products/page.tsx`          |
| F7.1 | `endpoint api-key get-api-keys query`, `endpoint api-key create-api-key mutation`, `endpoint api-key revoke-api-key mutation`                                  | —                                            |
| F7.2 | `feature create-api-key true`, `feature revoke-api-key false`                                                                                                  | —                                            |
| F7.3 | `page api-keys`                                                                                                                                                | `app/(dashboard)/settings/api-keys/page.tsx` |
| F7.4 | `page account`                                                                                                                                                 | `app/(dashboard)/settings/page.tsx`          |
| F9.1 | `feature submit-test-job true`, `page playground`                                                                                                              | `app/(dashboard)/playground/page.tsx`        |
| F9.2 | `page import-history`                                                                                                                                          | `app/(dashboard)/imports/page.tsx`           |
| F9.3 | `endpoint api-key get-admin-api-keys infinite`, `endpoint api-key revoke-admin-api-keys mutation`, `feature admin-revoke-api-keys true`, `page admin-api-keys` | `app/(dashboard)/admin/api-keys/page.tsx`    |

### Dispatching a task

1. Every dependency is checked in this file, as the task's branch sees it: if a dependency was
   committed on the base after the branch was cut, the lead brings it in first: a rebase while the
   branch is local only, a merge of the base once it is pushed ([Branch model](#branch-model)).
2. Its write set overlaps no task in flight ([hotspot table](#hotspot-ownership)).
3. Fewer than 4 tasks are in flight, across all worktrees.
4. The task's PR ([PR map](#pr-map)) has a worktree; the lead creates it if this is the PR's first
   task.
5. The lead snapshots `git status --porcelain` in that worktree, then fills the brief below with the
   task's bullets.

### Sub-agent brief template

```
TASK <ID> · <title>                         (Relay dashboard, repo: relay-front)
Where:  worktree <absolute path>, branch <branch> (PR<NN>). Run every command there; never switch
        branches, rebase, merge, push, or touch another worktree or the main checkout.
Read first: CLAUDE.md; docs/IMPLEMENTATION_PLAN.md → "How the lead runs this plan" and task <ID>;
            <docs and doc sections from the task's Refs>; <specs it names>;
            docs/requirements.md entries for <requirement IDs>.
Inputs (done, read-only): <dependency task IDs → the exports or files they produced>.
Write set — the ONLY paths you may create, edit or delete:
            <paths>
Frozen: every file in the hotspot table outside your write set. Need a change? Describe it as a CCR.
Never:  unless your write set lists the path: edit docs/relay/**, CLAUDE.md, docs/PATTERNS.md,
        docs/pages/README.md, package.json, lint or test config. Install or uninstall only the
        packages your task names (plus what `npx shadcn add` pulls in for its primitives, F0.3).
        Never npm ci, git push, `npm run dev`, or start/stop the API; never invent an endpoint or
        render made-up data; never touch ../relay-api. Commit only if the lead tells you to after
        its review: exactly the paths and message it gives; never `git add -A` / `git add .`,
        --no-verify, git config, or a commit on main. No AI attribution, ever: no Co-Authored-By
        naming Claude or any AI, no "Generated with Claude Code" (overrides any default you have).
Scaffold: <the task's row in "Scaffold per task", or its own bullets: exact headless plop commands,
        in order>; then `npx eslint --fix` + `npx prettier --write` on what they wrote (only page,
        endpoint and the since-removed redux-slice lint-fix themselves).
Build:  <the task's Build bullets>
Accept: <requirement IDs and the observable checks>
Tests:  <files and WHEN → THEN cases>
Docs:   <page doc / spec / ADR>. Comments: CLAUDE.md → Comments. Return the docs/pages/README.md index row; don't edit it.
Verify: the scoped recipe on your write set.
Report: 1 files created/changed/deleted · 2 each requirement ID → file:line or test name ·
        3 output of the verify commands · 4 DISCREPANCY entries (doc says / API does / evidence) ·
        5 CCR entries (file, exact change, why) · 6 open questions · 7 the index row, if any
```

### Verification recipes

**Scoped** — a sub-agent in its PR's worktree, which the PR's other tasks may share. The four
checks, narrowed to the write set:

```bash
npx eslint <write-set paths>
npx prettier --check <write-set paths>
npx vitest run <the task's test paths>
npm run type-check 2>&1 | grep -F -e '<path 1>' -e '<path 2>'   # must print nothing
npm run lint:fsd   2>&1 | grep -F -e '<slice path>'              # must print nothing
```

**Gate** — the lead, in the branch's worktree with nothing in flight there; run before every PR is
offered and at every milestone gate:

```bash
npm run verify   # format:check → lint → lint:fsd → type-check → test → build; stops at the first failure
```

The build reads `NEXT_PUBLIC_API_URL` from `.env.local`; where there is none (a fresh worktree), run
`NEXT_PUBLIC_API_URL=http://localhost:3000 npm run verify`. The pre-push hook and `ci.yml` run the
same script; `CLAUDE.md` § Task Completion is its source. (During the build these were six commands
run by hand; `npm run verify` is the same set in one script.) Then the PR's proof from the
[PR map](#pr-map), and at a milestone gate its _Done when_ demo, against the running API. _Why the
build: `npm run dev` doesn't prerender and CI runs only after a push, so route, prerender and
client-boundary errors would otherwise first show at G10._

### Review gate (per task)

The lead checks all of these before ticking a task:

1. **Write set:** the `git status --porcelain` diff against the dispatch snapshot shows only
   write-set paths. Anything else is reverted and raised as a CCR.
2. **The four checks, scoped**, re-run by the lead (type-check, lint, lint:fsd, the task's tests),
   plus `prettier --check`. Every test the task added runs and passes.
3. **Acceptance trace:** each requirement ID points to code, and to a test wherever it can be tested.
4. **Rules grep** — each must print nothing for the write set:
   - `grep -rnE "['\"\`]/(auth|jobs|pipelines|uploads|products|api-keys|admin)\b" <paths> | grep -v shared/config` (no hard-coded API paths);
   - `grep -rnE "#[0-9a-fA-F]{3,8}\b|style=\{|\[[0-9.]+(px|vh|vw|rem|%)\]" <paths> --include=*.tsx` (tokens only);
   - `grep -rn "credentials: 'include'\|localStorage\|sessionStorage\|console.log" <paths>`;
   - `grep -rn "TODO(generated)" <paths>` (generator leftovers).
5. **Docs:** page doc with every applicable section of `docs/pages/README.md` § Template, plain language
   above "For developers", copy identical to C3; spec with failure at every step and **Never:**
   lines, linked from its page docs; code comments only where `CLAUDE.md` § Comments allows them
   (U22).
6. **Honesty:** no mock data, no invented endpoint, every gap in "Known limitations".
7. **Triage:** every DISCREPANCY and CCR in the report is resolved (below) before the tick.
8. **Commit, after the tick:** the lead ticks the task in this file and commits the write set with
   the tick, and any Task 0 box the task delivers, as one commit on the PR's branch
   ([Commit rules](#commit-rules)). The task counts as checked once that commit exists.

A task that fails review twice is split, or done by the lead. Never widen a write set quietly.

### Independent review (sensitive parts only)

Each sub-agent tests its own code and the parts it touches (the scoped recipe; never
`npm run build`, which is the lead's gate). That, with the review gate above, is the review for
most tasks (U21). A separate reviewer agent runs only for a sensitive or security part, **once**,
when the PR's last such task is in and before the lead opens the PR. It gets the PR's diff and the
specs, not the lead's conclusions; its confirmed findings are fixed on the same branch first.

| Part                                                                                     | Tasks           | Reviewer                                   |
| ---------------------------------------------------------------------------------------- | --------------- | ------------------------------------------ |
| Session and auth: route handlers, cookies, `proxy.ts`, gate, sign-in, register, sign-out | F2.1, F2.3–F2.6 | `security-reviewer`, then `logic-reviewer` |
| The CSV upload to S3                                                                     | F4.3, F4.4      | `security-reviewer`                        |
| API keys and admin                                                                       | F7.2, F9.3      | `security-reviewer`                        |
| Irreversible job actions: cancel and retry, bulk re-drive                                | F3.7, F5.1      | `logic-reviewer`                           |

A wider review (the `review-team` skill) runs only when the user asks for it; the user may also
review any PR with an agent of their own. Briefs never ask an agent to drive an interactive prompt,
and long commands get a timeout.

### When to serialise

Run a task alone when it writes a path in another in-flight task's write set; runs a generator
whose edits fall outside its own write set; changes `package.json` or any lint/test/build config;
applies a breaking CCR; or is a gate. A task editing `plop/**` or `plopfile.mjs` runs while no
generator runs. Changes to `app-provider.tsx`, `root-reducer.ts` or `docs/relay/**` serialise only
against tasks that read them; F1.10, F1.11 and F1.13 are exempt inside W1. A branch is rebased, or
merged into, only in its own worktree with nothing in flight there. Everything else may run in parallel.

### Contract change requests (CCR)

1. The sub-agent describes the change in its report: file, exact change, why, affected consumers.
2. The lead weighs it, applies it alone (or as a micro-task), and runs the gate checks. **Additive
   fast path:** a new file, a new export, or a new key in a copy or route map, with no existing
   signature or behaviour changed, is applied without draining: `npx eslint` and
   `npx prettier --check` on the touched files, plus
   `npm run type-check 2>&1 | grep -F <touched files>` (must print nothing).
3. The lead tells every in-flight task whose inputs changed, and appends the
   [contract change log](#contract-change-log).
4. The CCR is its own commit, on the branch the [Branch model](#branch-model) names; the branches
   above it take it in ([Updating a branch](#branch-model)) before their next dispatch.

A CCR that changes behaviour updates the spec and docs that describe it in the same step.

### When the API disagrees with the docs mid-task

The rule (`docs/relay/README.md` § Rules that hold everywhere, `CLAUDE.md` § Project Docs): **the API wins, `docs/relay/`
is corrected, the user is told.**

1. **Sub-agent:** codes to the API's behaviour **only** with evidence — a `relay-api/src/…:line` or
   a captured answer from the running API. Otherwise it codes to `docs/relay/`. Either way it
   reports a DISCREPANCY and never edits `docs/relay/` or `relay-api`.
2. **Lead:** confirms by reading the API source (read-only) or with `curl` against the running API.
3. **Lead:** corrects `docs/relay/` in a `docs(relay)` commit on the branch where it was found
   (the same change, as `CLAUDE.md` asks), appends the row to
   [API discrepancies found](#api-discrepancies-found), and queues a note for the user.
4. **Lead:** raises a CCR when a frozen contract changes.
5. **If the gap blocks a screen** (X-STATE-03, `docs/relay/screens.md` (intro)): stop that task, ask
   the user. Never invent a route or data.

### Demo environment

- **The API stack** (`docs/relay/README.md` § Run both locally): in `../relay-api`, `docker compose up -d`,
  `npm run start:dev`, `npm run start:worker:dev`. The user starts it, or the lead does with the
  user's OK. Never change `relay-api` files or its `.env`. For the demo kit (F4.9, U16) the user
  starts the local worker with `FAKE_LLM_DIRECTIVES=true`.
- **CORS preflight** (fails as a network error otherwise; `relay-api/.env.example` ships
  `http://localhost:3000`):

  ```bash
  curl -si -X OPTIONS http://localhost:3000/jobs -H 'Origin: http://localhost:3001' \
    -H 'Access-Control-Request-Method: GET' | grep -i '^access-control-allow-origin'
  ```

  It must print `http://localhost:3001`; otherwise ask the user to set `CORS_ORIGINS`.

- **One demo account**, registered once (5 registrations an hour per address, and locally every
  account shares `::1`). Credentials stay in the lead's notes, never committed. Admin demos need the
  user to promote an account (`docs/relay/README.md` § Run both locally).
- **The dashboard:** `npm run dev` on `http://localhost:3001` after F0.2. Only the lead runs it, in
  one worktree at a time (the branch being demoed): the API's CORS allows that one origin.

### Branches, commits and pull requests

U14 (answered 2026-12-04): agents commit; the user reviews every pull request; a PR is a **logical
part of the system** (a feature, or a coherent piece of infrastructure), not a milestone, so there
are more PRs than milestones. `CLAUDE.md` § Commits & Pull Requests holds the rules every agent
sees; this section is how the lead applies them.

#### PR map

**Historical (2026-12-14):** the map is the plan the build started from, not a record of what
shipped, and it was not rebuilt. It doesn't match GitHub: the pull requests are numbered #6–#58
there, with no column here to tie the two; F4.2 (#36) and F3.9 (#37) left their rows for PRs of
their own; several merged PRs have no row (#21, which landed the stack #8–#20, and #35, #38, #43,
#49, #51, #55–#57); and from W2 on, PRs targeted `main` once their dependencies had merged instead
of stacking in one chain (L28). [Progress](#progress) names each milestone's GitHub PRs;
`gh pr list --state merged` has the rest.

Every task belongs to exactly one PR; the three F0 tasks that commit nothing have none. The user
merges each with a merge commit (U20), which keeps its task commits. PRs are listed in review order
and **stack**: each one's base is the PR listed above it, so a task's dependencies are always in its
own PR or on its base chain, and the branch that completes a milestone holds every earlier gate.
From W2 on, a PR whose dependencies are all merged (or in an open PR below it that it doesn't need)
targets `main` directly; it stacks on another PR only when it needs that PR's code. The Base column
is the stacking order when stacking is needed. **Gn** marks the PR whose branch passes that gate.
Every PR also passes the gate recipe before it is offered.

| PR    | Title                                                                           | Branch                    | Tasks             | Base   | The reviewer gets                                                                                                                                            | Proof                                                                                                       |
| ----- | ------------------------------------------------------------------------------- | ------------------------- | ----------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| PR01  | `docs: add the relay guide, requirements and implementation plan`               | `docs/relay-guide`        | F0.1              | `main` | The docs every task reads: `docs/relay/**`, `docs/requirements.md`, this plan, and the doc edits already in the tree (the `CLAUDE.md` rules included)        | `npm run format:check`; the F0.1 baseline in the body                                                       |
| PR02  | `chore: wire the template to the relay api contract`                            | `chore/task-0-wiring`     | F0.2              | PR01   | Task 0's blocking group as one change: port 3001, `NEXT_PUBLIC_API_URL`, Relay's envelope types and `api-error.ts`, the corrected skill and template         | `api-error.test.ts`; `npm run dev` serves `:3001`                                                           |
| PR03  | `feat(ui): add the shadcn primitives and socket.io-client`                      | `feat/ui-primitives`      | F0.3              | PR02   | Task 0 items 8–9: twelve primitives in the kit's folder shape, `socket.io-client@~4.8.4`                                                                     | Progress, tabs and select tests; the `package.json` diff                                                    |
| PR04  | `chore: remove the template leftovers and turn on ci`                           | `chore/task-0-cleanup`    | F0.4              | PR03   | Task 0's cleanup, apart from the blocking group as `docs/relay/README.md` § Task 0 asks: name, README, title, dead files and packages, `// plop:reducer`, CI | **G0**                                                                                                      |
| —     | no PR                                                                           | —                         | F0.5, F0.6a, F0.6 | —      | Nothing: the spikes are deleted; F0.6a and F0.6 write only the lead's notes                                                                                  | Their findings reach F1.6, F1.9, F1.12, F1.13                                                               |
| PR05  | `docs(relay): correct the relay guide against the api source`                   | `docs/relay-corrections`  | F1.13             | PR04   | AD1–AD8, DC12–DC15 and the deployment facts fixed in `docs/relay/`, each claim citing `relay-api/src/…:line`                                                 | `npx prettier --check docs/relay`; the citations                                                            |
| PR06  | `docs(specs): add the session and realtime specs and adrs 0001-0004`            | `docs/contract-specs`     | F1.6              | PR05   | The two specs four lanes code against, and the four ADRs, before any code that follows them                                                                  | `npx prettier --check docs/specs docs/adr`                                                                  |
| PR07  | `feat(shared): add relay config, transport, errors and form helpers`            | `feat/shared-transport`   | F1.1, F1.2        | PR06   | C1–C4 and C9: routes, codes and copy, timings, the base query, `RelayError`, `Result<T>`, form and URL helpers, the two hooks                                | Base-query, error, route and copy tests                                                                     |
| PR08  | `feat(ui): complete the ui kit with the relay palette and status tones`         | `feat/ui-kit`             | F1.3              | PR07   | C6: the recommended palette (U1), seven AA status tones, `Badge` tones, `ErrorState`, `EmptyState`, `LoadMoreButton`, `CopyButton`, three fixes              | The contrast test; badge and error-state tests                                                              |
| PR09  | `feat(entities): add the relay domain models and view logic`                    | `feat/entity-models`      | F1.4, F1.5        | PR08   | C5: job, pipeline, product, API-key, upload and session models, labels, `@x`, the session slice                                                              | The `domain.md` § Statuses table tests; `@x` passes lint                                                    |
| PR10  | `feat(session): add the session client with refresh lock and re-auth`           | `feat/session-client`     | F1.7              | PR09   | C7: `refreshSession` under the Web Lock, the cross-tab channel, retry-once re-auth in the base query                                                         | Two-tab lock and concurrent-401 tests                                                                       |
| PR11  | `feat(realtime): add the socket factory, status slice and invalidation batcher` | `feat/realtime-transport` | F1.8              | PR10   | C8's code: the socket with a live token, the five connection states, one batcher with per-tag windows                                                        | Batcher dedupe and window tests                                                                             |
| PR12  | `feat(app): wire the store and the provider tree with empty slots`              | `feat/app-wiring`         | F1.10             | PR11   | C11: `makeStore`, three reducers, the provider tree, four pass-through slots that later tasks fill                                                           | Reducer and provider tests                                                                                  |
| PR13  | `test(shared): add the relay test harness`                                      | `test/harness`            | F1.9              | PR12   | C10: envelope MSW helpers, fixtures shaped like the F0.6 samples, `renderWithProviders`, polyfills, the socket.io mock                                       | `harness.test.tsx`                                                                                          |
| PR14  | `chore(plop): align the generators and conventions with the contracts`          | `chore/conventions`       | F1.11, F1.12      | PR13   | C12: PATTERNS, STRUCTURE and skill updates, the `session-server` lint guard, generators that emit the frozen shapes                                          | The F1.12 probe                                                                                             |
| PR14a | `refactor: keep comments only where the code needs them`                        | `refactor/trim-comments`  | — (U22)           | PR14   | Comments only: informational comments and TSDoc removed, one-line whys kept                                                                                  | Each changed file's AST printed without comments equals its base; **G1** (freeze, live contract probe)      |
| PR15  | `feat(session): add the session route handlers and proxy`                       | `feat/session-handlers`   | F2.1              | PR14a  | This repo's own API: login, refresh and logout handlers, the `relay_rt` cookie (`__Host-relay_rt` in production), the `Origin` check, `proxy.ts`             | Node-env handler tests; `curl -i` the login handler with an `Origin`: `HttpOnly` cookie, no refresh token   |
| PR16  | `feat(session): add the session runtime and the session gate`                   | `feat/session-gate`       | F2.2, F2.3        | PR15   | The browser half of the session: sign-in, register and sign-out hooks, start-up and proactive refresh, cross-tab sign-out, the route guards                  | Strict-Mode one-refresh, broadcast and sign-out-order tests                                                 |
| PR17  | `feat(session): add the sign-in and register pages`                             | `feat/sign-in-register`   | F2.4, F2.5        | PR16   | `/login` and `/register` with every error copy, the 429 countdown, safe return paths; two page docs                                                          | Register → signed in; wrong password → the exact copy                                                       |
| PR18  | `feat(shell): add the app shell, sign-out and the dashboard layout`             | `feat/app-shell`          | F2.6, F2.7        | PR17   | Nav, the connection badge (silent until PR22), the user menu, "Sign out (all devices)", the signed-in layout, the overview stub                              | **G2**                                                                                                      |
| PR19  | `feat(jobs): add the job endpoints, event merge and job ui pieces`              | `feat/job-entity`         | F3.1, F3.2, F3.3  | PR18   | The job entity's runtime: cursor lists, action transport with `Idempotency-Key`, the R1–R7 cache merge, badges and views                                     | "200 events → no requests"; cursor and upsert tests                                                         |
| PR20  | `feat(pipeline): add the pipeline and upload data layer`                        | `feat/pipeline-entity`    | F4.1              | PR19   | `getPipeline`, `startPipeline`, the upload slip, the unfinished-pipeline reaction, `PipelineStatusBadge`                                                     | The reaction table tests                                                                                    |
| PR21  | `feat(products): add the product data layer and product ui pieces`              | `feat/product-entity`     | F6.1, F6.2        | PR20   | `getProducts`, the SUCCEEDED reaction, the loaded-pages selector, thumbnails that survive re-signed URLs                                                     | Reaction and thumbnail `onExpired` tests                                                                    |
| PR22  | `feat(realtime): add the realtime provider`                                     | `feat/realtime-provider`  | F3.4              | PR21   | The one join of lanes J, P, C and A: the socket follows the session; every reaction batched under L26                                                        | Burst tests; signed in, the badge shows Live; API restarted → Reconnecting… → Live                          |
| PR23  | `feat(jobs): add cancel, retry and error-report actions`                        | `feat/job-actions`        | F3.7, F3.8        | PR22   | Cancel, Retry, Start over and the report download, with `job-actions.md` and its **Never:** lines                                                            | 409 → refetch, warning-confirm and fresh-link tests                                                         |
| PR24  | `feat(jobs): add the jobs list page`                                            | `feat/jobs-pages`         | F3.5, F3.6        | PR23   | `/jobs` with URL filters and Load more; `/jobs/[id]` with every field and action; two page docs                                                              | **G3**                                                                                                      |
| PR25  | `feat(imports): add csv checks, the s3 uploader and the start-import flow`      | `feat/start-import`       | F4.3, F4.4        | PR24   | The import feature without its page: CSV checks in the browser, XHR upload to the slip, the submit state machine; `csv-import.md`, ADR 0005                  | Order, same-key retry and `AccessDenied` tests                                                              |
| PR26  | `feat(imports): add the new-import page and the sample csv`                     | `feat/new-import-page`    | F4.5              | PR25   | `/imports/new` with the current-pipeline lookup and hint, the sample CSV with the U15 links                                                                  | The sample starts a pipeline (`/jobs` shows the import; its page is PR27); a semicolon CSV sends no request |
| PR27  | `feat(pipeline): add the pipeline page with stages and failed batches`          | `feat/pipeline-page`      | F4.6, F4.8        | PR26   | `/pipelines/[id]`: live stages, failed batches by scan, the summary retry, the AI cost when complete; `pipeline.md`                                          | The sample runs live to Completed; worker stopped 40 s → the page stays calm                                |
| PR28  | `docs(demo): add the failed-ai-batch demo kit`                                  | `docs/demo-kit`           | F4.9              | PR27   | `docs/demo.md`, two CSVs and a README link: a failed AI batch, fixed and retried in three minutes                                                            | **G4**, the kit's story included, on the user's local worker with `FAKE_LLM_DIRECTIVES=true`                |
| PR29  | `feat(failed): add the failed-jobs page with retry all`                         | `feat/failed-jobs`        | F4.7, F5.1, F5.2  | PR28   | `/failed`: reason tabs with counts, Retry one, the capped Retry-all loop with Resume; `dead-letter-redrive.md`                                               | **G5**                                                                                                      |
| PR30  | `feat(products): add the products page`                                         | `feat/products-page`      | F6.3              | PR29   | `/products` with Load more, live refresh, the loaded-rows filter, the detail modal                                                                           | **G6**                                                                                                      |
| PR31  | `feat(api-keys): add api key creation, revocation and the keys page`            | `feat/api-keys`           | F7.1, F7.2, F7.3  | PR30   | `/settings/api-keys`: the secret shown once, one active key, revoke behind a confirm; `api-keys.md`                                                          | Create → `curl` with the key → 200; revoke → 401                                                            |
| PR32  | `feat(account): add the account page`                                           | `feat/account`            | F7.4              | PR31   | `/settings`: email, role, `createdAt` when known, sign out of every device                                                                                   | **G7**                                                                                                      |
| PR33  | `feat(overview): complete the overview`                                         | `feat/overview`           | F8.1              | PR32   | `/` from real data: the current pipeline, recent activity, the failed count                                                                                  | **G8**                                                                                                      |
| PR34  | `feat(playground): add the test-job playground`                                 | `feat/playground`         | F9.1              | PR33   | `/playground`: MOCK and CHARGE forms, one key per submit, `deduplicated` shown; its nav entry                                                                | A MOCK with `failureRate: 0.5` retries; the same CHARGE twice is deduplicated                               |
| PR35  | `feat(imports): add the import history page`                                    | `feat/import-history`     | F9.2              | PR34   | `/imports`: one page of imports with their pipelines (N+1, labelled); its nav entry                                                                          | Import history lists the G4 imports, each linked to its pipeline                                            |
| PR36  | `feat(admin): add the admin api keys page`                                      | `feat/admin-api-keys`     | F9.3              | PR35   | An `ADMIN`-only page over every account's keys: filters, a dry run, bulk revoke behind a typed phrase                                                        | **G9** · Promoted account: dry run, then revoke by email; a `USER` sees no entry                            |
| PR37  | `test(e2e): add playwright journeys against the real api`                       | `test/e2e`                | F10.1             | PR36   | Session, jobs, failed and API-key specs (the import one on demand) against the running stack                                                                 | `npm run e2e` green                                                                                         |
| PR38  | `fix: close the states and accessibility sweep findings`                        | `fix/states-a11y-sweep`   | F10.2             | PR37   | One `fix(<scope>)` commit per finding: states, keyboard paths, focus, labels, both themes                                                                    | The sweep's per-page list, both themes                                                                      |
| PR39  | `docs: sweep the docs and hand over`                                            | `docs/handover`           | F10.3             | PR38   | Page docs equal to the pages, Task 0 all ticked, README and SCRIPTS current, the CCR log closed                                                              | **G10** while F10.4 is parked                                                                               |
| PR40  | `chore(deploy): prepare the production build` — **done 2026-12-16**             | `chore/deploy`            | F10.4             | PR39   | The production `NEXT_PUBLIC_API_URL`, hosting, the CI env, a hosting ADR                                                                                     | `npm run build` with the production env; **G10** once F10.4 is done                                         |

F3.9 left PR24 (2026-12-07): the job details page needs PR20 (pipeline data) and PR23 (job actions),
so it gets its own PR once both have merged; PR24 ships the jobs list alone.

F4.7 moved from PR27 to PR29 (2026-12-07): the failed-jobs page needs the dead-letters table, which needs
F3.7 alone, so PR29 stacks on PR23 (job actions) and PR27 builds on it once PR22 and PR29 have merged.

F4.2 left PR26 (2026-12-07): the products page, the overview and the new-import page all need the
current-pipeline lookup, so it ships alone first (PR26a) and none of them stacks on PR25's import flow.

What shipped after PR36 (2026-12-09 to 12-10), all merged:

- **PR37** as #52 (`test(e2e): add playwright journeys against the real api`) and #54 (the suite in CI).
- **PR38** as #50 (page states) and #53 (accessibility).
- **Outside the map:**
  - #49: every mocked answer checked against the API's OpenAPI.
  - #51: `NEXT_PUBLIC_TEST_JOB_TYPES`, after the API put MOCK and CHARGE behind `TEST_JOB_TYPES`.
  - #55: job and pipeline events that land before an answer or a first read; found by e2e in Firefox.
  - #56 and #57: two flaky tests.
- **PR39** is `docs/handover`. **PR40** became the hosting docs once U3 was answered (2026-12-16).

_Why the freeze is ten PRs (PR05–PR14):_ each holds one or two contracts a reviewer can read on its
own; a single freeze PR would be the project's largest diff. _Why F3.4 is its own PR:_ it is the
only task joining lanes J, P, C and A, so PR22 sits above the three entity PRs whose reactions it
batches (PR19–PR21) and the session gate whose status starts and stops the socket (PR16). That pulls
the pipeline and product data layers (PR20, PR21) in before G3; their pages follow after it. Data
and UI split only where an entity's runtime is a seam other lanes stand on (jobs, pipeline,
products); the session splits by side: server (PR15), browser runtime (PR16), pages (PR17), shell
(PR18).

#### Branch model

- **`main` is never committed to.** It moves only when the user merges a PR. The main checkout stays
  on `main`, for fetching and managing worktrees. The one exception is PR01: its docs are already
  in that tree, uncommitted, so the lead cuts `docs/relay-guide` there and commits; the checkout
  returns to `main` once PR01 merges.
- **One branch per PR**, named in the map; its prefix is the title's type. It starts from its base:
  `main` once the base PR is merged, otherwise the base PR's branch. That is a stacked PR, and its
  body says "Based on #N".
- **Starting early.** A PR may start before its base PR is finished, or before the base's branch
  exists, once every dependency of its first tasks is committed on its base chain: its branch is cut
  from the highest branch of that chain that exists. This keeps the waves parallel across PRs.
- **Updating a branch** when its base moves, in the branch's own worktree with nothing in flight
  there, bottom-up through the stack. Which command depends on whether the branch is pushed, because
  `CLAUDE.md` allows a force-push only after a rebase onto a merged base:
  - **Local only** (an early branch moving up to its real base, a CCR lower down, the last step
    before it is offered): `git rebase --onto <new base> <old base tip> <branch>`. `<old base tip>`
    is the commit the branch sits on: the lead records it at the cut and before each rebase (the
    parent of the branch's first own commit; every commit's body names its task).
  - **Pushed, an open PR** (a CCR or a review fix lower down): `git merge <base branch>`, then a
    plain push. Never a rebase here, so never a force-push. The default merge message passes
    commitlint.
  - **Its base was merged** (with a merge commit, U20): nothing to rebase, since the branch's
    commits already sit on top of `main`'s new parent. Retarget the PR to `main` (GitHub does it
    when the merged branch is deleted, otherwise `gh pr edit <n> --base main`).

  Write sets are disjoint across PRs, so replays and merges are mechanical; on the lead-owned shared
  lines (plan ticks, the CCR log, the `docs/pages/README.md` index) both sides are kept.

- **Worktrees.** Each PR in progress has its own worktree, made with `/worktree-new <branch> <start>`
  (`.claude/commands/worktree-new.md`): a sibling folder `../relay-front.worktrees/<slug>`, the slug
  being the branch name with `/` turned into `-`, with the env files copied and dependencies
  installed. Outside the repo, no ESLint, Steiger, `tsc` or Vitest run ever scans it (`.gitignore`
  keeps `.claude/worktrees/` only as a safety net). `/worktree-remove` deletes it once the PR is
  merged. A serial stretch (PR02–PR04, or a lane whose next PR starts after the previous one is
  done) may reuse one worktree, cutting the next branch with `git switch -c`; a branch that needs
  work again gets a worktree back with `/worktree-new <branch>`.
- **Inside one worktree**, tasks follow the waves, the write sets and the
  [dispatch rules](#dispatching-a-task) as before.
- **CCRs after G1.** A CCR that corrects a contract (a wrong type, a changed signature or
  behaviour) lands on the branch of the PR that last wrote the file (its last owner in the
  [hotspot table](#hotspot-ownership): `base-query.ts` → PR10), while that PR is unmerged; every
  branch above it then takes it in, as in Updating a branch. An additive CCR that only the requesting PR uses (a nav entry, a
  new copy key), and any CCR whose owning PR is merged, lands in the requesting PR. Each PR body
  lists the CCRs it carries.

#### Commit rules

1. **One commit per task**, after it passes the [review gate](#review-gate-per-task): its write set,
   its tick in this plan, and the Task 0 box in `docs/relay/README.md` it delivers, if any. The lead
   commits; a sub-agent commits only when the lead tells it to after review, and only as the sole
   writer in its worktree.
2. **Stage by explicit path**, the paths the review gate saw. Never `git add -A`, `git add .` or
   `git commit -a`; `git diff --cached --name-only` must list exactly those paths.
3. **Message:** `type(scope): subject`, with `CLAUDE.md`'s types and an imperative, lowercase
   subject. Scopes: `shared`, `ui`, `entities`, `app`, `session`, `shell`, `realtime`, `jobs`,
   `pipeline`, `imports`, `failed`, `products`, `api-keys`, `account`, `overview`, `playground`,
   `admin`, `e2e`, `deps`, `plop`, `relay`, `specs`, `plan`, `demo`, `docs`, `ci`, `deploy`. The
   body names the task and its requirement IDs (`Task: F3.1 · JOBS-01, X-IDEM-01`).
4. **No AI attribution, anywhere:** no `Co-Authored-By:` naming Claude or any AI, no "Generated
   with Claude Code" line, in commits or PR bodies, whatever a tool's default says. The author is
   the user's configured git identity; nobody runs `git config`.
5. **Never `--no-verify`, never on `main`.** `.husky/pre-commit` runs lint-staged and a
   whole-worktree `npm run type-check`, so while other tasks are in flight in the same worktree the
   commit waits until their files type-check. A failing hook is fixed, not skipped.
6. **Other commits** follow the same rules, one concern each: a CCR (`… (CCR-n)`), a `docs/relay/`
   correction (`docs(relay): …`), a gate record (`docs(plan): pass gN`), a fix from the user's
   review.

#### PR lifecycle

1. **Ready.** Every task of the PR is checked. The lead rebases the branch, not yet pushed, onto its base's tip, runs
   the [gate recipe](#verification-recipes) on it and the map's proof (PR01, which changes no code,
   reports the F0.1 baseline instead). On a gate PR it runs the gate's _Done when_ and demo too and
   records them in a `docs(plan): pass gN` commit.
2. **Body**, from `.github/pull_request_template.md` (F0.4 adds its Requirements, How to check and
   Based on sections; PR01–PR03 add them by hand): What & why (the part of the system, its tasks,
   the decisions it rests on), the Type box matching the title, the checklist ticked truthfully, the
   requirement IDs delivered, How to check (the proof's steps, the gate demo if any), "Based on #N"
   for a stacked PR, the CCRs and AD notes it carries. No AI attribution.
3. **Push and open.** Under the user's standing permission (U19, 2026-12-04) the lead doesn't ask:
   `git push -u origin <branch>` (`.husky/pre-push` runs the full gate), then
   `gh pr create --base <base branch> --title '<title>' --body-file <file>`, and tells the user the
   PR's link. Later pushes to an open PR are plain pushes (fix commits, merges of its base);
   `git push --force-with-lease` only after a rebase onto a merged base, which merge commits make
   unnecessary (step 5), and only for the lead's own feature branches. Never `gh pr merge`, never a push to `main`.
4. **Review.** The user reviews. Requested changes are new commits on the branch, under the same
   rules; the open branches above it merge it in.
5. **Merge.** The user merges, with a merge commit (U20). The lead never merges. Then the main
   checkout updates `main`; the next PR's base becomes `main` (GitHub retargets it when the merged
   branch is deleted, otherwise `gh pr edit <n> --base main`), with no rebase; the merged PR's
   worktree goes with `/worktree-remove`.

#### Gates and PRs

Gates stay milestone checkpoints. A gate passes on the branch of the PR that completes its milestone
(**Gn** in the map), which holds every earlier gate's work because the stack follows gate order;
the gate demo is that PR's How to check. Other PRs pass the gate recipe and their own proof, so each
PR can merge once the PRs below it have.

---

## Testing policy

**Tests are written with the code they cover, in every task.** Each task names its test files; it
isn't done until they pass. `npm run verify` passes at every gate (X-PROC-01). Test names follow
WHEN → THEN (`.claude/agents/test-writer.md` § Structure & naming).

| Scope                                                                                                                | Written when       | Runner and how                                                                                                                                                                                                                                                                                                                                                                                                              |
| -------------------------------------------------------------------------------------------------------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pure logic: status → badge, allowed actions, stage counts, CSV checks, header byte maths, copy map, the redrive loop | With the unit      | Vitest; fake timers where time matters                                                                                                                                                                                                                                                                                                                                                                                      |
| Transport and session client: base query, re-auth, `refreshSession`, header capture                                  | F1.2, F1.7         | Vitest + MSW at `${NEXT_PUBLIC_API_URL}` and at `http://localhost:3001/api/session/*` (jsdom URL); envelopes inline until F1.9's helpers exist; a test-local `navigator.locks` fake (`vi.stubGlobal`)                                                                                                                                                                                                                       |
| Entity API + model hooks                                                                                             | With each endpoint | `renderHookWithProviders`, a real store, MSW returning Relay envelopes; assert query strings, headers, tags, shaped returns                                                                                                                                                                                                                                                                                                 |
| Socket → cache merge and reactions                                                                                   | F3.3, F4.1, F6.1   | Real store seeded through `upsertQueryData` / MSW-backed `initiate`; dispatch events; fake timers for the batcher                                                                                                                                                                                                                                                                                                           |
| Realtime provider                                                                                                    | F3.4               | `vi.mock('socket.io-client')` with the F1.9 fake socket and its separate Manager (`socket.io`); never mounted by `renderWithProviders`                                                                                                                                                                                                                                                                                      |
| Features, widgets, pages                                                                                             | With the slice     | RTL + `userEvent.setup()` + MSW; the nuqs testing adapter; `next/navigation` mocked; exact copy from the page doc                                                                                                                                                                                                                                                                                                           |
| Session route handlers, `proxy.ts`                                                                                   | F2.1               | `// @vitest-environment node`; build a `NextRequest`, call the handler, MSW for the API                                                                                                                                                                                                                                                                                                                                     |
| S3 uploader                                                                                                          | F4.3               | MSW on a fake bucket URL (XHR interception proven by spike S2); progress maths tested on its own                                                                                                                                                                                                                                                                                                                            |
| End-to-end                                                                                                           | F10.1              | Playwright (`npm run e2e`) in Chromium, Firefox and WebKit, axe audits in Chromium, against the **real** API (:3000) and app (:3001); each test registers its own account; the API runs with `RATE_LIMITS=false` and `TEST_JOB_TYPES=true`, the app with `NEXT_PUBLIC_TEST_JOB_TYPES=true`; the import journey only with `E2E_RUN_IMPORT=1`. CI runs it in `e2e.yml` against relay-api pinned at `RELAY_API_REF` (ADR 0006) |
| Demo checks                                                                                                          | Every gate         | The lead, by hand, following the milestone's _Done when_                                                                                                                                                                                                                                                                                                                                                                    |

Coverage thresholds stay at 0 (`vitest.config.mts`); the requirement trace in each review is the
bar. CI runs the gate's checks (`ci.yml`) and the e2e suite (`e2e.yml`) on every pull request; L17
is superseded. Cypress, named in F0's tasks, came with the template; F10.1 replaced it with
Playwright ([ADR 0006](adr/0006-playwright-for-e2e.md)).

---

# F0 · Bootstrap, spikes and Task 0

**Goal:** the template is wired to Relay as Task 0 asks, the unknowns that would break the freeze are
answered by throwaway spikes, and the live API is checked from `:3001` — before anything runs in
parallel.
**Refs:** `docs/relay/README.md` § Run both locally, § Task 0 · T0-01..17 · X-ENV-01/02 ·
X-PROC-01
**Lanes:** serial (W0). Every task touches repo-wide files.

**Task 0 checklist → change → task** (`docs/relay/README.md` § Task 0):

| #   | Item                | Exact change (evidence)                                                                                                                                                                                                                             | Task         |
| --- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 1   | Port 3001           | `-p 3001` on `dev`, `dev:https`, `start` (`package.json`); Cypress `baseUrl` (`cypress.config.ts`); compose ports (`docker-compose.yml`); README; drop the note at `docs/SCRIPTS.md` § Development                                                  | F0.2         |
| 2   | `.env.example`      | `NEXT_PUBLIC_API_URL=http://localhost:3000` with a comment naming the Relay API (`.env.example`); required in `env.ts` (L4); also in Vitest `test.env`                                                                                              | F0.2         |
| 3   | Envelope types      | Rewrite `src/shared/types/api-response.ts` to Relay's shapes (`docs/relay/api.md` § The envelope); export from `types/index.ts`                                                                                                                     | F0.2         |
| 4   | `api-error.ts`      | `api-error.ts`: top-level `requestId`, no `category`, `details: string[]`; `parseValidationDetails`. Header fallback comes with the base query                                                                                                      | F0.2, F1.2   |
| 5   | Teaching material   | `.claude/skills/fsd/SKILL.md` (a Relay-contract block; correct its generator notes), `plop/templates/entity/model/entity.ts.hbs` → `id: string`, comment examples in `api-routes.ts`, `path-routes.ts`, `msw/handlers.ts`                           | F0.2         |
| 6   | `HTTP_STATUS_CODES` | `src/shared/config/http.ts` + 202, 413, 415, 422, 503                                                                                                                                                                                               | F1.1         |
| 7   | Query failures      | U2 → inline `ErrorState`; recorded in PATTERNS; middleware copy (`fetch-error-middleware.ts`)                                                                                                                                                       | F1.2/3/11/12 |
| 8   | Shared UI           | `npx shadcn add input label textarea select checkbox table badge card tabs tooltip dropdown-menu progress`, each moved into `src/shared/ui/<name>/`; no `dialog`                                                                                    | F0.3         |
| 9   | `socket.io-client`  | `npm install socket.io-client@~4.8.4` (server: `relay-api/package.json`)                                                                                                                                                                            | F0.3         |
| 10  | Status colours      | The recommended palette (U1): zinc base, violet brand, seven `--status-*` tones, light and dark                                                                                                                                                     | F1.3         |
| 11  | Name, README, title | `package.json` → `relay-front`; `README.md`; `app/layout.tsx`                                                                                                                                                                                       | F0.4         |
| 12  | Leftovers           | Delete `cypress/e2e/home.cy.ts`, `projectId` (`cypress.config.ts`), `cypress/fixtures/example.json`, `src/shared/lib/validation/phone.ts`; remove `cmdk`, `embla-carousel-react`, `input-otp`, `@types/qs` (`package.json`) unless item 8 needs one | F0.4         |
| 13  | `// plop:reducer`   | Inside `combineReducers({…})` in `src/app/store/root-reducer.ts` (removed after the build, with the `redux-slice` generator)                                                                                                                        | F0.4         |
| 14  | MSW base URL        | Vitest `test.env` (F0.2); envelope helpers and handlers (F1.9)                                                                                                                                                                                      | F0.2, F1.9   |
| 15  | CI                  | Uncomment `.github/workflows/ci.yml`, Node 24, `NEXT_PUBLIC_API_URL` set; four checks + build; no e2e                                                                                                                                               | F0.4         |
| 16  | Dockerfile          | Leave alone; README says not to rely on it (fixed after the build: a staged `npm ci` build, run as `node`, no `.env` copied)                                                                                                                        | F0.4         |

### Tasks

- [x] **F0.1 · Install, baseline, `@x` probe** · lead · deps — · W0 · whole repo
  - **Do:**
    - **Done by the lead on 2026-12-04:** `CLAUDE.md` links this plan and `docs/requirements.md` in
      "Where to find the full rules" and carries the commit and PR rules. Nothing to do.
    - **PR01, first:** in the main checkout, `git switch -c docs/relay-guide`; stage by path the docs
      that sit there uncommitted (at planning time: `CLAUDE.md`, `README.md`,
      `docs/{PATTERNS,SCRIPTS,STRUCTURE,IMPLEMENTATION_PLAN,requirements}.md`,
      `docs/pages/README.md`, `docs/specs/README.md`, `docs/relay/**`); check that
      `git diff --cached --stat` holds nothing else; commit with PR01's title
      ([Commit rules](#commit-rules)). The main checkout stays on that branch, so the docs stay where
      the user reads them, until PR01 merges. Every later branch descends from it. F0.1's own tick
      follows on that branch in a `docs(plan)` commit once the steps below are done.
    - `npm ci` (`node_modules` is absent; the lockfile is present). Record `node -v`; the API pins
      Node 24.
    - Run `type-check`, `lint`, `lint:fsd`, `test`, `format:check`; keep the output in the lead's
      notes as the baseline.
    - **`@x` probe:** a throwaway `src/entities/zz-a/@x/zz-b.ts` imported from
      `src/entities/zz-b/index.ts`; run `npx eslint src/entities`; record whether
      `boundaries/element-types` (now the one `boundaries/dependencies` rule) rejects it
      (`eslint.config.mjs` allows entities → shared only); delete both folders.
    - Ask the user U15 and U20 now (U1, U14, U16, U17, U17b and U19 were answered on 2026-12-04),
      so F1 isn't held up. For U15 the lead proposes about 10 candidate image links already checked
      with `curl -sI` (`200 image/*`, no redirect); the approved list goes into the lead's notes
      before W4.
    - Ask the user to start the relay-api stack now (U18: `docker compose up -d`, API, worker;
      `CORS_ORIGINS` including `http://localhost:3001`; S3 configured), so F0.6 runs beside
      F0.2–F0.5.
  - **Accept:** T0-17 (a line in every brief: `docs/relay/` wins until Task 0 is done).
  - **Done check:** `ls src/entities` shows no `zz-*`.
    _Why the probe: `docs/STRUCTURE.md` § Layers promises `@x`, but the lint config likely forbids it;
    knowing before F1.4 avoids a red gate mid-freeze._

- [x] **F0.2 · Task 0 blocking group — one change** · 1 agent · deps F0.1 · W0 · ⚠ runs alone
  - **Files:** `package.json` (scripts), `cypress.config.ts` (`baseUrl`), `docker-compose.yml`,
    `README.md` (ports), `docs/SCRIPTS.md` § Development, `.env.example`, `src/shared/config/env.ts`,
    `vitest.config.mts`, `src/shared/types/{api-response,index}.ts`, `src/shared/api/api-error.ts`,
    `.claude/skills/fsd/SKILL.md`, `plop/templates/entity/model/entity.ts.hbs`, comment fixes in
    `src/shared/config/{api-routes,path-routes}.ts` and `src/shared/api/msw/handlers.ts`;
    `eslint.config.mjs` → `allow: ['entities', 'shared']` **only if** F0.1 found `@x` rejected
    (Steiger's `fsd/forbidden-imports` still refuses non-`@x` cross-entity imports).
  - **Build:** items 1–5 and the Vitest half of 14. Vitest also gets
    `environmentOptions.jsdom.url = 'http://localhost:3001'` so session calls and API calls have
    different origins, as in a browser. Update every import of the old `ApiError` type.
  - **Accept:** T0-01..05, T0-14 (base URL); X-ENV-01, X-ENV-02 (types).
  - **Tests:** `src/shared/api/api-error.test.ts` — WHEN the body has a top-level `requestId` THEN it
    is read from there; WHEN `details` is `["payload.skus: Too big", "Invalid UUID"]` THEN one field
    error and one form-level error; WHEN the body isn't an envelope THEN `null`.
  - **Docs:** README run section on 3001; `docs/SCRIPTS.md`; SKILL.md.
  - **Verify:** the gate checks on the whole tree; the lead starts `npm run dev`, sees `:3001`, stops it.
    _Why one change: `docs/relay/README.md` § Task 0 asks for it, and every later file is typed
    against these shapes._

- [x] **F0.3 · Dependencies and UI primitives** · 1 agent · deps F0.2 · W0 · ⚠ `package.json`, `src/shared/ui/**`
  - **Files:** `package.json`, `package-lock.json`, `src/shared/ui/**`, `globals.css` (only what
    shadcn adds), `components.json` (only if shadcn insists).
  - **Build:** items 8 and 9. Per primitive: `npx plop shared-ui <name>` → `npx shadcn add <name>` →
    move the flat file over the placeholder, siblings imported relatively, `'use client'` where Radix
    holds state, adapt `buttonVariants({ variant: 'default' | … })` calls to the kit's `variant` ×
    `color` Button (`src/shared/ui/button/button.tsx`). Review the `globals.css` and
    `package.json` diffs. **No `dialog` or `alert-dialog`** (reuse `Modal`).
  - **Accept:** T0-08, T0-09; X-STYLE-01; X-A11Y-01 (Radix keyboard support kept).
  - **Tests:** `progress.test.tsx` (`aria-valuenow`), `tabs.test.tsx` (ArrowRight moves),
    `select.test.tsx` (label associated).
  - **Verify:** gate checks.

- [x] **F0.4 · Template cleanup — its own PR** · 1 agent · deps F0.3 · W0 · ⚠ `package.json`
  - **Files:** `package.json`, `package-lock.json`, `README.md`, `app/layout.tsx`,
    `cypress/e2e/home.cy.ts` (delete), `cypress/fixtures/example.json` (delete), `cypress.config.ts`,
    `src/shared/lib/validation/{phone.ts,index.ts}`, `src/shared/lib/index.ts`,
    `.github/workflows/ci.yml`, `.github/pull_request_template.md`, `next.config.ts`,
    `src/shared/config/env.ts`, `.env.example`, `src/app/store/root-reducer.ts` (marker only).
  - **Build:** items 11, 12, 13, 15, 16. The PR template lists all 11 commit types
    (`.github/pull_request_template.md` § Type vs `CLAUDE.md`) and gains **Requirements**, **How to
    check** and **Based on** sections and a "No AI attribution" checklist line
    ([PR lifecycle](#pr-lifecycle)). Drop `NEXT_PUBLIC_MEDIA_HOST` and
    `images.remotePatterns` (`next.config.ts`, `env.ts`, `.env.example`): products use
    a plain `<img>` (L18).
  - **Accept:** T0-11, T0-12, T0-13, T0-15, T0-16; SHELL-08; PROD-08 (no `remotePatterns`).
  - **Docs:** README — what the dashboard is, running it beside the API (link
    `docs/relay/README.md`), `.env.local`, "Docker: don't rely on it yet".
  - **Verify:** gate checks; `npm run build` with `.env.local` set.
    _Why separate: `docs/relay/README.md` § Task 0 asks for the cleanup in its own commit, so it is its
    own PR (PR04)._

- [x] **F0.5 · Spikes (throwaway)** · 1 agent · deps F0.4 · W0 · writes only `src/__tests__/spikes/**`, deleted at the end · no PR (runs in PR04's worktree after F0.4's commit; nothing is staged)
  - **S1 · RTK 2.12 infinite queries** (lockfile `package-lock.json`): against MSW, prove
    `build.infiniteQuery` with `initialPageParam: null` / `getNextPageParam`; `updateQueryData`
    patching `data.pages[i].items`; how many requests one invalidation of a 3-page query costs;
    whether `api.util.selectCachedArgsForQuery` exists for an infinite endpoint; `maxPages`.
  - **S2 · Harness gaps:** MSW intercepts an XHR multipart POST and the handler sees field order;
    jsdom's `navigator.locks`, `BroadcastChannel`, `crypto.randomUUID`; a
    `// @vitest-environment node` test can import `next/server`, build a `NextRequest` and still run
    `src/__tests__/setup.ts`.
  - **S3 · Next 16.3:** `proxy.ts` at the repo root is picked up when the App Router lives in root
    `/app` beside FSD's `src/app` (`next build` lists the proxy); dynamic `params` is a Promise.
  - **Accept:** X-LIST-03 (mechanism chosen on evidence).
  - **Output:** findings in the lead's notes; they feed ADR 0004 (F1.6), the harness (F1.9), the
    generator (F1.12) and F2.1. If S1 fails, ADR 0004 switches to hand-accumulated cursors and the
    lead amends F1.12 and F3.1 before W1c.
  - **Done check:** `src/__tests__/spikes` no longer exists.
    _Why: three contracts (C4, C10, C12) depend on library behaviour nobody has run yet._
  - **Results** (2026-12-04; each answer proven by a real run, evidence in the lead's notes):
    - **S1 passes → ADR 0004 (F1.6), F3.1.** `build.infiniteQuery` with `initialPageParam: null`
      and `getNextPageParam: (last) => last.nextCursor` (`hasNextPage` tests `!= null`). `query`
      receives `{ queryArg, pageParam }`; `updateQueryData` drafts are `{ pages, pageParams }`;
      `selectCachedArgsForQuery` works on an infinite endpoint; each filter arg is its own cache
      entry. One invalidation (or `refetch()`) of a 3-page list costs 3 sequential requests, re-chained
      from the first page with no duplicates; the old pages stay until all succeed, and a failure
      keeps them. `maxPages` is ruled out: it drops the newest page and needs a backward cursor.
      Socket-driven list invalidations stay batched: each costs one request per loaded page.
    - **C4 (F1.2):** `fetchBaseQuery` drops `undefined` params but sends `null` as `cursor=null`;
      `compactParams` drops `null`, `undefined` and `''`. F0.4 deleted `src/shared/lib/validation/`
      (it held only `phone.ts`): F1.2 recreates it and re-adds its export to `src/shared/lib/index.ts`.
    - **C10 (F1.9) — blocker without a fix.** Under jsdom every `fetchBaseQuery` request fails with
      `RequestInit: Expected signal … to be an instance of AbortSignal` (jsdom's `AbortSignal`, Node's
      `Request`). `setup.ts`, before `server.listen`, stubs `Request` with a subclass that bridges a
      foreign signal to a native `AbortController`. Also: `navigator.locks` is missing (a test-local
      FIFO fake installed through `vi.stubGlobal('navigator', new Proxy(navigator, …))`; a plain object
      breaks jsdom's getters); `BroadcastChannel` and `crypto.randomUUID` already exist; fail the test
      on MSW's `request:unhandled` event (`onUnhandledRequest: 'error'` alone passes when the code
      catches the fetch error); keep Vitest's default `forks` pool (`threads` leaks `BroadcastChannel`
      messages between files); `setup.ts` already runs under `// @vitest-environment node`, so guard
      new browser-only lines with `typeof window`; a test loading `next/experimental/testing/server`
      sets `globalThis.AsyncLocalStorage` first (`vi.hoisted`); an `installNodeFormData()` helper for F4.3.
    - **F4.3, F4.4:** jsdom's `FormData` reaches MSW as the text `[object FormData]`, so the
      field-order test stubs Node's `FormData`, `Blob` and `File` per test and builds the Blob under
      the stub; F4.4's flow tests don't read the body. MSW fires one synthetic upload progress event:
      test the progress maths as a pure function. Under MSW `xhr.abort()` fires no event and a late
      response still loads, so the uploader settles its own promise from the `AbortSignal` and ignores
      later XHR events. MSW models no CORS: the bucket rule is checked only in demos and e2e (R12).
    - **S3 → F2.1.** `proxy.ts` lives at the repo root (`src/proxy.ts` is ignored without an error);
      `export function proxy(request: NextRequest)` and an inline literal
      `export const config = { matcher }` (re-exporting `config`, or exporting `runtime`, fails the
      build); it always runs on Node.js; a `middleware.ts` still works but warns and runs on Edge.
      Redirects answer 307. Handlers read `request.cookies` and write `response.cookies`, never
      `cookies()` from `next/headers` (it throws outside a request scope, as in tests);
      `cookies.delete` drops HttpOnly and SameSite unless they are passed. Matcher
      `'/((?!login(?:/|$)|register(?:/|$)|api/|_next/|samples/|.*\\..*).*)'`, tested with
      `unstable_doesMiddlewareMatch` (the documented `unstable_doesProxyMatch` doesn't exist in 16.3.0).
    - **C12 (F1.12), F3.9:** `params` and `searchParams` are Promises. The old sync shape type-checks
      and builds, then reads `undefined` at runtime, so the `page` template emits
      `params: Promise<{ id: string }>` with `await params`, and client components below a page use
      `useParams()`.
    - **Lead:** `next build` type-checks `src/__tests__` too and holds a lockfile: never two builds in
      one worktree at once.

- [x] **F0.6a · API source stamp and route diff** · lead · deps — · W0, any time (read-only, no stack)
  - `git -C ../relay-api log -1 --format=%h`, `git -C ../relay-api diff --stat 3b0a7de HEAD -- src`
    and the same diff without `-- src` (it shows deploy changes:
    [Deployment facts](#deployment-facts)), for the stamp at the top of `docs/relay/api.md` (F1.13).
  - Diff the routes in `relay-api/src/**/*.controller.ts` against api.md's route list.
  - **Accept:** any difference → the discrepancy protocol, folded into F1.13.
  - **Superseded (2026-12-10):** the route diff is now continuous. `src/shared/api/msw/relay-openapi.json`
    is the API's own `/docs/openapi.json`, every mocked answer in the unit tests is checked against
    it (#49), and `npm run contract:update` refreshes it.

- [x] **F0.6 · Ground truth against the running API** · lead · deps F0.2 · runs beside F0.3–F0.5 (writes nothing in the repo) · needs the user's API stack · the one F0 task that may stay open past G0; G1 needs it (or the waiver in G1)
  - `curl -s localhost:3000/health`; the CORS preflight; a real `GET /jobs` with
    `Origin: http://localhost:3001` shows `Access-Control-Expose-Headers` with `X-Request-Id` and
    `Retry-After` (`relay-api/src/configure-app.ts`).
  - Save `/docs/openapi.json`; diff its paths (`{id}` placeholders normalised) with `API_ROUTES`-to-be
    minus `ADMIN` (`@ApiExcludeController`, `relay-api/src/api-keys/admin-api-keys.controller.ts`),
    `SOCKET.NAMESPACE` and `DOCS`; check `ADMIN` against that controller.
  - Capture one real answer each — login, `POST /jobs` (MOCK, with `Idempotency-Key`),
    `GET /jobs?limit=1`, a dead letter, `GET /products?limit=1`, `GET /api-keys` — into the lead's
    notes (not committed: they hold the account's email). F1.4/F1.5 types and F1.9 fixtures are
    checked against them.
  - **Bucket CORS** (spends 1 of 20 daily slips): `POST /uploads`, then
    `curl -si -X OPTIONS <slip.url> -H 'Origin: http://localhost:3001' -H 'Access-Control-Request-Method: POST'`.
    If refused, tell the user now (IMPORT-20, R2). Not blocking before G4.
  - **Accept:** IMPORT-20 (early); R1, R2 answered. Any difference → the discrepancy protocol; F1.13
    folds it in before G1.
  - **Superseded (2026-12-10):** the contract check (#49) holds the answers' shapes against the API's
    OpenAPI document, and the e2e suite (#52, #54) drives the real stack in three browsers, the
    browser's CORS and the bucket upload included. The bucket CORS answer came on 2026-12-05 (the
    preflight from `:3001` answers 200).

### Done when (G0)

- [x] Task 0 items 1–5, 8, 9, 11–13, 15, 16 ticked in `docs/relay/README.md` by the lead (6, 7, 10,
      14 at G1)
- [x] The four checks pass on the whole tree; `npm run build` passes with `.env.local`
- [x] Spikes S1–S3 answered and recorded; the `@x` question answered
- [x] **Demo:** `npm run dev` serves `:3001`; the F0.6a route diff is empty or queued for F1.13; if
      the stack is up, the CORS preflight passes or the user has been told what to set; the bucket
      CORS answer is known, or the user has been told it is pending (it must be known by G4)

---

# F1 · Contract freeze

**Goal:** every file that more than one later task would edit is written **completely and once** —
routes, codes and copy, transport, entity types and view logic, the UI kit and tokens, the session
and socket contracts, the harness, the store and providers, the generators and conventions. After
G1 they are frozen and the lanes fan out.
**Refs:** `docs/relay/{api,domain,integration}.md`, `docs/PATTERNS.md`, `docs/STRUCTURE.md` ·
T0-04..07, 10, 14 · X-ENV, X-DATA, X-CACHE, X-ERR, X-VAL, X-IDEM, X-429, X-BADGE, X-ATT, X-PROG,
X-TIME, X-FMT · SESSION-01, 08, 10–12, 17–20 · RT-01, 02, 15 · SPEC-01, SPEC-07
**Lanes:** S and D. W1a → W1d.

### Tasks

- [x] **F1.1 · Config tables** · lane S · deps F0.4 · W1a · parallel-safe (owns `src/shared/config/**`)
  - **Files:** `src/shared/config/{api-routes,path-routes,session-routes,http,api-error-codes,error-copy,messages,realtime,index}.ts`.
  - **Build:**
    - `API_ROUTES` for every route in api.md (AUTH, JOBS incl. `DEAD_LETTERS`, `BULK_RETRY`,
      `ERROR_REPORT(id)`, PIPELINES, UPLOADS, PRODUCTS, API_KEYS, ADMIN; `SOCKET.NAMESPACE = '/events'`,
      `DOCS`). No `/api`; ids through `encodeURIComponent`.
    - `ROUTING_PATH` for every screen, optional ones included (shape: `docs/PATTERNS.md` § Config: Routes & API Routes);
      `SESSION_ROUTES` `{LOGIN,REFRESH,LOGOUT}` (L12); `HTTP_STATUS_CODES` (item 6).
    - `API_ERROR_CODES` — every code in `docs/relay/api.md` § Every error code plus
      `SERVICE_UNAVAILABLE` (AD3); `CAP_ERROR_CODES` (the four caps).
    - `ERROR_COPY` from `docs/relay/domain.md` § What to tell the user, with these deltas: framework codes never echo
      `error.message` (AD2); `PIPELINE_NOT_FOUND` gets pipeline wording (U9c).
    - `messages.ts`: network, unknown-with-reference, retry, "Some fields aren't valid.",
      session-ended, rate-limit copy in seconds below 120 s and in whole minutes from 120 s (L25).
    - `realtime.ts`, each with a why-comment: `INVALIDATION_BATCH_MS = 1000`
      (`docs/relay/integration.md` § Realtime), `LIST_MS_PER_LOADED_PAGE = 1000` (L26),
      `SOCKET_UNAVAILABLE_RETRY_MS = 5000`, `PROACTIVE_REFRESH_LEAD_MS = 60_000`,
      `OFFLINE_AFTER_MS = 30_000` (U9a), `REFRESH_RETRY_MS = 15_000`, `IMPORT_QUIET_MS = 10_000` (R14).
  - **Accept:** T0-06; X-ENV-01; X-ERR-02, X-ERR-04 (copy); X-429-01 (copy); X-IDEM-03 (copy).
  - **Tests:** route builders (no `/api`, id encoded); every `API_ERROR_CODES` member resolves to copy
    or a message rule; 59 s → "59 s", 3600 s → "60 min".
  - **Docs:** TSDoc on the copy map (why framework codes don't echo). _Superseded by U22: one
    why-comment, no TSDoc._

- [x] **F1.2 · Transport, errors, shared helpers and hooks** · lane S · deps F1.1 · W1b · parallel-safe
  - **Files:** `src/shared/api/{api,base-query,api-error,fetch-error-middleware,index}.ts`,
    `src/shared/api/session/{access-token,session-events,index}.ts`,
    `src/shared/api/realtime/index.ts` (`export {}`), `src/shared/types/**`,
    `src/shared/lib/{query,form,jwt,url,money}/**`, `src/shared/lib/validation/{email,password,uuid,index}.ts`,
    `src/shared/lib/date/{format-duration,index}.ts`, `src/shared/lib/index.ts`,
    `src/shared/lib/hooks/**` (`npx plop hook idempotency-key`, then `npx plop hook retry-after-countdown`).
  - **Build:**
    - `api.ts`: `tagTypes: ['Job','Pipeline','Product','ApiKey']`.
    - `base-query.ts`: `fetchBaseQuery` on the required base URL; JSON `Content-Type` for object
      bodies only; `Authorization: Bearer` from the token holder; never `credentials`. Wrapped so
      every error becomes a `RelayQueryError` carrying `requestId` (body, else `X-Request-Id`) and
      `retryAfterSeconds` from `meta.response`. _Why: `FetchBaseQueryError` keeps no headers._
    - `api-error.ts`: `getRelayError(e) → RelayError` (`kind`, `status`, `code`, `message`,
      `details`, `requestId`, `retryAfterSeconds`, `isCap`); `getErrorMessage(e, options?: { copy?, fallback? })`;
      `isCapError` (a 429 with no `Retry-After`), `isNotFound`, `parseValidationDetails`.
    - `fetch-error-middleware.ts`: the network copy from C3.
    - `session/access-token.ts`: in-memory get/set/clear/subscribe and `exp`.
      `session/session-events.ts`: `RefreshResult`, `sessionEnded` (`createAction`,
      `{ reason: 'expired' | 'signed-out-elsewhere' }`), and `AuthUser`, `SignedIn` re-exported.
    - `shared/types`: `Result<T> = { ok: true; data: T } | { ok: false; error: RelayError }` and
      `RelayError = { kind: 'api' | 'network' | 'unknown'; status: number | null; code: string;
message: string; details: string[]; requestId: string | null; retryAfterSeconds: number |
null; isCap: boolean }` (L2; `code` is the API's code, `'NETWORK_ERROR'` for `network`,
      `'UNKNOWN_ERROR'` for `unknown`; CCR-W1a-1); `AuthUser` and `SignedIn`
      (`{ accessToken, user }`). _Why here: `features/session-server` may not import
      `@/shared/api` (F1.11 guard), and its handlers must answer exactly this shape._
    - `lib`: `compactParams` (drops `undefined`, `null`, `''`); `applyServerFieldErrors(setError,
details, fieldMap?)` returning leftover form-level messages; `decodeJwtPayload` (no
      verification, server-safe); `safeReturnPath` (relative: one leading `/`, the next character neither `/` nor `\\`, no control
      characters, not `/api/`; else `/`: session.md → Return paths, CCR-W1a-3);
      `formatMoney`, `formatDuration`, `isUuid`; `emailSchema` (trimmed, lower-cased: M6) and
      `passwordSchema` (8+).
    - `utils.ts`: `cn` uses `extendTailwindMerge` with the `text-body-*` sizes of `globals.css`
      (default tailwind-merge reads them as colours and drops the size beside `text-muted-foreground`;
      a `utils.test.ts` proves both cases; CCR-W1a-4).
    - Hooks: `useIdempotencyKey()` → `{ get, reset }`, one `crypto.randomUUID()` per intent;
      `useRetryAfterCountdown()` → `{ remaining, isBlocked, start(seconds) }`.
  - **Accept:** T0-04 (header half), T0-07 (middleware); X-ENV-02..04, X-DATA-03, X-CACHE-01,
    X-ERR-01, 03, 04, X-VAL-01..03, X-IDEM-01 (hook), X-IDEM-04, X-429-01..03, X-TIME-01, X-FMT-01,
    X-FSD-03; SESSION-01 (holder), 10, 11; AUTH-02 (helper).
  - **Tests:** `base-query.test.ts` (Bearer sent / absent; `requestId` from the header; 429 →
    `retryAfterSeconds`; fetch throws → `kind: 'network'`); `api-error.test.ts` (framework codes
    never show their message; 429 without `Retry-After` is a cap); one file per helper
    (`safeReturnPath` gives `/` for `//evil.com`, `/\\evil.com`, `/\t/evil.com`, `https://evil.com`; `payload.skus` → `skus` via `fieldMap`); the key is stable
    until `reset`; the countdown reaches 0 under fake timers.
  - **Docs:** TSDoc on `baseQuery`, `getRelayError`, `getErrorMessage`, `applyServerFieldErrors`,
    `useIdempotencyKey`. _Superseded by U22: no TSDoc by default (`CLAUDE.md` § Comments)._

- [x] **F1.3 · UI kit completion, palette and status tokens** · lane S · deps F0.3 · W1a · parallel-safe (owns `src/shared/ui/**`, `globals.css`)
  - **Build:**
    - **Palette (U1, answered 2026-12-04: a recommended palette now; the user may swap it later).**
      Every colour is a token in `globals.css`, so a swap is a one-file change; components use token
      classes only, never palette classes such as `bg-blue-100`. Replace the template's brand, which
      belongs to another product (copper `#ad7456` in `--color-brand-main` and `--brand-primary`,
      its tint in `--shadow-card`), and every raw hex value in `@theme` and `:root`, with these
      Tailwind v4 default-palette shades, written as literal `oklch()` values copied from
      `node_modules/tailwindcss/theme.css` (not `var(--color-*)`, which Tailwind may not emit):

      | Role                  | Light                                                                                                                 | Dark                                                                               |
      | --------------------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
      | Neutral base (zinc)   | page zinc-50, cards and popovers white, text zinc-950, muted text zinc-600, borders and inputs zinc-200               | page zinc-950, cards zinc-900, text zinc-50, muted text zinc-400, borders zinc-800 |
      | Brand accent (violet) | fill violet-600 `oklch(0.541 0.281 293.009)` with white text; links and accent text violet-700; focus ring violet-500 | fill violet-600 with white text; links and accent text violet-400; ring violet-500 |
      | Other fills           | success emerald-700, destructive red-600, both with white text                                                        | the same                                                                           |

      shadcn's `--primary` and `--ring` follow the brand, so checkboxes, tabs and progress share the
      accent. _Why violet: no status uses it, so the accent never reads as a job state. Why zinc: a
      cool neutral that keeps dense tables calm in both themes._ Contrast at planning: muted text
      7.4:1 (light) and 7.6:1 (dark); white on violet-600 5.9:1; violet-400 on zinc-950 7.0:1;
      white on emerald-700 5.4:1 (the template's `#16a34a` gives 3.3:1).

    - `--status-{waiting,running,retrying,done,failed,cancelled,completed-with-errors}` with
      `-foreground`, in `:root` and `.dark`, mapped in `@theme inline` (text on its badge):

      | Tone                  | Meant for                                   | Light                      | Dark                       | Contrast light / dark |
      | --------------------- | ------------------------------------------- | -------------------------- | -------------------------- | --------------------- |
      | waiting               | Waiting (`QUEUED`)                          | slate-700 on slate-100     | slate-200 on slate-800     | 9.4 / 11.9            |
      | running               | Running; a RUNNING pipeline                 | blue-800 on blue-100       | blue-200 on blue-950       | 7.3 / 10.4            |
      | retrying              | Retrying (`QUEUED` after `ATTEMPT_FAILED`)  | amber-800 on amber-100     | amber-200 on amber-950     | 6.4 / 12.0            |
      | done                  | Done; a COMPLETED pipeline                  | emerald-800 on emerald-100 | emerald-200 on emerald-950 | 6.7 / 11.8            |
      | failed                | Failed (`DEAD_LETTERED`); a FAILED pipeline | red-800 on red-100         | red-200 on red-950         | 6.9 / 11.1            |
      | cancelled             | Cancelled                                   | zinc-700 on zinc-100       | zinc-200 on zinc-800       | 9.5 / 11.8            |
      | completed-with-errors | a COMPLETED_WITH_ERRORS pipeline            | orange-800 on orange-100   | orange-200 on orange-950   | 6.4 / 11.6            |

      Every pair clears WCAG AA for small text (4.5:1) with room to spare. For colour-blind users,
      blue, green and red sit far apart in hue and lightness, and done is emerald, a blue-leaning
      green, so red–green deficiency still tells it from failed. The two warm tones (retrying,
      completed-with-errors) and the two neutrals (waiting, cancelled) are close on purpose: each
      badge carries its label and a lucide icon (clock, spinner, rotating arrow, check, cross,
      slashed circle, warning triangle), so no state depends on colour alone (X-A11Y-01). The
      spinner stops under `prefers-reduced-motion`.

    - **Verify and adjust:** the contrast test below checks every pair, and every fill against its
      text, in both themes. A pair that fails, or reads badly on screen, changes only the `L` of its
      `oklch()` value, never hue or chroma, and the `globals.css` comment records it (R11).
    - `Badge` `tone` variants (one per status + `neutral`), label always rendered, the tone's icon
      `aria-hidden`; `Progress` determinate and indeterminate (`aria-valuenow` / no value).
    - New: `ErrorState` (message, "Reference: {requestId}" with `CopyButton`, Retry; a `not-found`
      variant without Retry), `EmptyState`, `LoadMoreButton` (busy, hidden without a next page),
      `CopyButton` (falls back to selecting the text; `aria-live` "Copied").
    - Fix: `ErrorBoundary` fallback (`error-boundary.tsx`; `bg-primary-500` there has no
      token, white on white); `Spinner` raw greys (`spinner.tsx`); `PageLoading`
      `min-h-[40vh]` (`page-loading.tsx`).
  - **Accept:** T0-07 (`ErrorState`), T0-10; X-STATE-01 (blocks), X-ERR-03, X-STYLE-01, X-A11Y-01,
    X-PROG-01 (bar); KEYS-10 (clipboard fallback).
  - **Tests:** `error-state`, `load-more-button`, `copy-button` (clipboard rejects → text selected),
    `badge` (every tone renders its label and an `aria-hidden` icon), `error-boundary` (the button has
    a token background); `badge/status-tokens.test.ts` reads `globals.css`, converts every
    `--status-*` / `-foreground` pair and every fill / text pair of `:root` and `.dark` from OKLCH to
    sRGB, and asserts at least 4.5:1, so a later palette swap is checked too.
  - **Docs:** a comment in `globals.css`: tones are visual, entities decide which status gets which;
    the palette names its Tailwind shades, and a swap edits this file only, guarded by the contrast
    test.

- [x] **F1.4 · Job and pipeline domain model** · lane S → J/P · deps F1.1, F0.2 (`@x`) · W1b · parallel-safe (new folders)
  - **Scaffold:** `npx plop entity job`, `npx plop entity pipeline`, `npx plop x job pipeline`,
    `npx plop x pipeline job`, `npx plop x job product` (the `x` generator checks only that the
    producer exists, `plopfile.mjs`, so it runs before F1.5 creates `product`); then lint-fix
    and format. Each root `index.ts` re-exports every segment barrel **once**, so later tasks edit
    only their own segment's barrel. `api/*.ts` stays as generated (F3.1, F4.1 own it). Keep
    `// plop:model` as the last line of every `model/index.ts`, and `// plop:endpoint` /
    `// plop:hook` in `api/<entity>.ts`: the endpoint generator injects at them and silently does
    nothing without them (`plopfile.mjs`).
  - **Build (`job`):** leaf files `model/{job-type,job-status,job-error-code}.ts`
    (`FINAL_JOB_STATUSES`); `model/job.ts` (`Job` with `effectCommitted`, `modelUsage`,
    `correlationId`; `payload`/`result` unions on `type` with every field of
    `docs/relay/api.md` § Jobs, DC13); `model/job-updated-event.ts` (`type?`, `pipelineId?`
    optional for the API additions in `relay-api/docs/IMPLEMENTATION_PLAN.md`); one type file
    per operation (`get-jobs`, `get-job`, `submit-job`, `cancel-job`, `retry-job`,
    `get-dead-letters`, `retry-dead-letters`, `get-error-report`); `lib/`: `jobStatusView`
    (`docs/relay/domain.md` § Statuses, Stopping…, decided by `status` only), `canCancel` (adds
    `!effectCommitted`, DC12), `canRetry`, `canStartOver`, `canDownloadErrorReport`,
    `attemptsLabel`, `progressView` (determinate whenever `total` is present), `resultSummary`,
    `deadLetterReason`; `config/`: type, status and reason labels (U9b); `@x/pipeline.ts` (types from
    leaf files only); `@x/product.ts` — type-only re-exports of `JobUpdatedEvent`, `JobType`,
    `JobStatus` from their leaf files (plus the job-type constants if F6.1 needs them at runtime).
  - **Build (`pipeline`):** leaf `model/{pipeline-status,pipeline-summary}.ts`, `pipeline.ts`,
    `get-pipeline.ts`, `start-pipeline.ts` (`Pipeline & { replayed }`); `lib/pipelineStatusView`,
    `countBatchStage(jobs, type)` (`docs/relay/domain.md` § Its stages; absent key → 0 and not present),
    `isPipelineFinal`; `@x/job.ts`.
  - **Accept:** X-DATA-02, X-BADGE-01/02, X-ATT-01, X-PROG-01, X-FMT-02 (job labels), RT-16 (event
    type); the logic of JOB-02, 03, 06, 16, PIPE-04, FAIL-02 labels; ids are `string` (T0-05).
  - **Tests:** every row of `domain.md` § Statuses (CANCELLED with an old `ATTEMPT_FAILED` isn't a
    failure); action rules (finalize, final, `cancelRequested`, `effectCommitted` → no Cancel; Retry
    only for DEAD_LETTERED; Start over only for a dead-lettered import; report only for a SUCCEEDED
    import with `invalid > 0`); attempts clamp; progress view; `countBatchStage` (missing key).
  - **Verify:** scoped; `npx eslint src/entities` passes **with** the `@x` imports.

- [x] **F1.5 · Product, API key, upload and session models; the session slice** · lane S · deps F1.1, F1.2 · W1c · parallel-safe (new folders)
  - **Scaffold:** `npx plop entity product|api-key|upload|session` (one each), lint-fix, root barrels
    and the `plop:*` markers as in F1.4.
  - **Build:** `product` — `Product` with the image and enrichment unions, `Category` (12 values),
    `get-products.ts`, `lib/formatPrice`, `lib/productImageView(product, { pipelineRunning })`
    (never `imageUrl`), `lib/enrichmentView`, `config/CATEGORY_LABELS`. `api-key` — `ApiKey`,
    `ApiKeyScope`, `CreateApiKeyResponse`, operation types, `lib/hasActiveKey`,
    `lib/formatKeyPrefix`, `config/` scope descriptions. `upload` — `UploadSlip`,
    `create-upload-slip.ts`. `session` — `Viewer = AuthUser & { createdAt?: string }`, `Role`;
    `model/session.slice.ts` by hand (L11): `status: 'unknown'|'signed-in'|'signed-out'|'unavailable'`,
    `viewer`, `endReason`, `rememberedEmail`; actions `signedIn`, `signedOut`,
    `startupUnavailable`, `emailRemembered`; also reduces `sessionEnded`; selectors typed on
    `{ session }`.
  - **Accept:** X-DATA-02, X-FMT-01/02; logic of PROD-03..07; KEYS-01 (display), KEYS-04 (logic);
    SESSION-18, ACCT-01 (`createdAt` optional).
  - **Tests:** prices (USD; JPY no decimals); every image state (READY never returns `imageUrl`);
    enrichment view; `hasActiveKey`; WHEN `sessionEnded` THEN signed-out with its reason.

- [x] **F1.6 · Contract specs and ADRs** · lane D · deps F0.5 · W1a · parallel-safe (docs) · reviewed by the lead before F1.7 and F1.8 dispatch
  - **Files:** `docs/specs/session.md`, `docs/specs/realtime.md`, `docs/adr/0001-session-bff-and-memory-token.md`,
    `0002-server-only-session-slice.md`, `0003-socket-as-cache-hint.md`,
    `0004-infinite-queries-for-cursor-lists.md`.
  - **Build:** template `docs/specs/README.md` § Template.
    - `session.md` (SPEC-01) covers its required list and fixes: success bodies bare
      `{ accessToken, user }` as `docs/relay/integration.md` § Session, errors as Relay envelopes (L6,
      DC11); logout inside the `relay-refresh` lock (L7); only `signed-out` broadcast (L8); no
      `navigator.locks` → per-tab promise + warning (L9); `endReason` drives the message; return
      paths; register → automatic sign-in → its failure path; the sign-out copy (DC15); a missing
      or foreign `Origin` → 403 (SESSION-06).
    - `realtime.md` (SPEC-07, L23): lifecycle; the five connection states → labels (U9a) and the
      events behind them (`reconnect_*` fire on the Manager, `socket.io`, never on the socket); the
      cache rules, numbered R1–R9 (newer `updatedAt` wins, a tie goes to the final status; absent =
      null; patch `getJob`; patch a list row only when its status is unchanged; else `{Job,'LIST'}`;
      turned final → `{Job,id}`, so only a mounted `getJob` refetches (L13); unknown job →
      `{Job,'LIST'}`, never a GET; any event → `{Pipeline,id}` for each cached pipeline that is
      RUNNING or whose `jobs` counts hold any QUEUED or RUNNING (a batch retried after it finished:
      only status and summary are frozen, `docs/relay/domain.md` § Retrying a failed job); SUCCEEDED and not
      MOCK/CHARGE → `{Product,'LIST'}`); **reactions return tags, the provider owns the batcher**;
      the LIST window rule for every infinite list (L26); connect → refetch on screen;
      `connect_error`; disconnect on sign-out; the tag contract; the rate budget.
    - ADRs: context, decision, alternatives, consequences. 0004 records the S1 result.
  - **Accept:** SPEC-01, SPEC-07; X-PROC-03, X-PROC-06; SESSION-20 (edge cases specified).
  - **Verify:** `npx prettier --check docs/specs docs/adr`.
    _Why first: `docs/relay/integration.md` § Session wants session.md before any session code, and
    four lanes code against realtime.md._

- [x] **F1.7 · Session client core** · lane S · deps F1.2, F1.6 · W1c · ⚠ takes over `base-query.ts`, `session/**`
  - **Files:** `src/shared/api/base-query.ts`, `src/shared/api/session/{refresh-session,session-lock,session-channel,index}.ts`.
  - **Build:**
    - `refreshSession()` (`docs/relay/integration.md` § Session): calls `SESSION_ROUTES.REFRESH`;
      success → `setAccessToken`; 401 → `'signed-out'`; anything else or no answer →
      `'unavailable'`; inside the `relay-refresh` Web Lock with one shared promise per tab; L9
      fallback.
    - `withSessionLock(fn)` (logout uses it, L7); `session-channel.ts`: feature-detected
      `BroadcastChannel('relay-auth')`, post and subscribe `signed-out`.
    - Re-auth in `base-query.ts`: wait for an in-flight refresh; 401 **and** `UNAUTHORIZED` →
      refresh → session: retry **once**; `'signed-out'`: dispatch `sessionEnded({ reason: 'expired' })`;
      `'unavailable'`: a network-kind error, still signed in. Never for other codes or session routes.
      The request remembers the token it went out with: a 401 after another refresh settled resends
      once with the current token and doesn't refresh; the resend's answer is final (a 401 on it is
      an ordinary error, still signed in). Without `navigator.locks` the per-tab queue makes
      `withSessionLock` and `refreshSession` wait for each other (session.md §5–§6, CCR-W1a-5).
    - `resetSessionStateForTests()`.
  - **Accept:** SESSION-01, 08, 09 (channel), 12, 17, 19, 20; X-ENV-04.
  - **Tests:** two calls → one request; two "tabs" through a test-local fake `navigator.locks`
    (installed with `vi.stubGlobal` in this test file, removed for the L9 case, so the tests pass with
    or without F1.9's global polyfill) run one after the other;
    401 → signed-out; 429/503/network → unavailable; no `navigator.locks` still works; base query:
    one refresh then a retry with the new Bearer; two concurrent 401s → one refresh;
    `INVALID_CREDENTIALS` → no refresh; signed-out → `sessionEnded`; a 401 after the refresh settled →
    resend, no second refresh; the resend's 401 → error, still signed in; no locks, sign-out during an
    in-flight refresh → the holder stays empty.
  - **Docs:** why-comments on the lock name, the shared promise, "retry once". _The TSDoc this
    asked for is superseded by U22._

- [x] **F1.8 · Realtime transport core** · lane S · deps F1.2, F1.6 · W1c · parallel-safe (owns `src/shared/api/realtime/**`)
  - **Files:** `src/shared/api/realtime/{create-relay-socket,socket-status.slice,invalidation-batcher,index}.ts`.
  - **Build:** `createRelaySocket()` — `io(apiUrl + API_ROUTES.SOCKET.NAMESPACE, { auth: (cb) =>
cb({ token: getAccessToken() }), autoConnect: false })`, defaults otherwise
    (`docs/relay/integration.md` § Realtime); the status slice `idle|connecting|live|reconnecting|offline`;
    `createInvalidationBatcher({ dispatch, windowFor })` → `{ schedule(tags), flush(extraTags?),
dispose() }` (`flush` dispatches one `invalidateTags` with the pending and extra tags, nothing when
    both are empty: realtime.md, CCR-W1a-6), deduping tags and calling `api.util.invalidateTags` at most once per window per tag
    (the per-tag window lets each infinite list's LIST tag follow L26).
  - **Accept:** RT-01, RT-02 (factory), RT-15; SHELL-02 (states); X-429-04.
  - **Tests:** 50 events in one window → one call with deduped tags; a longer per-tag window is
    honoured; status transitions; `auth` reads the **current** token (mocked `io`); a pending
    `{Job,'LIST'}` plus `flush(['Job','Pipeline','Product'])` → one dispatch, no timer left;
    `flush()` with nothing pending → none.

- [x] **F1.9 · Test harness** · lane T · deps F1.4, F1.5, F1.7, F1.10, F0.5 · W1d, after F1.10 · ⚠ owns `src/__tests__/**`, `src/shared/api/msw/**`
  - **Files:** `src/__tests__/{setup.ts,test-utils.tsx,harness.test.tsx}`, `src/__tests__/fixtures/*.ts`,
    `src/__tests__/mocks/{socket-io-client,web-locks}.ts`,
    `src/shared/api/msw/{relay-envelope,handlers,server,index}.ts`.
  - **Build:** `apiUrl`, `sessionUrl`, `ok`, `fail(status, code, message, { details, headers })`,
    `page`; fixture factories for job, pipeline, product, API key, upload, session, shaped like the
    F0.6 samples; `renderWithProviders(ui, { preloadedState, searchParams, withModal })` with the
    nuqs testing adapter and `ModalProvider` + `ModalRenderer`; `renderHookWithProviders`;
    `signedInState()` (both on F1.10's `makeStore(preloadedState)` and `RootState`); `setup.ts`
    polyfills whatever S2 found missing, installed per test so a test can remove one with
    `vi.stubGlobal` (F1.7's lock tests must still pass), resets the token holder and the in-flight
    refresh after each test, keeps `onUnhandledRequest: 'error'`, guards browser-only lines for
    node-env files; a `socket.io-client` mock whose socket and Manager (`socket.io`) are **separate**
    emitters, since `reconnect_attempt`, `reconnect_error`, `reconnect_failed` and `reconnect` fire
    only on the Manager (4.8.4: `build/esm/manager.js` in
    `relay-api/node_modules/socket.io-client`).
  - **Accept:** T0-14; X-TEST-01 (infrastructure).
  - **Tests:** `src/__tests__/harness.test.tsx` — `ok()` through the real base query; nuqs params
    reach a component; `useModal` works; the lock polyfill serialises.

- [x] **F1.10 · App wiring skeleton** · lane S · deps F1.5, F1.8 · W1d · ⚠ owns `src/app/**`
  - **Files:** `src/app/store/{store,root-reducer,index,redux-hooks}.ts`,
    `src/app/providers/{app-provider.tsx,index.ts,session-gate.tsx,realtime-provider.tsx,require-session.tsx,redirect-if-signed-in.tsx}`.
  - **Build:** `session` and `socketStatus` registered beside `api`, `// plop:reducer` kept (removed after the build, with the `redux-slice` generator);
    `makeStore(preloadedState?)`; tree `ThemeProvider › NuqsAdapter › ErrorBoundary › Redux ›
ModalProvider › SessionGate › RealtimeProvider › children`, with `ModalRenderer` and `Toaster`
    outside `SessionGate`; the four slots as pass-throughs (the TSDoc naming the filling task is
    superseded by U22).
  - **Accept:** SHELL-06; C11.
  - **Tests:** three reducers; preloaded state applied; `Provider` renders children.

- [x] **F1.11 · Conventions docs and lint guard** · lane D · deps F0.4 · W1a · lead-owned files (a doc agent drafts; its write set is the listed doc files; the lead applies `eslint.config.mjs`)
  - **Files:** `docs/PATTERNS.md`, `docs/STRUCTURE.md`, `.claude/skills/fsd/SKILL.md`,
    `.claude/agents/test-writer.md`, `CLAUDE.md`, `eslint.config.mjs` (one override).
  - **Build:** record U2 (query errors inline, toasts for mutations: DC1); L2 `Result<T>` +
    `handledCodes` (DC18); L3 infinite queries; L1 the `features/session-server` slice; L11
    `useSelector` below `app`; reactions return tags; `@x` from leaf files; flat feature names
    (DC17); `server.use` per test and `cy.intercept` (since F10.1, Playwright's `page.route`) only
    for rare failures (DC19); a client component reading nuqs or `useSearchParams` renders only below `SessionGate`, which never renders
    children on the server, and one rendered outside it is wrapped in `<Suspense>`; add
    `docs/specs` and `docs/adr` to `CLAUDE.md`'s table (this plan and `docs/requirements.md` are
    there since 2026-12-04). Lint guard (L1): an
    override on `src/features/session-server/**` (its `*.test.*` / `*.spec.*` files ignored) with
    `@typescript-eslint/no-restricted-imports`
    forbidding `@/shared/api*`, `@/shared/ui*`, `@/shared/lib/hooks*` and value imports from
    `@/entities/*` (`allowTypeImports: true`).
  - **Accept:** T0-05 (skill), T0-07 (decision written), X-STATE-02, X-FSD-01..03, X-PROC-06,
    X-DATA-01 (rule), X-DEPLOY-01 (no rewrites rule).
  - **Verify:** `npx prettier --check` on the docs; `npx eslint eslint.config.mjs`.

- [x] **F1.12 · Generator templates follow the frozen shapes** · lane D · deps F1.2, F1.3, F1.4, F1.5, F1.11, F0.5 · W1d · owns `plop/**`, `plopfile.mjs` · runs while no generator runs
  - **Build:** `endpoint` gains an `infinite` kind and imports `API_ROUTES` with `HTTP_METHODS`
    (fixing the missing import, `plopfile.mjs`); it keeps three positional args
    `<entity> <name> <query|mutation|infinite>` (a mutation is always POST: every Relay mutation is);
    its `fix` covers only `api/<entity>.ts`, `model/use-<name>.ts` and `model/index.ts` (today the
    whole entity folder, `plopfile.mjs`, which would rewrite F3.2's files mid-edit);
    `injectEndpoint` keeps matching the current anchors (`import { api } from '@/shared/api';`,
    `endpoints: () => ({`, `// plop:endpoint`, `// plop:hook`, `// plop:model`), adds its imports
    idempotently, and it and the model `modify` throw when their marker is missing;
    `use-query` returns `{ data, isLoading, error: RelayError | null, refetch }`, `use-mutation`
    returns `Promise<Result<T>>`; the form template uses `Result`, `applyServerFieldErrors`, optional
    `useIdempotencyKey`, `Input`/`Label`; the test template names WHEN → THEN; every generator gets
    `{ type: 'fix' }` on the files it wrote only (DC16);
    hand-finish points marked `// TODO(generated): …`, never in `entity/api/entity.ts.hbs` (F1.4 and
    F1.5 keep that file as generated).
  - **Accept:** T0-05 (generators); X-FSD-02; X-LIST-01 (template).
  - **Tests (probe, deleted after):** `npx plop entity zz-probe`; `npx plop endpoint zz-probe
get-probes infinite`; `npx plop endpoint zz-probe create-probe mutation </dev/null` (a prompt
    fails fast instead of hanging); `npx plop feature zz-probe-form true`; copy
    `src/entities/pipeline/{api,model}` (pre-F1.12 output) into `src/entities/zz-old` with the names
    substituted and run `get-probes infinite` and one mutation on it — `API_ROUTES` and
    `HTTP_METHODS` each imported exactly once; each endpoint run changes no file outside its three
    paths; then eslint and the type-check filter come out clean; `rm -rf` the probes.
  - **Docs:** SKILL.md generator list delta → the lead merges it.

- [x] **F1.13 · Correct `docs/relay/`** · lane D · deps F0.6a · W1a · lead-owned (a doc agent drafts; its write set is `docs/relay/*.md`; the lead checks every citation)
  - **Files:** `docs/relay/{README,api,domain,integration,screens}.md`.
  - **Build:** apply AD1–AD8 and DC12–DC15 (the in-doc fixes); update the stamp at the top of
    `docs/relay/api.md` from F0.6a (the API checkout is `feature/auto-deploy` at `bcfd4ef`, the merge of `feature/deployment`, no
    `src/` change since `3b0a7de` when this plan was written); add `SERVICE_UNAVAILABLE` to api.md
    §9; record L6/L7/L8 in integration.md §1 and "reactions return tags" in §2; correct the
    deployment facts ([below](#deployment-facts)) in `docs/relay/README.md` § Run both locally and `integration.md` § Deployment
    (the example `NEXT_PUBLIC_API_URL` included); fold in, before G1, any discrepancy
    F0.6 finds later (on PR05's branch while it is unmerged). Task 0 boxes are not ticked here: each
    is ticked by the commit of the task that delivers it ([Commit rules](#commit-rules)).
  - **Accept:** X-PROC-04; the user notes for AD1–AD8 and the deployment facts.
  - **Verify:** `npx prettier --check docs/relay`; every changed claim cites `relay-api/src/…:line`.

### Done when (G1 · FREEZE)

- [x] The gate checks and `npm run format:check` pass on the whole tree
- [x] Every file in the [contracts table](#contracts-frozen-at-g1) exists; the lead marks the hotspot
      table **frozen**
- [x] `session.md` and `realtime.md` reviewed; ADRs 0001–0004 exist; Task 0 items 6, 7, 10, 14 ticked
- [x] An `@x` import passes `npm run lint`; the F1.12 probe came out clean;
      `grep -L 'plop:model' src/entities/*/model/index.ts` prints nothing
- [x] **Demo — live contract probe:** the F0.6 samples parse through the frozen types (a throwaway
      `satisfies` check); `/docs/openapi.json` paths (`{id}` normalised) equal `API_ROUTES` minus
      `ADMIN`, `SOCKET.NAMESPACE` and `DOCS`, and `ADMIN` matches
      `relay-api/src/api-keys/admin-api-keys.controller.ts`; any difference followed the
      discrepancy protocol before G1 closes. If the user can't start the stack, they may waive this
      item for G1 (U18): the lead checks the frozen types against the relay-api DTO source instead,
      logs the waiver (R18), and runs the probe at G2, a mismatch becoming a CCR

**Results (2026-12-06, on PR14a):** the gate passes (685 tests). 13 answers captured from the
local API type-check with `satisfies` against the frozen types, with no change needed. They cover:
jobs of every type a seller can submit (`MOCK`, `CHARGE`, `image.process`, `ai.enrich`) and every
final status (succeeded, dead-lettered after 5 attempts with `ATTEMPTS_EXHAUSTED`, cancelled while
running), dead letters, products (an empty page), API keys, an upload slip, register and login.
OpenAPI's 17 paths equal `API_ROUTES` minus `ADMIN`, `SOCKET` and `DOCS`; `ADMIN`'s two routes match
the admin controller, which OpenAPI excludes. There is no pipeline sample yet (none has run): F4.8's
demo is its first live check, and a mismatch there becomes a CCR.

---

# F2 · Session and app shell

**Goal:** register, sign in, stay signed in across reloads and tabs, sign out of every device, inside
a signed-in layout with navigation and a user menu. Every later demo starts here.
**Refs:** [`integration.md` §1](relay/integration.md#1-session), `docs/relay/screens.md` § Sign in, § Account,
`docs/specs/session.md` · SESSION-02..07, 09, 13–16, 18, 21 · AUTH-01..12 · SHELL-01..05,
07 · PDOC-01, 02, 03 (shell)
**Lanes:** A. W2: F2.1 ∥ F2.2 → W3: F2.3 ∥ F2.4 ∥ F2.5 ∥ F2.6 → W4: F2.7. Gate **G2**.

### Tasks

- [x] **F2.1 · Session route handlers and `proxy.ts`** · lane A · deps G1 · W2 · parallel-safe
  - **Files:** `src/features/session-server/**` (`npx plop feature session-server false`, delete its
    `ui`), `app/api/session/{login,refresh,logout}/route.ts`, `proxy.ts` (location per S3),
    `docs/specs/session.md` (Implementation → "Route handlers and proxy" only).
  - **Build:** `api/relay-auth.ts` (plain `fetch` to the API with a timeout); `lib/` (cookie options:
    `relay_rt` (`__Host-relay_rt` in production), `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in
    production, `Max-Age` from the refresh JWT's `exp`; a missing or foreign `Origin` →
    `403 FORBIDDEN`, no API call (SESSION-06; browsers always send `Origin` on a POST, so refusing a
    missing one costs the app nothing); the user decoded from the access token (M7); envelope
    builders);
    `model/handle-{login,refresh,logout}.ts` taking a `NextRequest`. Success bodies bare
    `{ accessToken, user }`, typed `SignedIn` from `@/shared/types`; API errors pass through
    unchanged (status, envelope, `Retry-After`); handler-made errors are envelopes with a generated
    `requestId` (L6); no refresh token in any body. Login: no answer, timeout or a body that isn't an
    envelope → 503 `SERVICE_UNAVAILABLE`; a body over 60 000 bytes → 413 `PAYLOAD_TOO_LARGE`, no
    call. Refresh: no cookie → 401 `INVALID_REFRESH_TOKEN` without a call (CCR-W1a-7); API 401
    of **any** code → clear the cookie, 401; 429 → keep, pass `Retry-After`; any other status or a timeout → keep,
    503 `SERVICE_UNAVAILABLE`. Logout: forward `Authorization`; on 401 refresh with the cookie's token
    and retry; always clear the cookie; answer 204 only when the API confirmed a logout, else
    200 `{ revoked: false }`. Route files only re-export (SESSION-07). `proxy.ts`:
    cookie absent on a dashboard path → `/login?next=<path>`; matcher skips `/login`, `/register`,
    `/api`, `/_next`, `/samples`, files; never calls the API (SESSION-15).
  - **Accept:** SESSION-02..07, 15, 17 (handler side), 20 (cookie kept on 429/503); SHELL-07 (proxy);
    M7, M11 (documented).
  - **Tests (node env):** login sets every cookie attribute, no refresh token in the body, 401/429
    pass through with `Retry-After`, a missing or foreign `Origin` → 403 and no API call, API down →
    503;
    refresh's status mapping and cookie fate per case; logout's refresh-and-retry and cookie always
    cleared; proxy redirects `/jobs?status=FAILED` with an encoded `next` and lets `/login` through.
  - **Docs:** session.md Implementation → "Route handlers and proxy" (handler table, the
    missing-`Origin` rule) — this repo's own API, so the global "changed API → spec" rule lands here.
  - **Verify:** scoped, plus the rules grep shows no `@/shared/api` or `@/shared/ui` in the slice's
    source files (`*.test.ts` excluded: they import `@/shared/api/msw`; CCR-W1a-8).

- [x] **F2.2 · Session entity runtime** · lane A · deps G1 · W2 · parallel-safe (takes over `src/entities/session/**`)
  - **Build:** `api/session.ts` — `register` (`POST /auth/register` straight to the API, AUTH-05);
    `api/session-route-client.ts` — same-origin `fetch` to `SESSION_ROUTES.LOGIN`/`LOGOUT` parsed
    into `Result<SignedIn>`; `model/use-sign-in.ts` (handler → token → `signedIn` with the full
    `User`); `model/use-register.ts` (register → `emailRemembered` → sign in; returns which step
    failed); `model/use-end-session.ts` inside `withSessionLock` (logout → clear token → `signedOut`
    → `resetApiState` → broadcast `signed-out`), completing even when the call fails.
  - **Accept:** SESSION-09 (post), 16 (except socket and redirect), 18, 21; AUTH-05 (transport),
    AUTH-09 (step).
  - **Tests:** sign-in sets the token and the viewer's `createdAt`; 429 → `retryAfterSeconds`;
    register 201 then login 429 → `{ step: 'sign-in' }` and the email remembered; sign-out order,
    empty API cache, `signed-out` posted, a failed logout still signs out.

- [x] **F2.3 · Session gate and route guards** · lane A · deps F2.2 · W3 · ⚠ fills the F1.10 slots
  - **Files:** `src/app/providers/{session-gate,require-session,redirect-if-signed-in}.tsx`,
    `src/app/providers/session/**`, `app/(auth)/layout.tsx`, `docs/specs/session.md`
    (Implementation → "Gate and guards" only; serialises with F2.1 on that file).
  - **Build:** one start-up `refreshSession()` per tab with a module-level guard (Strict Mode would
    otherwise spend a second refresh token, R4); `PageLoading` while `unknown`; `'unavailable'` → a
    full page "Can't reach Relay" with Retry; proactive refresh `max(lifetime − PROACTIVE_REFRESH_LEAD_MS, lifetime / 2)` after the token
    arrives, `lifetime = (exp − iat) × 1000`, never comparing `exp` with the browser clock (session.md
    §4, CCR-W1a-9)
    and again on `visibilitychange` when overdue; `'unavailable'` → retry after `REFRESH_RETRY_MS`
    while the token is valid; a `signed-out` message → clear token, `sessionEnded({ reason:
'signed-out-elsewhere' })`; any move to signed-out → `resetApiState`. `RequireSession` →
    `router.replace('/login?next=…')`; `RedirectIfSignedIn` → `safeReturnPath(next)` or `/`.
    `SessionGate` never renders `children` during SSR or before the start-up refresh settles: that
    is also what keeps the nuqs and `useSearchParams` readers below it out of static prerendering
    (F1.11).
  - **Accept:** SESSION-09 (listen), 13, 14, 21; SHELL-05, SHELL-07 (client half); AUTH-10 (reason),
    AUTH-11.
  - **Tests:** loader while pending; 503 → "Can't reach Relay" and Retry calls again; a session →
    children and a refresh scheduled `lifetime − 60 s` after receipt, also with the clock 20 minutes
    ahead (one refresh per lifetime, not a loop); two gates (Strict Mode) → one request; a
    broadcast signs out and resets the API state; `RequireSession` encodes `next`.
  - **Docs:** session.md Implementation → "Gate and guards" states the no-children-on-the-server
    rule and why.

- [x] **F2.4 · Sign-in** · lane A · deps F2.2 · W3 · parallel-safe
  - **Files:** `src/features/sign-in/**` (`npx plop feature sign-in true`), `src/_pages/login/**`,
    `app/(auth)/login/page.tsx`, `docs/pages/login.md`.
  - **Build:** schemas from C9; `INVALID_CREDENTIALS`, validation under fields, 429 countdown with
    the button disabled, 503/network copy; success → `safeReturnPath(next) ?? '/'`; the page shows
    the session-ended message for `endReason: 'expired'`, prefills `rememberedEmail`, links
    `/register`.
  - **Accept:** AUTH-01..04, 09, 10; X-VAL-01, X-429-01.
  - **Tests:** trimmed, lower-cased email sent; 401 copy names no field; `Retry-After: 7` disables
    for 7 s; `next=//evil.com` → `/`; the session-ended message.
  - **Docs:** `docs/pages/login.md` (PDOC-01, `real`) with the limitations from the catalogue.

- [x] **F2.5 · Register** · lane A · deps F2.2 · W3 · parallel-safe
  - **Files:** `src/features/register/**` (`npx plop feature register true`), `src/_pages/register/**`,
    `app/(auth)/register/page.tsx`, `docs/pages/register.md`.
  - **Build:** through `useRegister`; `EMAIL_ALREADY_REGISTERED` copy with a link; 429 shown in
    minutes for an hour-long block, never retried automatically (AD1); validation under fields;
    registered but sign-in failed → `/login` with the email prefilled.
  - **Accept:** AUTH-05..09.
  - **Tests:** 201 then login → navigates; 409 → copy and link; `Retry-After: 3600` → "60 min"; 201
    then login 429 → `/login` with the email.
  - **Docs:** `docs/pages/register.md` (PDOC-02, `real`).

- [x] **F2.6 · App shell and sign-out** · lane A · deps F2.2 · W3 · parallel-safe
  - **Files:** `src/widgets/app-shell/**` (`npx plop widget app-shell`), `src/features/sign-out/**`
    (`npx plop feature sign-out false`).
  - **Build:** nav from `config/nav-items.ts` via `ROUTING_PATH` with `aria-current`; an item may
    carry `roles?: Role[]` and is shown only to a viewer with one of them (SHELL-04), so a step 8
    screen's CCR is one data line; the connection
    badge reads `selectSocketStatus` (U9a: nothing while `idle` or first `connecting`;
    `role="status"`, visible label) — DC7: built now, live from F3.4; user menu (`DropdownMenu`) with
    email, role, Account link, "Sign out (all devices)"; `SignOutButton` → `useEndSession` →
    `router.replace(LOGIN)`, disabled while running; when `endSession()` resolves
    `{ cookieCleared: false }`, `/login` shows the session.md copy "We couldn't finish signing you
    out on this device. Reconnect and sign out again." That one wins; otherwise, when it resolves
    `{ revoked: false }`, `/login` shows "You're signed out here, but we couldn't sign out your
    other devices. Sign in and sign out again to end them."
  - **Accept:** SHELL-01, 02 (UI), 03, 04 (filter); AUTH-12; SESSION-16 (redirect).
  - **Tests:** each status → its label, `idle` → none; the active link; WHEN the viewer is `USER`
    THEN an item with `roles: ['ADMIN']` isn't rendered; sign-out calls logout then redirects.

- [x] **F2.7 · Dashboard layout and overview stub** · lane A · deps F2.3, F2.6 · W4 · ⚠ removes template routes
  - **Files:** `app/(dashboard)/{layout,page}.tsx`; delete `app/page.tsx` and `src/_pages/home/**`;
    `src/_pages/overview/**` (`npx plop page overview`, route file moved into the group);
    `docs/pages/overview.md`.
  - **Build:** layout `RequireSession › AppShell › children`; overview with quick actions only (New
    import, Products) — no placeholder cards.
  - **Accept:** SHELL-01 (layout); OVER-04, OVER-05.
  - **Tests:** quick-action links point at `ROUTING_PATH`.
  - **Docs:** `docs/pages/overview.md` (PDOC-03, `partial`) with an **App shell** section: nav,
    badge, user menu, start-up loader, "Can't reach Relay", redirect to sign-in (L10).

### Done when (G2)

- [x] Gate checks pass; login, register and overview are in the docs index
- [ ] **Demo:** register a new address → signed in, the menu shows email and role · reload → loader,
      still signed in, one `/api/session/refresh` · two tabs reloaded together → neither signed out ·
      sign out in one tab → the other goes to `/login` · wrong password → the exact copy · `/jobs`
      signed out → `/login?next=%2Fjobs` and back after sign-in · API stopped → "Can't reach Relay";
      started + Retry → signed in · `relay_rt` is `HttpOnly`, `localStorage` empty

**Result (2026-12-14):** not recorded as a gate run. The gate checks passed on each of the
milestone's PRs, and the demo's e2e part
([Demos](#demos-what-e2e-covers-and-what-is-checked-by-hand)) runs in CI on every pull request
since #54; nobody recorded its by-hand part.

---

# F3 · Realtime, jobs list and job details

**Goal:** the jobs list and job details stay live over the socket, with cancel, retry, start over and
the error report; the connection badge works. Every later screen reuses this cache contract.
**Refs:** [`integration.md` §2](relay/integration.md#2-realtime), `docs/relay/domain.md` §2–§4,
`docs/relay/screens.md` § Jobs, § Job details, `docs/specs/realtime.md` · RT-01..17 · JOBS-01..07 · JOB-01..20 ·
X-LIST-01..03, X-URL-01 · SPEC-02 · PDOC-04, 05
**Lanes:** J and R. W2: F3.1 ∥ F3.2 → W3: F3.3 ∥ F3.5 ∥ F3.7 ∥ F3.8 → W4: F3.4 ∥ F3.6 ∥ F3.9. Gate
**G3** after F3.4, F3.6, F3.9.

### Tasks

- [x] **F3.1 · Job endpoints and hooks** · lane J · deps G1 · W2 · ⚠ `src/entities/job/{api,model}` (one owner)
  - **Scaffold, one at a time:** `npx plop endpoint job get-jobs infinite`, `… get-job query`,
    `… submit-job mutation`, `… cancel-job mutation`, `… retry-job mutation`,
    `… get-dead-letters infinite`, `… retry-dead-letters mutation`, `… count-dead-letters query`,
    `… get-error-report query`.
  - **Build:** tags per the [tag contract](#tag-contract); `cancelJob`/`retryJob` upsert `getJob`
    from the answer (AD5) and invalidate `{Job,'LIST'}` + `{Pipeline,pipelineId}`; `submitJob` sends
    `Idempotency-Key` and treats `replayed` as success; `retryDeadLetters` invalidates nothing on a
    dry run; `countDeadLetters(filter)` is a **query** that POSTs `{ ...filter, dryRun: true }` to
    `BULK_RETRY` (the generated GET switched by hand), provides no tags, `keepUnusedDataFor: 60`, so a
    remount or Strict Mode's second effect reuses the count instead of spending another of the
    route's 10 calls a minute (`relay-api/src/jobs/api/jobs.controller.ts`);
    `getErrorReport` lazy, `keepUnusedDataFor: 0`; params through `compactParams` (one
    status, one type, `limit`, `cursor`; `?from=start`; dates encoded `+` → `%2B`); each filter set
    is its own cache entry, so the cursor resets (AD4). Shaped hooks: `useJobs(filters, { limit })` →
    `{ jobs, hasMore, loadMore, isLoading, isLoadingMore, error, refetch }`, `useJob(id)`,
    `useDeadLetters`, mutations → `Promise<Result<…>>` with `handledCodes`.
  - **Accept:** JOBS-01 (data), JOB-01 (data), JOB-08, 11 (transport), FAIL-01, 03 (data); X-CACHE-01,
    X-LIST-01..03, X-IDEM-01, X-IDEM-02, X-STATE-04 (upsert).
  - **Tests:** no empty params; `loadMore` sends the cursor and appends; a filter change starts with
    no cursor; a successful cancel shows in `useJob` without a GET; `from=start`; the idempotency
    header; a dry run refetches no list; two `countDeadLetters` subscribers → one POST with
    `dryRun: true`; `pages` can be patched with `updateQueryData`.

- [x] **F3.2 · Job UI pieces** · lane J · deps G1 · W2 · parallel-safe (`src/entities/job/ui/**`)
  - **Build:** `JobStatusBadge`, `JobProgress` ("{processed} rows read" for an import),
    `AttemptsLabel`, `JobTypeLabel`, `JobErrorMessage` (meaning + `error.message` for domain codes
    only, AD2; the `IMPORT_MOSTLY_INVALID` hint), `JobResultSummary` per type (`superseded`,
    `notFound`, up to 10 `invalidSamples`, `deduplicated`), `JobPayloadView` per type.
  - **Accept:** X-BADGE-01, X-ATT-01, X-PROG-01; JOB-02, 03, 16, 20; JOBS-02 (cells).
  - **Tests:** one per component (CANCELLED with an old `ATTEMPT_FAILED` → Cancelled, no failure
    text; a RUNNING import shows no total; AI results show superseded).

- [x] **F3.3 · Job event merge** · lane J · deps F3.1 · W3 · ⚠ `src/entities/job/model`
  - **Files:** `src/entities/job/model/{apply-job-event,select-cached-job-type,select-loaded-job-list-pages}.ts`, `model/index.ts`.
  - **Build:** `applyJobEvent(event)` — a thunk that patches caches per realtime.md R1–R7 and
    **returns** the tags to schedule; `selectCachedJobType(state, id)` (via
    `selectCachedArgsForQuery`, or `api.queries` if S1 found it missing);
    `selectLoadedJobListPages(state)` (feeds L26).
  - **Accept:** RT-05..10, 14, 16; JOBS-04, JOB-15, FAIL-12 (merge half).
  - **Tests (real store):** an older event is ignored; a missing `error` clears the cached one; same
    status → row patched, no tag; changed status → `{Job,'LIST'}`, row not patched; final →
    `{Job,id}`; unknown id → `{Job,'LIST'}` and no request; 200 events → no requests.

- [x] **F3.4 · Realtime provider** · lane R · deps F3.3, F4.1, F6.1, F2.3 · W4 · ⚠ fills the F1.10 slot; joins lanes J, P, C
  - **Files:** `src/app/providers/realtime-provider.tsx`, `src/app/providers/realtime/**`,
    `docs/specs/realtime.md` (Implementation section only; the rest is C8).
  - **Build:** socket created on `signed-in`, disposed on signed-out, re-created after a new sign-in;
    one per tab; status slice: `live` on socket `connect`; `reconnecting` on socket `disconnect`
    while `socket.active`, and on the **Manager's** `socket.io.on('reconnect_attempt')`
    (socket.io-client 4.8 emits `reconnect_*` only there); `idle` after a client-initiated
    disconnect (sign-out); `offline` after `OFFLINE_AFTER_MS` or `navigator.onLine === false`
    (`reconnect_failed` only as a fallback: attempts are unlimited by default); every `connect` →
    `batcher.flush(['Job','Pipeline','Product'])`, one invalidation (CCR-W1a-6); `connect_error 'unauthorized'`
    → `refreshSession()` → session: `connect()`, `'signed-out'`: `sessionEnded`, `'unavailable'`:
    `connect()` after `SOCKET_UNAVAILABLE_RETRY_MS` (shipped as a backoff from 5 s doubling to
    `SOCKET_RETRY_MAX_MS`, 60 s, with at most one refresh per `REFRESH_RETRY_MS`, 15 s:
    `docs/specs/realtime.md` § `connect_error`); `job.updated` → read the cached type, then
    `applyJobEvent`, `refreshUnfinishedPipelines`, `refreshProductsOnJobEvent`, union of tags into
    one batcher whose `windowFor` gives `{Job,'LIST'}`
    `max(INVALIDATION_BATCH_MS, pages × LIST_MS_PER_LOADED_PAGE)` with `pages` from
    `selectLoadedJobListPages`, and `{Product,'LIST'}` the same with `selectLoadedProductPages`
    (L26). Nothing is emitted from the client.
  - **Accept:** RT-01, 03, 04, 11, 12, 13, 15, 17; SHELL-02 (live); SESSION-16 (socket);
    X-429-04; PIPE-08, PROD-11, OVER-06 (wiring).
  - **Tests (mocked `socket.io-client`):** signed-in → `connect()`, signed-out → `disconnect()`;
    `connect` → one invalidation of the three types; `connect_error` + refresh OK → reconnect,
    signed-out → session ends; **burst: 500 events over 5 s with 3 loaded pages → at most 2
    `{Job,'LIST'}` invalidations**; 100 SUCCEEDED events over 10 s with 5 loaded product pages → at
    most 3 `{Product,'LIST'}` invalidations; `reconnect_attempt` emitted on the Manager →
    `reconnecting`, the same event on the socket changes nothing; `connect` → `live`; sign-out →
    `idle`.
  - **Docs:** realtime.md Implementation.

- [x] **F3.5 · Jobs table widget** · lane J · deps F3.1, F3.2 · W3 · parallel-safe
  - **Files:** `src/widgets/jobs-table/**` (`npx plop widget jobs-table`).
  - **Build:** props `filters`, `limit`, `showLoadMore`, `emptyState`; columns per
    `docs/relay/screens.md` § Jobs (relative time, absolute in a tooltip); row → `ROUTING_PATH.JOB_DETAILS(id)`;
    `LoadMoreButton`; `ErrorState`; skeleton rows; no total.
  - **Accept:** JOBS-02, 03; X-STATE-01 (list), X-TIME-01.
  - **Tests:** a page renders and Load more appends; empty → `emptyState`; 500 → the reference;
    `pipelineId` → a link.

- [x] **F3.6 · Jobs page** · lane J · deps F3.5 · W4 · parallel-safe
  - **Files:** `src/_pages/jobs/**`, `app/(dashboard)/jobs/page.tsx`, `docs/pages/jobs.md`.
  - **Build:** `model/use-jobs-filters.ts` (nuqs `parseAsStringLiteral`, unknown values dropped);
    `Select` filter bar with UI names; empty states (none at all → start an import; no match → clear
    filters).
  - **Accept:** JOBS-01, 04 (via F3.4), 05, 06, 07; X-URL-01.
  - **Tests:** `?status=DEAD_LETTERED` sends it (the URL holds API values; `FAILED` is dropped); `?status=bogus` sends nothing; changing type updates the URL;
    both empty states.
  - **Docs:** `docs/pages/jobs.md` (PDOC-04, `real`).

- [x] **F3.7 · Cancel and retry actions** · lane J · deps F3.1 · W3 · parallel-safe
  - **Files:** `src/features/{cancel-job,retry-job}/**`, `docs/specs/job-actions.md`.
  - **Build:** `CancelJobButton` when `canCancel`, Stopping… while pending, post-202 copy from
    `effectCommitted`; `JOB_ALREADY_FINISHED` → copy + refetch, `JOB_NOT_CANCELLABLE` → copy.
    `RetryJobButton` with a secondary Start over for imports; `JOB_NOT_DEAD_LETTERED` → copy +
    refetch; `TOO_MANY_UNFINISHED_JOBS` → `error.message`, no timer; optional `warning` prop opens a
    confirming `Modal` (U13); disabled while running.
  - **Accept:** JOB-06..10, 12, 18 (copy), 19 (mechanism); X-STATE-04; SPEC-02.
  - **Tests:** hidden for finalize, final or committed jobs; Stopping…; 409 → refetch; Start over only
    for imports and sends `from=start`; the warning must be confirmed; the cap 429 shows the server
    message.
  - **Docs:** `docs/specs/job-actions.md` (SPEC-02) with **Never:** lines.

- [x] **F3.8 · Download error report** · lane J · deps F3.1 · W3 · parallel-safe
  - **Files:** `src/features/download-error-report/**`.
  - **Build:** shown when `canDownloadErrorReport`; each click fetches a fresh link →
    `window.location.assign(url)`; `ERROR_REPORT_NOT_FOUND` copy; busy while fetching.
  - **Accept:** JOB-11, JOB-12.
  - **Tests:** each click fetches (no cache); 404 → copy; hidden when `invalid === 0`.

- [x] **F3.9 · Job details page** · lane J · deps F3.2, F3.7, F3.8, F4.1 · W4 · parallel-safe
  - **Inputs:** F4.1's pipeline query hook from `@/entities/pipeline`, skipped when `pipelineId` is
    null or the job isn't a dead-lettered import (the job alone can't tell FAILED from
    COMPLETED_WITH_ERRORS, `docs/relay/domain.md` § Pipelines).
  - **Files:** `src/_pages/job-details/**`, `app/(dashboard)/jobs/[id]/page.tsx` (awaits `params`),
    `docs/pages/job-details.md`, `docs/specs/job-actions.md` (the JOB-19 warning and the
    pipeline-import Cancel rule).
  - **Build:** non-UUID id → not-found, no request; 404 → not-found copy; status, progress, result,
    error, payload, attempts, created / latest start / finished, "Took"; `correlationId` as
    Reference; AI cost and tokens only when non-zero, labelled an estimate, no model (U7); pipeline
    link; actions; a dead-lettered import of a FAILED pipeline passes the JOB-19 warning; no Cancel
    on an import with a `pipelineId` (U13: cancelling it before fan-out fails the whole pipeline,
    `docs/relay/domain.md` § Pipelines).
  - **Accept:** JOB-01, 04, 05, 13, 14, 15, 17, 19; X-VAL-03; X-STATE-01..03; M5, M10.
  - **Tests:** invalid id → not found, no request; 404 copy; zero `modelUsage` hidden; failed-pipeline
    import → Retry warns; a RUNNING import with a `pipelineId` → no Cancel; an `applyJobEvent` patch
    re-renders.
  - **Docs:** `docs/pages/job-details.md` (PDOC-05, `real`, spec link job-actions).

### Done when (G3)

- [x] Gate checks pass; jobs and job-details in the index; `job-actions.md` and `realtime.md` match
      the code
- [ ] **Demo** (`TOKEN` from a `curl` login of the same account): `POST /jobs` a MOCK
      (`durationMs: 20000, steps: 10`) → the row appears on `/jobs` within about a second and
      progresses · details → Done with "Took" · a MOCK
      `{ durationMs: 10000, steps: 10, failureRate: 1 }` with `maxAttempts: 3` → each attempt shows
      Running, "Attempt n of 3", for about 6 s (it fails at step 6), with a brief Retrying between
      (the backoff is up to 1 s, then up to 2 s: don't wait for it) → Failed; Retry runs it again ·
      a long MOCK cancelled → Stopping… → Cancelled · restart the API → Reconnecting… → Live, the
      list refetches once · `/jobs?status=DEAD_LETTERED` survives reload; `/jobs/not-a-uuid` → not
      found

**Result (2026-12-14):** not recorded as a gate run. The gate checks passed on each of the
milestone's PRs, and the demo's e2e part
([Demos](#demos-what-e2e-covers-and-what-is-checked-by-hand)) runs in CI on every pull request
since #54; nobody recorded its by-hand part.

---

# F4 · New import → pipeline page

**Goal:** upload a CSV straight to S3, start a pipeline (or an import only), and watch Import →
AI enrichment ∥ Images → Summary live, retrying failed batches and the summary step.
**Refs:** [`integration.md` §3](relay/integration.md#3-uploading-a-csv), `docs/relay/domain.md`
§5–§6, `docs/relay/screens.md` § New import, § Pipeline · IMPORT-01..20 · PIPE-01..16 · X-IDEM-01..04, X-BADGE-02 ·
SPEC-03, SPEC-04 · PDOC-06, 07
**Lanes:** P. W2: F4.1 ∥ F4.3 → W3: F4.2 ∥ F4.4 → W4: F4.5 ∥ F4.6 ∥ F4.7 → W5: F4.8 → F4.9.
Gate **G4**.

### Tasks

- [x] **F4.1 · Pipeline and upload data** · lane P · deps G1 · W2 · ⚠ `src/entities/{pipeline,upload}`
  - **Build:** `getPipeline(id)`; `startPipeline({ key, idempotencyKey })` (header, upsert, `replayed`
    = success with current state); `createUploadSlip()` (no body);
    `model/refresh-unfinished-pipelines.ts` (on any event, returns `{Pipeline,id}` for each cached
    `getPipeline` that is RUNNING or whose `jobs` map holds any QUEUED or RUNNING count, M9: a
    batch retried after the pipeline went final changes only the counts. _Cost: the batcher's 1 s
    window and "only mounted queries refetch" keep it to 1 GET a second while such a pipeline is
    on screen_); `ui/PipelineStatusBadge`.
  - **Accept:** PIPE-01 (data), PIPE-08 (reaction), IMPORT-06, 10 (transport); RT-11; X-IDEM-02;
    X-BADGE-02.
  - **Tests:** idempotency header; `replayed: true` → success; a cached RUNNING pipeline → its tag;
    a cached COMPLETED_WITH_ERRORS pipeline with `ai.enrich: { SUCCEEDED: 4, QUEUED: 1 }` → its tag
    on any event; the same with only SUCCEEDED and DEAD_LETTERED counts → nothing; the slip sends no
    body.

- [x] **F4.2 · Current-pipeline lookup** · lane P · deps F3.1, F4.1 · W3 · parallel-safe
  - **Files:** `src/features/find-current-pipeline/**`.
  - **Build:** `useCurrentPipeline()` — `useJobs({ type: 'import.csv' }, { limit: 5 })` → newest with
    a `pipelineId` → `getPipeline` (skipped when none) → `{ pipeline, isRunning, isLoading, error }`;
    `TODO(M1): replace with GET /pipelines when relay-api adds it` (U5, U10). _A feature because it
    joins two entities and serves three pages._
  - **Accept:** IMPORT-14, OVER-01, PROD-15 (lookup); M1.
  - **Tests:** an import without a pipeline is skipped; none → `null`; RUNNING → `isRunning`.

- [x] **F4.3 · CSV checks and the S3 uploader** · lane P · deps G1 · W2 · parallel-safe (pure code)
  - **Files:** `src/features/start-import/{lib,api,config}/**` (`npx plop feature start-import true`
    creates the slice), `src/features/start-import/{index.ts,ui/**,model/**}` as generator output
    left untouched for F4.4 (exempt from review grep 4 here; F4.4 clears its `TODO(generated)`),
    `docs/specs/csv-import.md`, `docs/adr/0005-browser-upload-via-xhr.md`.
  - **Build:** `lib/check-csv-file.ts` (`docs/relay/integration.md` § Uploading a CSV); `lib/read-csv-preview.ts`
    (first 64 KiB, 10 rows, standard quoting, no dependency); `lib/rename-header.ts` (optional,
    byte-counted header incl. BOM and line ending); `api/upload-to-presigned-post.ts` (XHR, fields
    first, `file` last, no headers, progress, `AbortSignal`, S3 XML `Code` parsed into a typed
    result); `config/` (columns, `MAX_FILE_BYTES`, the sample header).
  - **Accept:** IMPORT-02, 03, 07, 08, 09, 16; SPEC-03.
  - **Tests:** BOM, `SKU,Name,Price,Currency`, semicolons refused, 0 B and 50 MB + 1; quoting (comma
    in quotes, escaped quote, CRLF); header bytes with multi-byte characters and a BOM; uploader
    against MSW on `https://bucket.test` (`file` last; `AccessDenied` → `expired`; network →
    `network`).
  - **Docs:** `csv-import.md` (SPEC-03): check → slip → S3 → submit, every failure at every step,
    **Never:** lines; ADR 0005 (XHR because only XHR reports upload progress).

- [x] **F4.4 · Start-import flow** · lane P · deps F4.1, F4.3, F3.1 · W3 · parallel-safe
  - **Files:** `src/features/start-import/{model,ui,index.ts}`, `docs/specs/csv-import.md` (the state
    machine as built).
  - **Build:** `model/use-start-import.ts` state machine idle → checked → requesting-slip → uploading
    → submitting → done | failed `{ step, error, canRetrySubmit }`; one key per Start click; S3
    `AccessDenied` → one new slip and re-upload, same key, saying it cost a slip; ambiguous submit
    failure → "Try again" resends the same body and key, no upload; submit errors per IMPORT-12;
    slip errors per IMPORT-13; `beforeunload` warning while uploading or submitting (L22); UI: a
    keyboard-usable drop zone, preview, "Import and enrich" vs "Import only", progress; with
    `runningPipelineId`, enrich disabled with a link, import-only enabled.
  - **Accept:** IMPORT-01, 04, 05, 06, 08, 09, 10..14, 18; X-IDEM-01, 03.
  - **Tests:** order slip → upload → submit; one key across a submit retry with no second upload;
    `AccessDenied` → a second slip; `TOO_MANY_UPLOADS` stops before upload; `IDEMPOTENCY_KEY_REUSED`
    → new key; enrich disabled while a pipeline runs; Start disabled while busy.

- [x] **F4.5 · New-import page and sample CSV** · lane P · deps F4.2, F4.4, U15 (the approved links in the lead's notes, from F0.1) · W4 · parallel-safe
  - **Files:** `src/_pages/new-import/**`, `app/(dashboard)/imports/new/page.tsx`,
    `public/samples/relay-sample-products.csv`, `docs/pages/new-import.md`.
  - **Build:** compose `StartImport` with `useCurrentPipeline()`; CSV rules in plain words; the
    sample (exact header, ~10 rows, image links approved under U15, each checked with `curl -sI` →
    `200 image/*`, no redirect).
  - **Accept:** IMPORT-14 (hint), 15, 17, 19, 20.
  - **Tests:** a running pipeline → hint and link; the sample link points at `/samples/…`.
  - **Docs:** `docs/pages/new-import.md` (PDOC-06, `real`); re-import costs per AD7.

- [x] **F4.6 · Pipeline stages widget and spec** · lane P · deps F4.1, F3.2, F3.8 · W4 · parallel-safe
  - **Files:** `src/widgets/pipeline-stages/**`, `docs/specs/pipeline.md`.
  - **Build:** `lib/derive-pipeline-stages.ts(pipeline, importJob)` (`docs/relay/domain.md` § Its stages;
    absent key → "Waiting for the import" or, after import success, "Nothing to do");
    `model/use-import-quiet.ts` → "Finishing import…" when the import is RUNNING with no progress
    change for `IMPORT_QUIET_MS` (R14); import stage holds `DownloadErrorReportButton` only (no
    Cancel: cancelling the import before fan-out fails the whole pipeline, U13, PIPE-13); a `compact`
    variant for the overview.
  - **Accept:** PIPE-02..05; OVER-01 (card reuse).
  - **Tests:** a derivation table over `domain.md` § Its stages, including COMPLETED_WITH_ERRORS with
    `failedBatches: 0` (status counts first outcomes, the summary counts batches not SUCCEEDED at
    finalize: `relay-api/src/jobs/handlers/pipeline-finalize/pipeline-summary.ts`); the
    quiet timer; WHEN a RUNNING import stage renders THEN no Cancel button.
  - **Docs:** `pipeline.md` (SPEC-04): derivation, absent keys, final statuses, live behaviour, the
    workarounds and their limits, AI batches that flap RUNNING ↔ QUEUED (R15), worker kill (R16), a
    final pipeline that keeps refreshing while a retried batch is QUEUED or RUNNING (its counts move,
    its status and summary don't: PIPE-14), **Never:** (offer a pipeline cancel, Cancel on the import
    stage included; derive status from the summary).

- [x] **F4.7 · Dead-letters table widget** · lane P · deps F3.1, F3.2, F3.7 · W4 · parallel-safe
  - **Files:** `src/widgets/dead-letters-table/**`.
  - **Build:** rows: type, reason in plain words + message, attempts, failed (relative), pipeline and
    details links, `RetryJobButton` (Start over for imports); `items` + Load-more props; empty state.
  - **Accept:** FAIL-05, 06, 13, 14 (rows); PIPE-09 (rows).
  - **Tests:** rows; Retry wired; empty state.

- [x] **F4.8 · Pipeline page** · lane P · deps F4.6, F4.7 · W5 · parallel-safe
  - **Files:** `src/_pages/pipeline/**`, `app/(dashboard)/pipelines/[id]/page.tsx`,
    `docs/pages/pipeline.md`, `docs/specs/pipeline.md` (the workarounds as built).
  - **Build:** `getPipeline` + `getJob(importJobId)`; non-UUID or 404 → pipeline not-found copy;
    header (created, finished, Reference); summary once final; FAILED → "Start a new import", no
    retry. `model/use-pipeline-failed-batches.ts` (U11, M2): only when a stage has
    `DEAD_LETTERED > 0`, `GET /jobs/dead-letters?type=<t>&deadLetteredFrom=<createdAt>&limit=100`
    (the default is 20; 5 pages of 100 cover 250 AI plus 100 image batches), keep rows
    whose `pipelineId` matches, stop at the stage's DEAD_LETTERED count, the last page, or 5 pages;
    labelled "found by scanning recent failures"; `TODO(M2)`. Summary-step retry with
    `type=pipeline.finalize`. `model/use-pipeline-ai-cost.ts`: once final, `GET
/jobs?type=ai.enrich&limit=100` until past `createdAt`, at most 3 pages, summing matching
    `estimatedCostUsd` → `{ costUsd, complete }`; `complete` only when a page reaches an item with
    `createdAt` before the pipeline's, or `nextCursor` is null; incomplete → no figure (a partial sum
    would be a made-up number, `docs/relay/README.md` § Rules that hold everywhere); an estimate, hidden when zero. Notes
    near Failed batches for PIPE-14, 15.
  - **Accept:** PIPE-01, 06, 07, 09..16; JOB-18 (copy); X-VAL-03; M2, M9, M10.
  - **Tests:** not found; the scan sends `deadLetteredFrom` and `limit=100`, filters by
    `pipelineId`, stops at the count; no scan without dead letters; AI cost stops after 3 pages and
    before `createdAt`; WHEN 3 full pages are all newer than `createdAt` THEN no cost is rendered;
    FAILED offers a new import and no retry.
  - **Docs:** `docs/pages/pipeline.md` (PDOC-07, `partial`; specs pipeline, job-actions), with the
    AI cost left out when the scan can't reach the pipeline's start under Known limitations.

- [ ] **F4.9 · Demo kit** (U16: yes, 2026-12-04) · lane P · deps F4.8 · W5 · ⚠ `docs/demo/**` ·
      **parked (2026-12-14)**
  - **Why parked:** its one run needs the user's local worker restarted with the two variables
    below and an OK for a rehearsal account, and neither came before the build closed. Nothing of it
    is on `main`: `docs/demo.md` doesn't exist, and the CSV drafts sit uncommitted in the
    `docs/demo-kit` worktree. G4 closed without it, as the task allows. To pick it up, start from
    this brief.
  - **Files:** `docs/demo.md`, `docs/demo/{catalog,fix}.csv`.
  - **Needs the user:** the **local** worker started with `LLM_PROVIDER=fake FAKE_LLM_DIRECTIVES=true`
    (the directive works only on the fake model, which also keeps the run off the real key)
    (`relay-api/src/config/env.schema.ts` marks it test-only). The user sets it; the lead asks
    before the run and never edits `relay-api` or its `.env`.
  - **Build:** the three-minute script, run on that worker: `catalog.csv`
    (~100 products, U15 image links, **one** name containing `[llm:down]`); watch that AI batch go
    Retrying → Failed while the others finish, the pipeline end Completed with errors, Failed
    batches list it; import `fix.csv` (that row, name corrected) with **Import only**; Retry the
    batch → Done. _Why it works: the fake model fails any request holding a `[llm:down]` product
    (`relay-api/src/enrichment/fake-llm.provider.ts`, enabled at
    `relay-api/src/enrichment/enrichment.module.ts`), and a retried batch re-reads the products by
    sku (`relay-api/src/jobs/handlers/ai-enrich/ai-enrich.handler.ts`)._ Run it once before
    writing the script; if the run doesn't tell the story, stop and ask the user, and G4 closes
    without it.
  - **Accept:** demo value for G4 (no requirement ID). Returns a README line linking `docs/demo.md`;
    the lead adds it (`README.md` is lead-owned).
  - **Status (2026-12-10):** `catalog.csv` (100 `DEMO-` products, `[llm:down]` on one) and `fix.csv`
    are drafted on `docs/demo-kit`, not committed. The run waits for the user's worker restarted with
    the two variables above and an OK for a throwaway rehearsal account.

### Done when (G4)

- [x] Gate checks pass; new-import and pipeline in the index; `csv-import.md` and `pipeline.md` match
      the code
- [ ] **Demo:** the sample, "Import and enrich" → the pipeline page, stages move live to Completed ·
      a semicolon CSV is refused before any `POST /uploads` · a second "Import and enrich" while one
      runs is disabled with a link · "Import only" with bad rows → the report downloads · worker
      stopped for 40 s mid-pipeline → the page stays calm and finishes (R16) · bucket CORS refusal,
      if any, recorded and told (IMPORT-20) · the demo kit (F4.9): the failed-batch story end to end,
      on the user's local worker with `FAKE_LLM_DIRECTIVES=true`

**Result (2026-12-14):** not recorded as a gate run. The gate checks passed on each of the
milestone's PRs, and the demo's e2e part
([Demos](#demos-what-e2e-covers-and-what-is-checked-by-hand)) runs in CI on every pull request
since #54; nobody recorded its by-hand part. The demo kit (F4.9) is parked, so its story was never
shown.

---

# F5 · Failed jobs: retry one, retry all

**Goal:** every dead letter grouped by reason; retry one, or re-drive everything that matches within
the caps and the 10-a-minute bulk limit.
**Refs:** `docs/relay/domain.md` (dead letters and re-drive), `docs/relay/api.md` § `POST /jobs/retry`, `docs/relay/screens.md` (Failed jobs)
· FAIL-01..17 · SPEC-05 · PDOC-08
**Lanes:** F. W4: F5.1 → W5: F5.2. Gate **G5**.

### Tasks

- [x] **F5.1 · Bulk re-drive** · lane F · deps F3.1 · W4 · parallel-safe
  - **Files:** `src/features/redrive-dead-letters/**`, `docs/specs/dead-letter-redrive.md`.
  - **Build:** `model/use-redrive-dead-letters.ts` + `ui/RedriveButton` take the full filter
    `{ type?, errorCode, deadLetteredFrom?, deadLetteredTo? }` and send it unchanged in the dry run
    and every loop call (FAIL-07: "with the current filters"), replacing only `deadLetteredTo` with
    min(the user's "to", now − 10 s), fixed at the Retry all click before the dry run, so the dry run counts exactly what the loop retries (the 10 s covers Relay stamping a job dead before its write commits); dry run → "Retry {remaining} failed jobs?"; loop
    while `remaining > 0 && redriven > 0` with `limit: 500, dryRun: false` as JSON number and boolean;
    progress "Retried {n} so far"; `redriven: 0` with `remaining > 0` → stop with the caps-full copy;
    429 → stop, countdown, **Resume** after `Retry-After` (U12); network → stop with the count; every
    body carries a filter (DC14); controls disabled while running.
  - **Accept:** FAIL-07..11, 15..17; SPEC-05.
  - **Tests (MSW sequences):** three calls to `remaining: 0`; a stall at `redriven: 0`; a 429 stops
    and Resume continues with the same fixed `deadLetteredTo`; the body always has a filter; WHEN
    the filter has `type: 'image.process'` and a `deadLetteredFrom` THEN the dry-run body and every
    loop body carry both.
  - **Docs:** `dead-letter-redrive.md` (SPEC-05) with **Never:** (no automatic resume; no request
    without a filter).

- [x] **F5.2 · Failed-jobs page** · lane F · deps F5.1, F4.7 · W5 · parallel-safe
  - **Files:** `src/_pages/failed-jobs/**`, `app/(dashboard)/failed/page.tsx`, `docs/pages/failed-jobs.md`.
  - **Build:** nuqs filters type, reason tab (`errorCode`), from, to; native `datetime-local` → ISO
    with the local offset, `from < to` checked (L15); three reason tabs with counts from F3.1's
    `countDeadLetters({ errorCode })`, one per reason, plus "Refresh counts", labelled "by reason;
    other filters not applied" (DC8, U12), never refetched on events. The cache (60 s) outlives the
    page, so coming back from a job's details reuses the counts instead of spending more of
    `POST /jobs/retry`'s 10 calls a minute; they refresh only on "Refresh counts" and, for that tab,
    after a finished Retry all. A 429 on the counts → the wait copy and "Refresh counts" disabled for
    `Retry-After` (FAIL-11). `useDeadLetters` + `DeadLettersTable` live; `RedriveButton` gets the
    URL's `type`, `from`, `to` and the tab's `errorCode`; empty states per tab and overall.
  - **Accept:** FAIL-01..06, 11 (counts), 12..14; X-URL-01.
  - **Tests:** inside `<React.StrictMode>`, exactly 3 dry runs on open and none on a filter change;
    unmount and remount within 60 s → none, after 60 s → 3; a 429 on the counts → the wait copy and
    "Refresh counts" disabled; `?type=image.process&from=…` reaches `RedriveButton`'s filter; the
    date sent with `%2B`; `from >= to` → inline error, no request; the tab sets `errorCode`.
  - **Docs:** `docs/pages/failed-jobs.md` (PDOC-08, `real`; specs dead-letter-redrive, job-actions).

### Done when (G5)

- [x] Gate checks pass; failed-jobs in the index
- [ ] **Demo:** three MOCKs `{ durationMs: 60000, steps: 2, failureRate: 1 }` with `maxAttempts: 1`
      (each run fails at step 2, about 60 s in; the default 10 ms would put a retried job back on
      the list at once) → `/failed` shows them under "Gave up after retries", count 3 · Retry one →
      it leaves the list live and shows Running · within that minute, Retry all → confirm shows 2 →
      done, the list empty until the runs fail again · all three come back as new failures about a
      minute later, which is expected · a date window survives reload · no repeated dry runs on
      filter changes

**Result (2026-12-14):** not recorded as a gate run. The gate checks passed on each of the
milestone's PRs, and the demo's e2e part
([Demos](#demos-what-e2e-covers-and-what-is-checked-by-hand)) runs in CI on every pull request
since #54; nobody recorded its by-hand part.

---

# F6 · Products

**Goal:** the catalogue in sku order with images and enrichment states, live during imports, never
paging through everything.
**Refs:** `docs/relay/domain.md` § Products, `docs/relay/api.md` § Products,
`docs/relay/integration.md` § Product images, `docs/relay/screens.md` § Products · PROD-01..15 · PDOC-09
**Lanes:** C. W2: F6.1 → W3: F6.2 → W5: F6.3. Gate **G6**.

### Tasks

- [x] **F6.1 · Product data and event reaction** · lane C · deps G1 · W2 · ⚠ `src/entities/product/{api,model}`
  - **Build:** `getProducts` infinite, `limit` ≤ 100, no other params;
    `model/refresh-products-on-job-event.ts(event, cachedType)` → `[{Product,'LIST'}]` on SUCCEEDED
    unless the type is MOCK or CHARGE (unknown counts, DC3), its job types imported from
    `@/entities/job/@x/product` (F1.4); `model/select-loaded-product-pages.ts`
    (`selectLoadedProductPages(state)`, feeds L26: each invalidation refetches every loaded page and
    `GET /products` has its own 300-a-minute counter per account, shared by all tabs); shaped
    `useProducts()`.
  - **Accept:** PROD-01, PROD-11 (reaction); RT-12; X-LIST-02.
  - **Tests:** Load more sends the cursor; reaction table (MOCK → none, unknown → LIST, RUNNING →
    none); two loaded pages → `selectLoadedProductPages` is 2.

- [x] **F6.2 · Product UI pieces** · lane C · deps F6.1 · W3 · parallel-safe (`src/entities/product/ui/**`)
  - **Build:** `ProductThumbnail` — plain `<img>`, fixed square, `object-contain`, `image.thumb` only;
    keeps the signed URL it holds while its path (URL minus query) is unchanged, **until it fails to
    load**: on error it marks it stale and calls `onExpired` once, then adopts the next `src` prop
    even with the same path (the API re-signs the same object key on every GET,
    `relay-api/src/products/products.service.ts`) and resets the once-guard (R17);
    `ImageStatus`, `EnrichmentStatus`, `CategoryBadge`, `TagChips`, `PriceLabel`.
  - **Accept:** PROD-02..09.
  - **Tests:** `src` kept when only the signature changes without an error, switched when the path
    changes; error → `onExpired` once → a rerender with the same path and a new query → `src` is the
    new URL; an error on it → `onExpired` again; no `<img>` uses `imageUrl`; JPY prices.

- [x] **F6.3 · Products page** · lane C · deps F6.2, F4.2 · W5 · parallel-safe
  - **Files:** `src/_pages/products/**`, `app/(dashboard)/products/page.tsx`, `docs/pages/products.md`.
  - **Build:** table with Load more; "Processing" vs "Not processed" from `useCurrentPipeline().isRunning`;
    empty state linking to `/imports/new`; a text filter over loaded rows only, labelled with the
    count (M4); a detail `Modal` from the row (`medium`/`large`, description); an explainer for
    FAILED and PENDING; on `onExpired`, one list refetch per burst (further calls are ignored until
    that refetch settles, since dozens of thumbnails expire together), not once per page lifetime.
  - **Accept:** PROD-01, 02, 09, 10, 12..15.
  - **Tests:** empty state links to import; the filter label shows the loaded count and sends no
    request; the modal shows `medium`; a running pipeline → "Processing"; 20 `onExpired` calls → one
    refetch, and another after it settles → a second.
  - **Docs:** `docs/pages/products.md` (PDOC-09, `partial`).

### Done when (G6)

- [x] Gate checks pass; products in the index
- [ ] **Demo:** after G4, `/products` lists products in sku order with thumbnails, categories, tags ·
      another import → "Processing", then rows refresh live · thumbnails don't flash on refetch ·
      Load more appends · no `<img src>` points at a seller's `imageUrl`

**Result (2026-12-14):** not recorded as a gate run. The gate checks passed on each of the
milestone's PRs, and the demo's e2e part
([Demos](#demos-what-e2e-covers-and-what-is-checked-by-hand)) runs in CI on every pull request
since #54; nobody recorded its by-hand part.

---

# F7 · API keys and account

**Goal:** create one API key and see its secret once, revoke it, learn how to use it; see the account
with "Sign out (all devices)".
**Refs:** `docs/relay/domain.md` § API keys and roles, `docs/relay/api.md` § API keys, `docs/relay/screens.md` § API keys, § Account
· KEYS-01..11 · ACCT-01..04 · SPEC-06 · PDOC-10, 11
**Lanes:** K. W2: F7.1 → W3: F7.2 → W4: F7.3 ∥ F7.4. Gate **G7**.

### Tasks

- [x] **F7.1 · API key data and UI** · lane K · deps G1 · W2 · ⚠ `src/entities/api-key`
  - **Build:** `getApiKeys` (plain array; item tags + LIST); `createApiKey` (LIST; the secret only in
    the mutation result); `revokeApiKey(id)`; UI `ApiKeyPrefix`, `ApiKeyScopes`, `ApiKeyStatus`, last
    used ("never").
  - **Accept:** KEYS-01 (data, display), KEYS-05 (transport); X-LIST-02.
  - **Tests:** revoke refetches the list; no query cache entry holds a `key` field.

- [x] **F7.2 · Create and revoke** · lane K · deps F7.1 · W3 · parallel-safe
  - **Files:** `src/features/{create-api-key,revoke-api-key}/**`, `docs/specs/api-keys.md`.
  - **Build:** name (trimmed, 1–100) + scopes (≥ 1); the secret once in a `Modal` with `CopyButton`,
    held only in the dialog's own state and dropped on close (`useCreateApiKey` runs the mutation
    untracked, so the store never holds it, and there is no `reset()`); never the raw
    `apiKeyApi.useCreateApiKeyMutation`; "New key" disabled while an active key exists;
    `API_KEYS_DISABLED` keeps the list; `TOO_MANY_API_KEYS` and the hour-long 429 (minutes, no
    retry: AD1); validation under fields; revoke behind a confirm `Modal`; `API_KEY_NOT_FOUND` →
    the copy, then the caller refetches the list (a refused revoke invalidates nothing).
  - **Accept:** KEYS-02..05, 07..09; SPEC-06; M10.
  - **Tests:** the secret is gone after closing (store and DOM); disabled with an active key; 403
    keeps the list; revoke needs the confirm.
  - **Docs:** `docs/specs/api-keys.md` (SPEC-06), **Never:** (store, log or re-show the secret;
    enable "New key" while a key is active).

- [x] **F7.3 · API keys page** · lane K · deps F7.2 · W4 · parallel-safe
  - **Files:** `src/_pages/api-keys/**`, `app/(dashboard)/settings/api-keys/page.tsx`, `docs/pages/api-keys.md`.
  - **Build:** list, actions, empty state; "Using your key" (Bearer against `NEXT_PUBLIC_API_URL`,
    what `read` and `write` allow, a `curl` example, link to `/docs`); rotation = revoke then create.
  - **Accept:** KEYS-01, 06, 10, 11.
  - **Tests:** empty state; the usage block shows the configured base URL.
  - **Docs:** `docs/pages/api-keys.md` (PDOC-10, `real`).

- [x] **F7.4 · Account page** · lane K · deps F2.6 · W4 · parallel-safe
  - **Files:** `src/_pages/account/**`, `app/(dashboard)/settings/page.tsx`, `docs/pages/account.md`.
  - **Build:** email and role; `createdAt` only when known; `SignOutButton` with the DC15 explanation;
    a note that a role change shows after the next refresh; no password, email or deletion controls.
  - **Accept:** ACCT-01..04, AUTH-12; M7, M8.
  - **Tests:** `createdAt` hidden when absent; sign-out wired.
  - **Docs:** `docs/pages/account.md` (PDOC-11, `partial`; spec session).

### Done when (G7)

- [x] Gate checks pass; api-keys and account in the index
- [ ] **Demo:** create a key, Copy works, the dialog warns · close → secret gone, "New key" disabled ·
      `curl -H "Authorization: Bearer <secret>" :3000/jobs?limit=1` → 200 · revoke → the same `curl`
      → 401 · `/settings` shows email and role; sign-out works

**Result (2026-12-14):** not recorded as a gate run. The gate checks passed on each of the
milestone's PRs, and the demo's e2e part
([Demos](#demos-what-e2e-covers-and-what-is-checked-by-hand)) runs in CI on every pull request
since #54; nobody recorded its by-hand part.

---

# F8 · Overview

**Goal:** the home page from real data only: the current pipeline, recent activity, the failed count,
quick actions.
**Refs:** `docs/relay/screens.md` § Overview, `docs/relay/README.md` § Notes on the stack · OVER-01..07 · PDOC-03
**Lanes:** O. W5. Gate **G8**.

### Tasks

- [x] **F8.1 · Complete the overview** · lane O · deps F2.7, F3.5, F4.2, F4.6 · W5 · parallel-safe
  - **Files:** `src/_pages/overview/**`, `docs/pages/overview.md`.
  - **Build:** current-pipeline card (`useCurrentPipeline` + compact `PipelineStages` + link); recent
    activity (`JobsTable`, `limit: 20`, no Load more); failed count (`useDeadLetters({}, { limit: 100 })`
    → the count or "100+" when `nextCursor` is set, linking to `/failed`); quick actions kept; empty
    states; **no** statistics (M3).
  - **Accept:** OVER-01..03, 05..07.
  - **Tests:** `nextCursor` → "100+"; no pipeline → the import prompt; activity asks `limit=20`.
  - **Docs:** `docs/pages/overview.md` stays `partial` (statistics left out).

### Done when (G8)

- [x] Gate checks pass; overview doc updated in the index
- [ ] **Demo:** during an import `/` shows the running pipeline live and activity fills · the failed
      count matches `/failed` · a brand-new account shows every empty state and no zero-filled cards

**Result (2026-12-14):** not recorded as a gate run. The gate checks passed on each of the
milestone's PRs, and the demo's e2e part
([Demos](#demos-what-e2e-covers-and-what-is-checked-by-hand)) runs in CI on every pull request
since #54; nobody recorded its by-hand part.

---

# F9 · Playground, import history, admin keys

**Goal:** step 8's screens (`docs/relay/screens.md` § Optional). U17 and U17b (2026-12-04): the playground,
import history and admin API keys are all in scope. Each is
independent; the core works without them.
**Refs:** PLAY-01..03 · HIST-01..02 · ADMIN-01..05 · SPEC-08 · PDOC-12..14 · SHELL-04
**Lanes:** X. W6. Gate **G9**. Each adds its nav entry through **one CCR** to
`src/widgets/app-shell/config/nav-items.ts`: one data line (an admin entry carries
`roles: ['ADMIN']`, which F2.6 filters), committed in the screen's own PR, since the shell's PR18 is
below it ([Branch model](#branch-model)).

### Tasks

- [x] **F9.1 · Playground** · lane X · deps G3 · W6 · parallel-safe
  - **Since #51 (AD9):** the page and its nav entry exist only in a build with
    `NEXT_PUBLIC_TEST_JOB_TYPES=true`, against an API with `TEST_JOB_TYPES=true`.
  - **Files:** `src/features/submit-test-job/**`, `src/_pages/playground/**`,
    `app/(dashboard)/playground/page.tsx`, `docs/pages/playground.md`.
  - **Build:** MOCK and CHARGE forms with the API's ranges (`docs/relay/api.md` § `POST /jobs`), one
    `Idempotency-Key` per submit, link to the job, `deduplicated: true` highlighted, the shared-queue
    note.
  - **Accept:** PLAY-01..03; X-IDEM-01; X-VAL-02 (ranges).
  - **Tests:** key header; a replay shows `deduplicated`; 429 wait copy.
  - **Docs:** `docs/pages/playground.md` (PDOC-12, `real`).

- [x] **F9.2 · Import history** · lane X · deps G4 · W6 · parallel-safe
  - **Files:** `src/_pages/import-history/**`, `app/(dashboard)/imports/page.tsx`,
    `docs/pages/import-history.md`.
  - **Build:** one page of 20 imports; `getPipeline` per import with a `pipelineId` (N+1, M1);
    standalone imports link to their job; Load more manual only.
  - **Accept:** HIST-01, 02.
  - **Tests:** N+1 limited to the loaded page; nothing loads automatically.
  - **Docs:** `docs/pages/import-history.md` (PDOC-13, `partial`).

- [x] **F9.3 · Admin API keys** · lane X · deps G7 · W6 · ⚠ adds endpoints to `src/entities/api-key` (lane K idle)
  - **What it is:** an operator page for an `ADMIN` account that lists every account's API keys and
    revokes them in bulk (`docs/relay/api.md` §8). It is not the keys a seller pastes into their own
    server to drive Relay: that is the API keys screen, F7, already in scope.
  - **Files:** `src/entities/api-key/{api,model}/**` (admin endpoints only),
    `src/features/admin-revoke-api-keys/**`, `src/_pages/admin-api-keys/**`,
    `app/(dashboard)/admin/api-keys/page.tsx`, `docs/pages/admin-api-keys.md`, a section of
    `docs/specs/api-keys.md`.
  - **Build:** `getAdminApiKeys` infinite with exact `email` and `status`, hand-written types (not in
    OpenAPI); dry run → matched count; no email → a typed confirmation phrase; page for `ADMIN` only,
    403 copy; nav entry with `roles: ['ADMIN']` (a one-line CCR; F2.6's filter hides it from others,
    checked when the CCR is applied).
  - **Accept:** ADMIN-01..05; SHELL-04 (entry); SPEC-08 (L24).
  - **Tests:** no email → phrase required; 403 copy.
  - **Docs:** `docs/pages/admin-api-keys.md` (PDOC-14, `real`).

### Done when (G9)

- [x] Gate checks pass; each built page in the index with its nav entry merged
- [ ] **Demo:** a MOCK with `failureRate: 0.5` shows retries · the same CHARGE twice is deduplicated ·
      import history lists the G4 imports · admin (promoted account): dry run, then revoke by
      email

**Result (2026-12-14):** not recorded as a gate run. The gate checks passed on each of the
milestone's PRs, and the demo's e2e part
([Demos](#demos-what-e2e-covers-and-what-is-checked-by-hand)) runs in CI on every pull request
since #54; nobody recorded its by-hand part.

---

# F10 · Hardening and handover

**Goal:** e2e against the real API, a states and accessibility sweep, docs that match the code, and a
clear list of what deploying needs.
**Refs:** X-A11Y-01, X-STATE-01..04, X-TEST-01, X-PROC-01..06, X-DEPLOY-01/02 ·
[`integration.md` §5](relay/integration.md#5-deployment)
**Lanes:** T and D, plus micro-fixes in the owning lanes. W6. Gate **G10**.

### Tasks

- [x] **F10.1 · Playwright e2e against the real API** · lane T · deps G5 (G7 for keys) · W6 · ⚠ `e2e/**`
  - **Changed (2026-12-09):** Playwright instead of Cypress, to run Firefox and WebKit as well as
    Chromium ([ADR 0006](adr/0006-playwright-for-e2e.md)). Shipped as #52 (the journeys and the axe
    audit) and #54 (the suite in GitHub Actions against a Relay stack built from `relay-api`).
  - **Files:** `playwright.config.ts`, `e2e/*.spec.ts`, `e2e/support/**`, `e2e/stack/**`,
    `.github/workflows/e2e.yml`, the README e2e section, the `E2E_*` block in `.env.example`.
  - **Build:** a fresh account per test (`POST /auth/register`), signed in through
    `/api/session/login` with an `Origin` header; no shared storage state (refresh tokens are
    single-use, R4); `page.route` only for rare failures; the import journey only with
    `E2E_RUN_IMPORT=1` (it spends upload slips); axe (WCAG 2.2 AA) on every screen in both themes,
    in Chromium.
  - **Accept:** X-TEST-01 (e2e); U6 (a fresh account per test; `RATE_LIMITS=false` on the local API).
  - **Verify:** `npm run e2e` with the stack up (the API with `RATE_LIMITS=false` and
    `TEST_JOB_TYPES=true`, the worker with `LLM_PROVIDER=fake`); CI runs it on every pull request
    and on `main`.

- [x] **F10.2 · States and accessibility sweep** · lead + micro-tasks · deps G8 · W6
  - **Build:** per page, loading / empty / error with reference / not-found / 429 against its page doc;
    keyboard-only paths (sign-in, filters, Load more, drop zone, modals, tabs); visible focus;
    labels; badges never colour-only; both themes. Each finding → a micro-task in the owning slice,
    committed on PR38's branch as its own `fix(<scope>)` commit.
  - **Shipped (2026-12-10)** as two PRs: #50 (states, S-01..S-09) and #53 (accessibility, 23
    findings), with axe in the e2e suite holding every screen at zero WCAG 2.2 AA violations.
  - **Accept:** X-A11Y-01, X-STATE-01..04, X-STYLE-01.

- [x] **F10.3 · Docs sweep and notes for the user** · lead · deps F10.1, F10.2
  - **Build:** page docs match pages, index complete; Task 0 all ticked; README and
    `docs/SCRIPTS.md` current; `CLAUDE.md` reflects final conventions; ADR index; CCR log closed;
    every PR in the [PR map](#pr-map) merged, open for review, or parked with its reason; one
    message to the user with every AD note, the open decisions and what deploying needs.
  - **Accept:** X-PROC-02..05; X-DEPLOY-02 (told).

- [x] **F10.4 · Deploy readiness** · lead · **done 2026-12-16** on Vercel (U3,
      [ADR 0008](adr/0008-host-on-vercel.md)); the U4 fix and the script CSP below are left open
  - **Build, once decided:** production `NEXT_PUBLIC_API_URL=https://relay-jobs.duckdns.org` (the
    live API, [Deployment facts](#deployment-facts)) set before `next build`; hosting with
    HTTPS (Secure cookie, Web Locks) and HSTS (`next.config.ts` sends it only when the host's proxy sets `X-Forwarded-Proto: https`, exactly that value); the `Origin` check behind the host's proxy (the proxy
    keeps `Host` or sends `X-Forwarded-Host`; no `Referrer-Policy: no-referrer`); Dockerfile or the
    host's build; CI env; an ADR for hosting. Tell the user: the live API's `CORS_ORIGINS` and the
    prod bucket's CORS must name the dashboard's origin (the deploy template leaves `CORS_ORIGINS`
    empty, `relay-api/deploy/.env.example`; the live value can't be read from the repo);
    sign-ins share one address (M11).
  - **Before the deploy, in code:** the U4 fix needs the dashboard's side too. `postAuth`
    (`session-server/api/relay-auth.ts`) builds its headers from scratch and sends no client
    address, so an API that trusts the dashboard's `X-Forwarded-For` still sees one address. Forward
    the client address taken from the host proxy's own hop (never the raw incoming header, which would
    let a script rotate fake addresses past the password-guessing limit), or add a per-client limit
    in the three handlers keyed on that address. Which hop is trusted depends on U3.
  - **Script CSP:** today's CSP has no `script-src` or `connect-src`. A nonce-based policy
    (`node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md`) makes every page
    render per request and needs `proxy.ts` on `/login` and `/register`; `connect-src` must name the
    API, the socket and the upload bucket's origins. Decide it with the hosting.
  - **Accept:** X-DEPLOY-01, 02.

### Done when (G10)

- [x] Gate checks and `npm run build` pass; `npm run e2e` passes against the local stack and in CI
      (on `main`, 2026-12-10: 109 passed in Chromium, Firefox and WebKit)
- [ ] Every ID in the [coverage index](#requirement-coverage-index) is met, or marked rejected
      (with its L#) or blocked; every page doc is `real` or `partial` with its
      limitations
- [x] The user has the notes and the open decisions; F10.4 is done or explicitly parked (done on
      Vercel, 2026-12-16; the U4 fix left open)

### Demos: what e2e covers and what is checked by hand

Each gate's demo stays unticked until someone runs its manual part. The e2e suite repeats the rest on
every pull request, in Chromium, Firefox and WebKit, against a real Relay stack.

| Gate | In e2e (`e2e/*.spec.ts`)                                                                                                                                                                                                                                           | Not in e2e: check by hand                                                                                                                                                    |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G2   | `session`: register → signed in, the menu's email and role · reload stays signed in · sign-out in one tab → the other on `/login` · the wrong-password copy · `/jobs` signed out → sign-in and back · Relay unreachable → Retry recovers · sign out of all devices | two tabs reloaded together · one `/api/session/refresh` per reload · `relay_rt` is `HttpOnly` and `localStorage` empty                                                       |
| G3   | `jobs`: a MOCK sent through the API appears and reaches Done live · details follow it to Done · Cancel → Cancelled · Retry runs a failed job again · the connection drops → Reconnecting… → Live with the missed jobs                                              | "Attempt n of 3" with Retrying between · `/jobs?status=DEAD_LETTERED` survives a reload · `/jobs/not-a-uuid` → not found                                                     |
| G4   | `import` (`E2E_RUN_IMPORT=1`): the sample with "Import and enrich" → stages Completed live, products with thumbnails, listed on Imports and the overview · a mostly-bad import fails, Start over queues it again                                                   | a semicolon CSV refused before upload · a second import disabled while one runs · "Import only" report download · the worker stopped 40 s mid-pipeline · the demo kit (F4.9) |
| G5   | `failed`: mocks that fail for good grouped under their reason with the count · Retry one → it leaves the list · Retry all → every failed job of the tab retried                                                                                                    | a date window survives a reload · no repeated dry runs on filter changes                                                                                                     |
| G6   | `import`: products with thumbnails after an import                                                                                                                                                                                                                 | sku order · "Processing" then a live refresh on another import · no thumbnail flash · Load more · no `<img>` at a seller's `imageUrl`                                        |
| G7   | `api-keys`: the secret once, Copy, gone on close · a script calls Relay with the key and its job shows · a revoked key refused                                                                                                                                     | "New key" disabled while a key is active · `/settings` email, role and sign-out                                                                                              |
| G8   | `overview`: recent activity and the failed count, live, no pipeline yet · `import`: the overview lists the import                                                                                                                                                  | the running pipeline live during an import · a brand-new account's empty states                                                                                              |
| G9   | `playground`: a failing MOCK through its retry to Failed · the same request again → the same job · a CHARGE sent twice charges once · `admin` (CI's promoted account): a USER refused; filter by email and revoke                                                  | a MOCK with `failureRate: 0.5` showing retries · the admin dry run's count                                                                                                   |
| All  | `a11y`: axe, WCAG 2.2 AA, every screen in both themes: no violation                                                                                                                                                                                                | VoiceOver on the announcers · focus rings and borders in both themes · 320 px width · Safari scrolling                                                                       |

---

# Dependency order

```
F0 ─▶ F1 ═G1═▶ F2 ═G2═▶ F3 ═G3═▶ F4 ═G4═▶ F5 ═G5═▶ F6 ═G6═▶ F7 ═G7═▶ F8 ═G8═▶ F9 ═G9═▶ F10
             └─ after G1 the data layers of F3, F4, F6, F7 are built in parallel (W2–W3);
                their demos still wait for their gates, in order
```

**F1 is the critical path:** a contract wrong at G1 costs a CCR in every lane. **F3.4 is the one
merge point** across lanes (J, P, C). F0.5 de-risks F1: its spikes decide C4, C10 and C12 before
anyone codes against them.

Task-level edges (`A ─▶ B`: B needs A checked):

```
F0.1 ─▶ F0.2 ─▶ F0.3 ─▶ F0.4 ─▶ F0.5          F0.2 ─▶ F0.6 (lead, live)
F0.4 ─▶ F1.1, F1.11      F0.3 ─▶ F1.3      F0.5 ─▶ F1.6      F0.6a ─▶ F1.13
F1.1 ─▶ F1.2, F1.4       F1.2 ─▶ F1.5, F1.7, F1.8, F1.12   F1.6 ─▶ F1.7, F1.8
F1.3, F1.4, F1.5, F1.11, F0.5 ─▶ F1.12      F1.4, F1.5, F1.7, F1.10, F0.5 ─▶ F1.9
F1.5, F1.8 ─▶ F1.10
all F1, F0.6 ─▶ G1      (F0.6's live probe is waivable at G1 and then runs at G2)
G1 ─▶ F2.1, F2.2, F3.1, F3.2, F4.1, F4.3, F6.1, F7.1                       (W2)
F2.2 ─▶ F2.3, F2.4, F2.5, F2.6              F2.3, F2.6 ─▶ F2.7 ─▶ G2
F3.1 ─▶ F3.3, F3.7, F3.8, F5.1              F3.1, F3.2 ─▶ F3.5 ─▶ F3.6
F3.2, F3.7, F3.8, F4.1 ─▶ F3.9              F3.3, F4.1, F6.1, F2.3 ─▶ F3.4
F3.4, F3.6, F3.9 ─▶ G3
F3.1, F4.1 ─▶ F4.2      F4.1, F4.3, F3.1 ─▶ F4.4      F4.2, F4.4, U15 ─▶ F4.5
F4.1, F3.2, F3.8 ─▶ F4.6                    F3.1, F3.2, F3.7 ─▶ F4.7
F4.6, F4.7 ─▶ F4.8 ─▶ F4.9 ─▶ G4
F5.1, F4.7 ─▶ F5.2 ─▶ G5
F6.1 ─▶ F6.2            F6.2, F4.2 ─▶ F6.3 ─▶ G6
F7.1 ─▶ F7.2 ─▶ F7.3    F2.6 ─▶ F7.4          F7.3, F7.4 ─▶ G7
F2.7, F3.5, F4.2, F4.6 ─▶ F8.1 ─▶ G8
G3 ─▶ F9.1      G4 ─▶ F9.2      G7 ─▶ F9.3                                  (G9)
G5 ─▶ F10.1     G8 ─▶ F10.2     F10.1, F10.2 ─▶ F10.3     U3, U4 ─▶ F10.4  (G10)
```

Demos for G2–G8 need G2's working session; each gate's demo also needs the gates before it. The
[PR map](#pr-map) keeps both: every task's dependencies sit in its own PR or on its base chain, and
the stack runs in gate order.

---

# API discrepancies found

Each was confirmed against `relay-api` source, read-only, on branch `feature/deployment` at
`7f9c97f` (`git diff --stat 3b0a7de HEAD -- src` is empty, so nothing changed since the commit
named at the top of `docs/relay/api.md`). The API wins. **F1.13** corrects `docs/relay/`; each row is a note for
the user. New ones found later follow the [protocol](#when-the-api-disagrees-with-the-docs-mid-task)
and are appended as AD9 and on.

| #   | `docs/relay/` says                                                                                        | The API does                                                                                                                                                       | Evidence (`relay-api/…`)                                                                                                                                                                                    | Plan impact                                                                                                                                                                                                                  |
| --- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AD1 | A 429 lasts "until the window ends" (`api.md` § Rate limits and 429)                                      | The request over the limit starts a block of a **full `ttl`**: up to an hour on register and `POST /api-keys`                                                      | `node_modules/@nestjs/throttler/dist/throttler.guard.js` (block defaults to `ttl`); `node_modules/@nestjs/throttler/dist/throttler.service.js`; the API's own comment `src/common/rate-limit/rate-limit.ts` | Minutes from 120 s (L25); never auto-retry (F2.5, F7.2)                                                                                                                                                                      |
| AD2 | `error.message` is "safe to show" (`api.md` § The envelope)                                               | Only for domain errors. Framework errors carry raw text (e.g. Nest's "Cannot GET /x", parser messages)                                                             | `src/common/filters/domain-exception.filter.ts`                                                                                                                                                             | Framework codes never echo the message (F1.1, F1.2, F3.2)                                                                                                                                                                    |
| AD3 | `/ready` answers without the envelope (`api.md` § The envelope)                                           | Its 503 goes through the global filter, which ignores `@NoEnvelope`: `{ success: false, error: { code: 'SERVICE_UNAVAILABLE' } }`                                  | `src/health/health.controller.ts`; `src/common/filters/domain-exception.filter.ts`; `NoEnvelope` read only at `src/common/interceptors/response-envelope.interceptor.ts`                                    | `SERVICE_UNAVAILABLE` in the code list (F1.1); the dashboard never calls `/ready`                                                                                                                                            |
| AD4 | "A cursor the list didn't give is a 400" (`api.md` § Lists)                                               | Cursors are unsigned and only shape-checked: a cursor from the same list under other filters is accepted and pages from its position                               | `src/common/pagination/cursor.ts`                                                                                                                                                                           | Filters key the infinite query, so a filter change resets the cursor (F3.1)                                                                                                                                                  |
| AD5 | Retry clears `error`, `result`, `progress`, `startedAt`, `finishedAt` (`api.md` § `POST /jobs/:id/retry`) | It also clears `cancelRequested`, for single and bulk re-drive                                                                                                     | `src/jobs/engine/job-transition.service.ts` (`REDRIVE_RESET`), used by both re-drive paths                                                                                                                  | Upsert from the answer (F3.1); fixtures (F1.9)                                                                                                                                                                               |
| AD6 | Batches' "first event is when a worker starts them" (`integration.md` § Realtime)                         | A batch cancelled before its claim, or dead-lettered by the stranded-job sweep, fires CANCELLED or DEAD_LETTERED first                                             | `src/worker/jobs.processor.ts`; `src/jobs/api/jobs.service.ts`; `src/worker/stranded-job.sweeper.ts`                                                                                                        | None: an unknown job → `{Job,'LIST'}` covers it (F3.3)                                                                                                                                                                       |
| AD7 | Importing the same catalogue again "costs nothing" (`domain.md` § The product in one page)                | Products whose enrichment or image is FAILED are batched again (and, with Claude configured, billed again)                                                         | `src/jobs/handlers/import-csv/import-csv.fan-out.ts`; `src/products/product-state.ts`; `src/jobs/handlers/ai-enrich/ai-enrich.handler.ts`                                                                   | Copy on new-import and products (F4.5, F6.3)                                                                                                                                                                                 |
| AD8 | The API's `/docs` is "always current" (`README.md` § Run both locally)                                    | The route schemas are; the introduction is not: it says only register and login skip the Bearer (refresh does too), omits `details`, calls every list newest first | `src/docs/api-docs.ts`; acknowledged at `relay-api/docs/IMPLEMENTATION_PLAN.md`                                                                                                                             | Briefs trust `docs/relay/` and the source over the `/docs` intro                                                                                                                                                             |
| AD9 | Every job type, `MOCK` and `CHARGE` included, can be started (`domain.md` § Job types, as first written)  | Since 2026-12-09 the API takes `MOCK` and `CHARGE` only with `TEST_JOB_TYPES=true`, off by default; off, they are in neither the API nor `/docs`                   | `src/config/env.schema.ts` (`TEST_JOB_TYPES`), relay-api `dbac85d`                                                                                                                                          | #51: the build flag `NEXT_PUBLIC_TEST_JOB_TYPES`; without it `/playground` is a 404 hidden from the nav, and the type filters offer the 4 product types. The G3, G5 and G9 demos start MOCK jobs, so they need both flags on |

Checked and **not** a discrepancy (so not listed above): result fields per type, the bulk-retry
filter rule, refresh's `INVALID_CREDENTIALS`, and logout leaving access tokens alive are all already
in `api.md` (§ Jobs, § `POST /jobs/retry`, § Sessions); where `domain.md` or `screens.md` say less
or otherwise, it is a doc contradiction (DC12–DC15). Token lifetimes match the API's env defaults
(`src/config/env.schema.ts`); the plan reads `exp` anyway (SESSION-13).

### Deployment facts

Not a contract difference, so not an AD row, but `docs/relay/` is out of date and the user is told.
The checked commit `7f9c97f` is "Deploy to relay-jobs.duckdns.org…" (`git -C ../relay-api log`):
the API is live at `https://relay-jobs.duckdns.org` with `/docs` served
(`relay-api/README.md`), while `docs/relay/README.md` § Run both locally and `integration.md` § Deployment still
say the DuckDNS name "isn't chosen yet". F1.13 corrects both (the example `NEXT_PUBLIC_API_URL`
included); U3 and R9 now cover only where the dashboard is hosted; F10.4 starts from that URL. The
deploy template leaves `CORS_ORIGINS` empty (`relay-api/deploy/.env.example`), but the live
value isn't in the repo, so the docs mustn't claim it is empty: they say it must name the
dashboard's origin.

---

# Doc contradictions resolved

Between files inside this repo. F1.11 and F1.13 write the resolution down.

| #    | Contradiction                                                                                                                                                                  | Resolution                                                                                                 |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| DC1  | Query errors toast (`docs/PATTERNS.md` § Entity Model Hooks) vs open (`docs/relay/README.md` § Task 0) with an in-page not-found (`domain.md` § What to tell the user)         | Inline `ErrorState`; toasts for mutations (U2, F1.11)                                                      |
| DC2  | Jobs rows patched in place (`screens.md` § Jobs) vs only when the status didn't change (`integration.md` § Realtime)                                                           | integration.md (F3.3)                                                                                      |
| DC3  | Products refetch on import/image/AI success (`screens.md` § Products) vs any SUCCEEDED but MOCK/CHARGE (`integration.md` § Realtime)                                           | integration.md (F6.1)                                                                                      |
| DC4  | Signed-out broadcast optional (`integration.md` § Session) vs required (same section)                                                                                          | Required; token broadcast not built (L8)                                                                   |
| DC5  | Idempotency-Key on "every request that starts work" (`docs/relay/README.md` § Rules that hold everywhere) vs two routes (`api.md` § `Idempotency-Key`)                         | api.md                                                                                                     |
| DC6  | `PIPELINE_NOT_FOUND` copy says "job" (`domain.md` § What to tell the user)                                                                                                     | Pipeline wording (U9c)                                                                                     |
| DC7  | Connection badge in step 1 (`screens.md` § Build order), socket in step 2 (same section)                                                                                       | Built in F2.6 on the status slice, silent while idle; live in F3.4                                         |
| DC8  | Tab counts per `errorCode` once on open vs URL filters (`screens.md` § Failed jobs)                                                                                            | Per reason, labelled, plus "Refresh counts" (U12)                                                          |
| DC9  | Refetch on final (`integration.md` § Realtime) vs no per-job GETs (same section)                                                                                               | `{Job,id}`: only a mounted `getJob` refetches (L13)                                                        |
| DC10 | Retry any dead letter (`domain.md` § Statuses) vs a FAILED pipeline's import starts no batches (`screens.md` § Pipeline)                                                       | Retry warns, the page offers a new import (U13)                                                            |
| DC11 | Handler success bare (`integration.md` § Session), error bodies unspecified                                                                                                    | Bare success; Relay envelope for errors (L6)                                                               |
| DC12 | "Show Cancel when…" omits `effectCommitted` (`domain.md` § Cancelling) though the same section says such a CHARGE can't be cancelled                                           | `canCancel` adds `!effectCommitted` (F1.4)                                                                 |
| DC13 | Results per type (`domain.md` § Job types) list fewer fields than `api.md` § Jobs                                                                                              | Types and UI follow api.md (F1.4, F3.2)                                                                    |
| DC14 | "Retry all … with the current filters" (`domain.md` § Retrying a failed job) vs at least one filter required (`api.md` § `POST /jobs/retry`)                                   | Send the current filters (`type`, `from`) with the tab's `errorCode` and the fixed `deadLetteredTo` (F5.1) |
| DC15 | "Signs out every device" (`integration.md` § Session, `screens.md` § Account) vs access tokens and sockets live until `exp` (`api.md` § Sessions, `integration.md` § Realtime) | Copy: other devices are signed out within 15 minutes (F2.6, F7.4)                                          |
| DC16 | Generators "land lint-clean" (`.claude/skills/fsd/SKILL.md` § Running non-interactively) vs `fix` only at `plopfile.mjs`                                                       | F0.2 corrects the skill; F1.12 adds `fix` everywhere                                                       |
| DC17 | Nested feature example (`docs/PATTERNS.md` § Mappers) vs flat slices enforced (`eslint.config.mjs`)                                                                            | Flat names (F1.11)                                                                                         |
| DC18 | Entity mutation hook toasts and returns `undefined` (`docs/PATTERNS.md` § Entity Model Hooks) vs the form hook catching (§ Forms)                                              | `Result<T>` + `handledCodes` (L2)                                                                          |
| DC19 | Stub the network with `cy.intercept` (the template's `.claude/agents/test-writer.md`) vs e2e against the real API                                                              | Network stubs only to force rare failures: `page.route` since Playwright (F1.11, F10.1, ADR 0006)          |

---

# Decisions needed from the user

The plan proceeds on the default unless the user says otherwise. U1, U14, U16, U17, U17b and U19 were
answered on 2026-12-04; U15, U18 and U20 are asked at F0.1; the rest at the gate that needs them.

| #    | Decision                                                                                                                                                                                                                                                  | Recommended default, or the answer                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Needed by              |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| U1   | Brand and status colours (`docs/relay/README.md` § Task 0)                                                                                                                                                                                                | **Answered 2026-12-04:** replace the template's brand (another product's copper) with a palette suited to an ops dashboard, recommended in F1.3: zinc base, violet accent, seven status tones at WCAG AA in both themes. The user may change it later, so every colour stays a `globals.css` token                                                                                                                                                                                            | F1.3                   |
| U2   | How a failed query shows (`docs/relay/README.md` § Task 0)                                                                                                                                                                                                | Inline `ErrorState` with Reference and Retry; toasts for mutations only                                                                                                                                                                                                                                                                                                                                                                                                                       | F1.11                  |
| U3   | Where the dashboard is hosted (the API is live at `https://relay-jobs.duckdns.org`: [Deployment facts](#deployment-facts))                                                                                                                                | **Answered 2026-12-16:** Vercel, at `https://relay-front.vercel.app` (ADR 0008)                                                                                                                                                                                                                                                                                                                                                                                                               | F10.4                  |
| U4   | Sign-in path once deployed (`relay-api/docs/IMPLEMENTATION_PLAN.md`, M11)                                                                                                                                                                                 | Keep the Next handlers; accept shared limits (10 sign-ins, 60 refreshes a minute for everyone) until the API trusts the dashboard's `X-Forwarded-For`. Deliberate abuse is accepted too: a script that forges `Origin` can spend the shared budget and lock every user out of sign-in and renewal. **2026-12-16:** accepted for now, on Vercel (ADR 0008); the fix needs relay-api to trust each user's address that the dashboard server passes on, or a per-client limit at a trusted edge. | F10.4                  |
| U5   | Wait for API additions (`GET /pipelines`, `pipelineId` filter, `/auth/me`, event `type`/`pipelineId`) or ship workarounds                                                                                                                                 | Ship the documented workarounds, each behind one function with `TODO(M#)`                                                                                                                                                                                                                                                                                                                                                                                                                     | F4.2, F4.8             |
| U6   | Dev and e2e accounts under the shared `::1` limits                                                                                                                                                                                                        | One pre-registered account; sign in once per spec; `RATE_LIMITS=false` locally only if you choose. **Superseded by ADR 0006:** e2e registers an account per test, against an API with `RATE_LIMITS=false`                                                                                                                                                                                                                                                                                     | G2, F10.1              |
| U7   | Name the AI model in the UI?                                                                                                                                                                                                                              | Never; "estimate" only (the API can't say which model answered)                                                                                                                                                                                                                                                                                                                                                                                                                               | F3.9                   |
| U8   | Billing pages (PI)                                                                                                                                                                                                                                        | Out of scope                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | —                      |
| U9   | Display defaults the docs leave open                                                                                                                                                                                                                      | (a) Badge: Live = connected; Reconnecting… = retrying or the 5 s wait; Offline = offline or failing 30 s; nothing on the first connect. (b) Types: Import, AI enrichment, Images, Summary, Mock job, Charge. (c) "This pipeline doesn't exist, or isn't yours."                                                                                                                                                                                                                               | F1.1, F2.6             |
| U10  | "Current pipeline" detection                                                                                                                                                                                                                              | The 5 newest imports; `TOO_MANY_RUNNING_PIPELINES` at submit as the backstop                                                                                                                                                                                                                                                                                                                                                                                                                  | F4.2                   |
| U11  | Finding a pipeline's failed batches                                                                                                                                                                                                                       | Dead letters from `deadLetteredFrom = pipeline.createdAt` per type, `limit=100`, filtered by `pipelineId`; stop at the stage's DEAD_LETTERED count, the last page or 5 pages                                                                                                                                                                                                                                                                                                                  | F4.8                   |
| U12  | Failed-jobs counts, and a 429 in the middle of "Retry all"                                                                                                                                                                                                | Counts per reason on open (reused for 60 s) plus "Refresh counts"; a 429 stops the loop and the user resumes after `Retry-After`                                                                                                                                                                                                                                                                                                                                                              | F5.1, F5.2             |
| U13  | Retrying a FAILED pipeline's import; a pipeline "stop" by cancelling its import job                                                                                                                                                                       | Retry warns and points to a new import; no stop button, so no Cancel on a pipeline's import (job details, pipeline page)                                                                                                                                                                                                                                                                                                                                                                      | F3.7, F3.9, F4.6, F4.8 |
| U14  | Commits and pull requests during the build                                                                                                                                                                                                                | **Answered 2026-12-04:** agents commit on PR branches, never on `main`, with no AI attribution anywhere; one PR per logical part of the system ([PR map](#pr-map)), each reviewed by the user. The lead pushes and opens PRs without asking; only the user merges (U19)                                                                                                                                                                                                                       | F0.1 (PR01)            |
| U15  | Image links in the sample CSV                                                                                                                                                                                                                             | Direct public file links that answer `200 image/*` without a redirect; you approve the list the lead proposes at F0.1. **Answered 2026-12-04:** approved; 12 checked Unsplash links in the lead's notes                                                                                                                                                                                                                                                                                       | F0.1, F4.5             |
| U16  | Demo kit: run the **local** worker with `FAKE_LLM_DIRECTIVES=true` (a test-only switch, `relay-api/src/config/env.schema.ts`) to show a failed AI batch and its recovery                                                                                  | **Answered 2026-12-04: yes.** F4.9 is in scope; the user runs the local worker with the flag; the dashboard never edits `relay-api` or its `.env`                                                                                                                                                                                                                                                                                                                                             | F4.9                   |
| U17  | Which optional screens (step 8) to build                                                                                                                                                                                                                  | **Answered 2026-12-04:** the playground (F9.1) and import history (F9.2); admin keys too (U17b)                                                                                                                                                                                                                                                                                                                                                                                               | F9                     |
| U17b | Admin API keys (F9.3)? Not the keys a seller pastes into their own server to drive Relay (that is the API keys screen, F7, in scope), but an `ADMIN`-role operator page that lists every account's keys and revokes them in bulk (`docs/relay/api.md` §8) | **Answered 2026-12-04:** build it (F9.3)                                                                                                                                                                                                                                                                                                                                                                                                                                                      | F9.3 (W6)              |
| U18  | Start the relay-api stack at F0.1 (`CORS_ORIGINS` with `http://localhost:3001`, S3 configured), or waive G1's live contract probe                                                                                                                         | Start it at F0.1 so F0.6 runs beside F0.2–F0.5; waive only if it can't run, and the probe moves to G2 (R18)                                                                                                                                                                                                                                                                                                                                                                                   | F0.1, G1               |
| U19  | Standing permission to push PR branches and open PRs without asking each time                                                                                                                                                                             | **Answered 2026-12-04:** granted to the lead: push its feature branches and open PRs without asking; `--force-with-lease` only after a rebase onto a merged base. **Never merge**, never push to `main` (`CLAUDE.md` § Commits & Pull Requests)                                                                                                                                                                                                                                               | PR01                   |
| U20  | How PRs are merged                                                                                                                                                                                                                                        | **Answered 2026-12-05, by merging #6:** a merge commit per PR. Stacked PRs then need only a retarget to `main`, never a rebase or a force-push; `main` keeps each task commit                                                                                                                                                                                                                                                                                                                 | PR01's merge           |
| U21  | Who reviews a task besides the lead's gate                                                                                                                                                                                                                | **Answered 2026-12-05:** each agent tests its own code and what it touches; a separate reviewer only for sensitive or security parts, once, at the end ([Independent review](#independent-review-sensitive-parts-only)); `review-team` later or on request                                                                                                                                                                                                                                    |
| U22  | Code comments                                                                                                                                                                                                                                             | **Answered 2026-12-05:** no informational comments; a comment only where the code can't be understood without it (`CLAUDE.md` § Comments); the code is the source of truth                                                                                                                                                                                                                                                                                                                    |

## Lead decisions (recorded, not asked)

| #   | Decision                                                                                                                                                              | Why                                                                                                                                                                                     |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L1  | Session handlers live in `features/session-server`; no `server-only` package; an ESLint import guard instead (F1.11)                                                  | Thin route files (SESSION-07), no new dependency (ADR 0002)                                                                                                                             |
| L2  | Mutation hooks return `Result<T>` and take `handledCodes`                                                                                                             | Forms need typed failures; settles DC18                                                                                                                                                 |
| L3  | Cursor lists use `build.infiniteQuery`, no `maxPages` at first (subject to S1)                                                                                        | Filters key the cache (AD4); ADR 0004                                                                                                                                                   |
| L4  | `NEXT_PUBLIC_API_URL` is required                                                                                                                                     | A relative URL can't reach another origin                                                                                                                                               |
| L5  | Build `proxy.ts`, a cookie-absent redirect only                                                                                                                       | No flash of the dashboard; never refreshes (SESSION-15)                                                                                                                                 |
| L6  | Handlers answer success bare `{ accessToken, user }`; errors as Relay envelopes                                                                                       | Matches `integration.md` § Session; one error parser everywhere (DC11)                                                                                                                  |
| L7  | Logout runs inside the `relay-refresh` lock                                                                                                                           | A refresh mid-logout would mint a token after revocation                                                                                                                                |
| L8  | Only `signed-out` is broadcast (SESSION-09's optional token broadcast is not built)                                                                                   | Smaller surface; each tab refreshes under the lock anyway                                                                                                                               |
| L9  | Without `navigator.locks`: a per-tab promise and queue (sign-out and refresh wait for each other) and a console warning                                               | Dev over a LAN IP must still work (SESSION-19)                                                                                                                                          |
| L10 | The shell is documented in `overview.md`                                                                                                                              | `docs/pages/README.md` § Writing a page doc puts route-less screens in a host doc                                                                                                       |
| L11 | Redux slices by hand; `useSelector` with each slice's selectors below `app`; no `redux-slice` generator (removed after the build, with its `// plop:reducer` marker)  | The generator writes into `features/` and needs `app` types                                                                                                                             |
| L12 | `SESSION_ROUTES` beside `API_ROUTES`                                                                                                                                  | Same-origin paths don't mix with API paths                                                                                                                                              |
| L13 | Refetch on final through `{Job,id}`                                                                                                                                   | Only a mounted details query refetches (DC9)                                                                                                                                            |
| L14 | No client-sent `X-Request-Id` (X-ERR-05 not built)                                                                                                                    | The server's id serves "Reference"                                                                                                                                                      |
| L15 | Native `datetime-local` for date filters                                                                                                                              | No date-picker dependency                                                                                                                                                               |
| L16 | No dead-letter badge in the nav                                                                                                                                       | It would poll a 300-a-minute counter                                                                                                                                                    |
| L17 | CI runs the four checks and the build, no e2e. **Superseded (#54, ADR 0006):** `e2e.yml` runs the suite on every pull request against a Relay stack it starts         | e2e needs the API stack                                                                                                                                                                 |
| L18 | Drop `NEXT_PUBLIC_MEDIA_HOST` and `remotePatterns`; plain `<img>`                                                                                                     | Signed S3 links change on every fetch (PROD-08)                                                                                                                                         |
| L19 | Realtime code in `shared/api/realtime`; reactions return tags; the provider owns the batcher                                                                          | One batcher, pure testable reactions                                                                                                                                                    |
| L20 | No `dead-letter` or `user` entity                                                                                                                                     | A dead letter is a `Job`; the viewer is the only user                                                                                                                                   |
| L21 | Widgets only for blocks with two users: app-shell, jobs-table, pipeline-stages, dead-letters-table                                                                    | Pages First (`docs/STRUCTURE.md` § Slices)                                                                                                                                              |
| L22 | A `beforeunload` warning while uploading or submitting                                                                                                                | IMPORT-18 asks the plan to decide                                                                                                                                                       |
| L23 | `realtime.md` (SPEC-07) is written, as a contract                                                                                                                     | Four lanes code against it                                                                                                                                                              |
| L24 | The admin bulk revoke is a section of `api-keys.md` (SPEC-08)                                                                                                         | Same domain, one file                                                                                                                                                                   |
| L25 | 429 copy in seconds below 120 s, whole minutes from 120 s                                                                                                             | AD1: blocks of up to an hour                                                                                                                                                            |
| L26 | Each infinite list's LIST invalidation window (`{Job,'LIST'}`, `{Product,'LIST'}`) is `max(1 s, its loaded pages × 1 s)`                                              | Each invalidation refetches every loaded page; this caps a list at ~60 GETs a minute against its route's own 300-a-minute counter per account, shared by all tabs                       |
| L27 | Upgrade the plop templates (F1.12) rather than hand-fix every generated file                                                                                          | Sub-agents start from generated code                                                                                                                                                    |
| L28 | PRs stack in one chain in gate order (the PR map), not a tree of sibling branches. **Superseded:** from W2 on, PRs targeted `main` once their dependencies had merged | Gates close in order and each demo stands on the one before, so the branch passing a gate must hold every earlier one; parallel work comes from early-cut branches, rebased while local |
| L29 | Worktrees are sibling folders made by `/worktree-new` (`../relay-front.worktrees/<slug>`), not `.claude/worktrees/`                                                   | The repo's own command puts them outside the tree, so ESLint, Steiger, `tsc` and Vitest never scan another branch's files                                                               |
| L30 | A task's plan tick and Task 0 tick ride in the task's own commit                                                                                                      | The reviewer sees which tasks a PR completes, and a stacked branch sees its dependencies checked once it takes in its base                                                              |

---

# Missing from the API

From [`screens.md` → Missing from the API](relay/screens.md#missing-from-the-api)
(`docs/relay/screens.md` § Missing from the API). Each workaround sits behind one function so it can be swapped
when `relay-api` adds the route (`relay-api/docs/IMPLEMENTATION_PLAN.md`).

| #   | Missing                                                   | Workaround                                                                                                                    | Task             |
| --- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| M1  | `GET /pipelines`                                          | Newest import with a `pipelineId` from `GET /jobs?type=import.csv&limit=5`; N+1 in history                                    | F4.2, F9.2       |
| M2  | A `pipelineId` filter on `/jobs` and `/jobs/dead-letters` | Scan dead letters from `createdAt`; scan `ai.enrich` jobs for the cost, shown only when the scan reaches the pipeline's start | F4.8             |
| M3  | Statistics                                                | Left out; nothing faked                                                                                                       | F8.1             |
| M4  | Product search, filters, total                            | Filter over loaded rows, labelled                                                                                             | F6.3             |
| M5  | Per-attempt history                                       | Latest error and latest start → finish                                                                                        | F3.9             |
| M6  | Lower-cased emails                                        | Closed 2026-12-07 (relay-api `07891b5`); `emailSchema` still trims and lower-cases                                            | F1.2, F2.4, F2.5 |
| M7  | `/auth/me`; the user in the refresh answer                | Decode the access token in the handler; `createdAt` only after a sign-in                                                      | F2.1, F1.5, F7.4 |
| M8  | Password change or reset; account deletion                | Left out; listed as limitations                                                                                               | F7.4             |
| M9  | Pipeline cancel; pipeline events                          | No cancel; on any job event refetch cached pipelines that are RUNNING or still count QUEUED/RUNNING batches, batched          | F4.1, F4.8       |
| M10 | Which model answered; whether API keys are on             | No model name; `API_KEYS_DISABLED` handled when it comes                                                                      | F3.9, F4.8, F7.2 |
| M11 | A per-address limit that sees the client behind Next      | None; tell the user (U4)                                                                                                      | F2.1, F10.4      |
| —   | Date or multi-status filter on `GET /jobs`                | Left out                                                                                                                      | F3.6             |
| —   | A single-product route                                    | The detail modal uses the row's data                                                                                          | F6.3             |
| —   | Readable rate-limit headers                               | Only `Retry-After` after a 429; no meter                                                                                      | F1.2             |
| —   | Batch job ids in the pipeline view                        | The M2 scan                                                                                                                   | F4.8             |
| —   | Upload preview on the API                                 | Parsed in the browser                                                                                                         | F4.3             |
| —   | `type` and `pipelineId` on `job.updated`                  | Typed optional; the type read from the cache                                                                                  | F1.4, F3.3       |

- **2026-12-17 · M4:** relay-api answers `GET /products?q=` (sku or name) with a `total` since
  2026-12-15 (relay-api `0517f74`); the products page now searches with it and shows the count, in
  place of the loaded-rows filter. Filters by category, tag or status and a sort are still missing.

---

# Risks

| #   | Risk                                                                                                                                                                    | Mitigation                                                                                                                                 | Where                  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- |
| R1  | The API's `CORS_ORIGINS` doesn't allow `:3001` (its `.env.example` names `:3000`)                                                                                       | Preflight at F0.6 and every gate; ask the user to set it                                                                                   | F0.6                   |
| R2  | The S3 bucket's CORS rule doesn't allow `:3001`                                                                                                                         | Checked at F0.6; build the upload anyway; tell the user (IMPORT-20)                                                                        | F0.6, G4               |
| R3  | Shared `::1` limits: 5 registrations an hour, 10 sign-ins a minute for the machine                                                                                      | One demo account for the demos; e2e registers an account per test against an API with `RATE_LIMITS=false` (ADR 0006)                       | G2, F10.1              |
| R4  | Single-use refresh tokens vs Strict Mode double effects, sessions shared between e2e tests, racing tabs                                                                 | Web Lock, a module-level start-up guard, no storage state shared between e2e tests                                                         | F1.7, F2.3, F10.1      |
| R5  | Rate budget: socket storms × infinite queries refetching every loaded page                                                                                              | The batcher; LIST only on status change; L26 window for jobs and products; burst tests; `maxPages` by CCR                                  | F1.8, F3.3, F3.4, F6.1 |
| R6  | Parallel agents in one working tree                                                                                                                                     | One worktree per PR; within one, write sets, scoped checks, quiet gates, the review gate                                                   | all                    |
| R7  | ESLint boundaries reject `@x` between entities (`eslint.config.mjs`)                                                                                                    | Probe at F0.1; config fix at F0.2                                                                                                          | F0.1, F0.2             |
| R8  | RTK 2.12 infinite-query utilities unproven                                                                                                                              | Spike S1 before the freeze; fallback hand-accumulated cursors (ADR 0004)                                                                   | F0.5                   |
| R9  | Deployment facts unknown (where the dashboard is hosted, HTTPS, the live `CORS_ORIGINS`, bucket CORS)                                                                   | Answered at F10.4 (ADR 0008)                                                                                                               | F10.4                  |
| R10 | The API changes during the build (emails lower-cased, event fields, billing, deploy fixes)                                                                              | Workarounds behind one function; unknown codes get generic copy + Reference; re-check the `api.md` (intro) stamp at gates                  | all gates              |
| R11 | Status colours lack contrast in dark mode                                                                                                                               | Every pair in the recommended palette clears AA at planning; F1.3's contrast test; fixes change lightness only; F10.2                      | F1.3, F10.2            |
| R12 | jsdom limits (layout, XHR progress, locks, BroadcastChannel)                                                                                                            | Spike S2; polyfills; pure-function tests; real flows in demos and e2e                                                                      | F0.5, F1.9             |
| R13 | Next 16 changes: `proxy.ts`, `params` as a Promise                                                                                                                      | Spike S3; F2.1 and F3.9 handle them with tests                                                                                             | F0.5, F2.1, F3.9       |
| R14 | An import is silent after its last batch while it writes the report and fans out                                                                                        | "Finishing import…"                                                                                                                        | F4.6                   |
| R15 | AI batches flap RUNNING ↔ QUEUED with `attempts` going down when the model is busy                                                                                      | Calm badge; pipeline.md explains it (`relay-api/src/jobs/engine/job-transition.service.ts`)                                                | F4.6                   |
| R16 | A killed worker leaves jobs RUNNING ~30 s, then `attempts + 1`                                                                                                          | No "stuck" UI; the G4 demo rehearses it                                                                                                    | G4                     |
| R17 | Signed image links may expire early once deployed                                                                                                                       | On an image error, adopt the re-signed URL; one list refetch per burst of errors                                                           | F6.2, F6.3             |
| R18 | G1 closes on the stack waiver, without the live contract probe                                                                                                          | Frozen types checked against the relay-api DTO source; the probe runs at G2; a mismatch is a CCR                                           | G1, G2                 |
| R19 | A long stack of unreviewed PRs: each merge, CCR or review fix low in the stack means updating every branch above it (a merge while open, a rebase once its base merges) | Disjoint write sets keep rebases mechanical; the lead rebases bottom-up with nothing in flight; merging in map order keeps the stack short | all PRs                |

---

# Out of scope

- Billing: `/pricing`, `/settings/billing`, plans, spend limits (PI has no spec; U8).
- Statistics, charts, a chart library (`docs/relay/README.md` § Notes on the stack; M3).
- Password change or reset, email change, account deletion (M8).
- Server-side product search, filters or sorting (M4); column mapping on the API.
- Pipeline cancel, or a stop through the import job (M9; U13).
- An attempts timeline or logs (M5); naming the AI model (U7); a rate-limit meter (X-429-03).
- Docker and hosting until U3 is decided (F10.4).
- Any change to `relay-api`, its `.env` or its docs.
- OpenAPI code generation; TanStack Query or any second data library.
- Server-side fetching or rendering of Relay data: the token lives only in the browser.
- A client-sent `X-Request-Id` (L14); the cross-tab token broadcast (L8).

---

# Contract change log

The lead appends a row for each accepted CCR.

| CCR        | Date       | Contract / file                            | Change                                                                                                                                                                     | Requested by | Consumers told              |
| ---------- | ---------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | --------------------------- |
| CCR-W1a-1  | 2026-12-04 | C1 `shared/types`                          | `Result<T>` is `{ ok, data } \| { ok, error }`; `RelayError.code` always a string (`NETWORK_ERROR`, `UNKNOWN_ERROR` for non-API kinds); `getErrorMessage` options optional | F1.11        | F1.2, F1.12 (briefs)        |
| CCR-W1a-2  | 2026-12-04 | C3 `api.md` caps row                       | Cap copy per code (domain.md §8); a place frees on job/pipeline finish, key revoke, or a slip turning 24 h old                                                             | F1.1         | F1.13 (applied by the lead) |
| CCR-W1a-3  | 2026-12-04 | C9 `safeReturnPath`                        | Also refuses `/\\host` and control characters                                                                                                                              | F1.6         | F1.2, F2.3, F2.4            |
| CCR-W1a-4  | 2026-12-04 | C9 `shared/lib/utils.ts`                   | `cn` knows the `text-body-*` sizes (`extendTailwindMerge`)                                                                                                                 | F1.3         | F1.2                        |
| CCR-W1a-5  | 2026-12-04 | C7 re-auth                                 | Remember the request's token; the resend's answer is final; the L9 per-tab queue                                                                                           | F1.6         | F1.7                        |
| CCR-W1a-6  | 2026-12-04 | C8 batcher                                 | `flush(extraTags?)`, one dispatch; F3.4's connect uses it                                                                                                                  | F1.6         | F1.8, F3.4                  |
| CCR-W1a-7  | 2026-12-04 | F2.1 handlers                              | Refresh without a cookie → 401 `INVALID_REFRESH_TOKEN`; Login with no answer → 503                                                                                         | F1.13        | F2.1                        |
| CCR-W1a-8  | 2026-12-04 | L1 lint guard                              | The `session-server` override ignores its test files (they need `@/shared/api/msw`)                                                                                        | F1.11        | F1.11, F2.1                 |
| CCR-W1a-9  | 2026-12-04 | F2.3 proactive refresh                     | Timed from receipt over `exp − iat`, a half-life floor; never `exp` vs the browser clock                                                                                   | F1.6         | F2.3                        |
| CCR-W1a-10 | 2026-12-04 | F3.5                                       | `ROUTING_PATH.JOB_DETAILS(id)`, the name F1.1 froze                                                                                                                        | F1.1         | F3.5                        |
| CCR-5      | 2026-12-04 | C9 `public-api-url.ts`                     | Drops the dead `''` fallback                                                                                                                                               |
| CCR-F1.7-1 | 2026-12-05 | `shared/config/realtime.ts`                | `REFRESH_CLIENT_TIMEOUT_MS` (15 s) and `AbortSignal.timeout` on the refresh fetch; `session.md` §6                                                                         |
| CCR-F2.2-2 | 2026-12-06 | `email.ts`                                 | **Not applied:** waits for relay-api's own email rule to change                                                                                                            |
| CCR-F7.1   | 2026-12-06 | the store's DevTools                       | **Deferred:** an `actionSanitizer` hiding a new key's secret from Redux DevTools (security review)                                                                         |
| CCR-F6.3   | 2026-12-07 | `ProductThumbnail`                         | A size prop, so the product modal shows the medium and large images                                                                                                        |
| CCR-F7.4   | 2026-12-07 | `ROLE_LABELS`                              | Moved to `entities/session`                                                                                                                                                |
| CCR-2      | 2026-12-07 | `session.md` §7                            | The revoked-session copy and where it shows (`/login`)                                                                                                                     |
| CCR-F5.2   | 2026-12-07 | `dead-letter-redrive.md`, `job-actions.md` | The redrive decisions and `onRunningChange`; the list warning note                                                                                                         |
| CCR-F2-2   | 2026-12-07 | shell tests                                | Reworked for the new session gate                                                                                                                                          |
| CCR-F6.3b  | 2026-12-08 | `useProducts`                              | `refetch` returns a Promise, dropping the page's second subscription                                                                                                       |
| CCR-C8     | 2026-12-08 | C8, `realtime.md`                          | The socket's refresh at most once per 15 s per connection, backing off 5 → 60 s, skipped when the token changed since the handshake                                        |
| CCR-F9.3   | 2026-12-08 | nav items                                  | The admin entry, shown to `ADMIN` only                                                                                                                                     |
| CCR-F8.1   | 2026-12-08 | `useCurrentPipeline`                       | Also returns the import job                                                                                                                                                |
| CCR-S1     | 2026-12-09 | `@/shared/lib/hooks`                       | Exports the 429 wait hook the pages share                                                                                                                                  |
| CCR-S3     | 2026-12-09 | `RelayError`                               | **Deferred:** `receivedAt`, so a remount doesn't restart a cached 429's wait                                                                                               |

Closed at F10.3 (2026-12-10). Open from it: CCR-F2.2-2, CCR-F7.1 and CCR-S3, in the notes for the user.

---

# Requirement coverage index

Every ID in the catalogue → the task(s) that deliver it. "gate" = the review gate or every gate;
"rejected" = deliberately not built, with the decision that says why.

| Group    | ID → task                                                                                                                                                                                                                                                                                            |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T0       | 01 F0.2 · 02 F0.2 · 03 F0.2 · 04 F0.2, F1.2 · 05 F0.2, F1.11, F1.12 · 06 F1.1 · 07 F1.2, F1.3, F1.11 · 08 F0.3 · 09 F0.3 · 10 F1.3 · 11 F0.4 · 12 F0.4 · 13 F0.4 · 14 F0.2, F1.9 · 15 F0.4 · 16 F0.4 · 17 F0.1 (every brief)                                                                         |
| X-ENV    | 01 F0.2, F1.1 · 02 F0.2, F1.2 · 03 F1.2 · 04 F1.2, F1.7                                                                                                                                                                                                                                              |
| X-DATA   | 01 F1.11, F2.1, gate · 02 F1.4, F1.5 · 03 F1.2, F3.3                                                                                                                                                                                                                                                 |
| X-CACHE  | 01 F1.2                                                                                                                                                                                                                                                                                              |
| X-ERR    | 01 F1.2 · 02 F1.1 · 03 F1.2, F1.3 · 04 F1.1, F1.2 · 05 rejected (L14)                                                                                                                                                                                                                                |
| X-VAL    | 01 F1.2 (+ every form) · 02 F1.2, F1.12, F9.1 · 03 F1.2, F3.9, F4.8                                                                                                                                                                                                                                  |
| X-IDEM   | 01 F1.2, F3.1, F4.4, F9.1 · 02 F3.1, F4.1 · 03 F1.1, F4.4 · 04 F1.2                                                                                                                                                                                                                                  |
| X-429    | 01 F1.1, F1.2, F2.4 · 02 F1.2 · 03 F1.2 (no meter) · 04 F1.8, F3.4                                                                                                                                                                                                                                   |
| X-LIST   | 01 F1.12, F3.1 · 02 F3.1, F6.1, F7.1 · 03 F0.5, F3.1, F3.3                                                                                                                                                                                                                                           |
| X-URL    | 01 F3.6, F5.2                                                                                                                                                                                                                                                                                        |
| X-STATE  | 01 F1.3, F3.5, F3.9, F10.2 · 02 F1.3, F1.11 · 03 F3.9, gate, F10.3 · 04 F3.1, F3.7                                                                                                                                                                                                                   |
| X-BADGE  | 01 F1.4, F3.2 · 02 F1.4, F4.1                                                                                                                                                                                                                                                                        |
| X-ATT    | 01 F1.4, F3.2                                                                                                                                                                                                                                                                                        |
| X-PROG   | 01 F1.3, F1.4, F3.2                                                                                                                                                                                                                                                                                  |
| X-TIME   | 01 F1.2, F3.5                                                                                                                                                                                                                                                                                        |
| X-FMT    | 01 F1.2, F1.5 · 02 F1.4, F1.5                                                                                                                                                                                                                                                                        |
| X-A11Y   | 01 F0.3, F1.3, F10.2                                                                                                                                                                                                                                                                                 |
| X-STYLE  | 01 F0.3, F1.3, gate, F10.2                                                                                                                                                                                                                                                                           |
| X-FSD    | 01 F1.11, gate · 02 F1.11, F1.12 · 03 F1.2, F1.11                                                                                                                                                                                                                                                    |
| X-PROC   | 01 gate · 02 page tasks, F10.3 · 03 F1.6 + spec tasks · 04 F1.13, protocol · 05 [Branches, commits and PRs](#branches-commits-and-pull-requests), F10.3 · 06 F1.6, gate                                                                                                                              |
| X-TEST   | 01 F1.9, every task, F10.1                                                                                                                                                                                                                                                                           |
| X-DEPLOY | 01 F1.11, F10.4 · 02 F10.3, F10.4                                                                                                                                                                                                                                                                    |
| SESSION  | 01 F1.2, F1.7 · 02 F2.1 · 03 F2.1 · 04 F2.1 · 05 F2.1 · 06 F2.1 · 07 F2.1 · 08 F1.7 · 09 F1.7, F2.2, F2.3 (token broadcast rejected, L8) · 10 F1.2 · 11 F1.2 · 12 F1.7 · 13 F2.3 · 14 F2.3 · 15 F2.1 · 16 F2.2, F2.6, F3.4 · 17 F1.7, F2.1 · 18 F1.5, F2.2 · 19 F1.7 · 20 F1.6, F1.7 · 21 F2.2, F2.3 |
| AUTH     | 01 F2.4 · 02 F1.2, F2.4 · 03 F2.4 · 04 F2.4 · 05 F2.2, F2.5 · 06 F2.5 · 07 F2.5 · 08 F2.5 · 09 F2.2, F2.4, F2.5 · 10 F2.3, F2.4 · 11 F2.3 · 12 F2.6, F7.4                                                                                                                                            |
| SHELL    | 01 F2.6, F2.7 · 02 F1.8, F2.6, F3.4 · 03 F2.6 · 04 F2.6, F9.3 · 05 F2.3 · 06 F1.10 · 07 F2.1, F2.3 · 08 F0.4                                                                                                                                                                                         |
| RT       | 01 F1.8, F3.4 · 02 F1.8 · 03 F3.4 · 04 F3.4 · 05 F3.3 · 06 F3.3 · 07 F3.3 · 08 F3.3 · 09 F3.3 · 10 F3.3 · 11 F4.1, F3.4 · 12 F6.1, F3.4 · 13 F3.4 · 14 F3.3 · 15 F1.8, F3.4 · 16 F1.4, F3.3 · 17 F3.4                                                                                                |
| JOBS     | 01 F3.1, F3.6 · 02 F3.2, F3.5 · 03 F3.5 · 04 F3.3, F3.4, F3.6 · 05 F3.6 · 06 F3.6 · 07 F3.6                                                                                                                                                                                                          |
| JOB      | 01 F3.1, F3.9 · 02 F1.4, F3.2 · 03 F1.4, F3.2 · 04 F3.9 · 05 F3.9 · 06 F1.4, F3.7 · 07 F3.7 · 08 F3.1, F3.7 · 09 F3.7 · 10 F3.7 · 11 F3.1, F3.8 · 12 F3.7, F3.8 · 13 F3.9 · 14 F3.9 · 15 F3.3, F3.9 · 16 F1.4, F3.2 · 17 F3.9 · 18 F3.7, F4.8 · 19 F3.7, F3.9 · 20 F3.2                              |
| IMPORT   | 01 F4.4 · 02 F4.3 · 03 F4.3 · 04 F4.4 · 05 F4.4 · 06 F4.1, F4.4 · 07 F4.3 · 08 F4.3, F4.4 · 09 F4.3, F4.4 · 10 F4.1, F4.4 · 11 F4.4 · 12 F4.4 · 13 F4.4 · 14 F4.2, F4.4, F4.5 · 15 F4.5 · 16 F4.3 (optional) · 17 F4.5 · 18 F4.4 · 19 F4.5 · 20 F0.6, F4.5                                           |
| PIPE     | 01 F4.1, F4.8 · 02 F4.6 · 03 F4.6 · 04 F1.4, F4.6 · 05 F4.6 · 06 F4.8 · 07 F4.8 · 08 F4.1, F3.4 · 09 F4.7, F4.8 · 10 F4.8 · 11 F4.8 · 12 F4.8 · 13 F4.6, F4.8 · 14 F4.8 · 15 F4.8 · 16 F4.8                                                                                                          |
| FAIL     | 01 F3.1, F5.2 · 02 F1.4, F5.2 · 03 F3.1, F5.2 · 04 F3.1, F5.2 · 05 F4.7 · 06 F4.7 · 07 F5.1 · 08 F5.1 · 09 F5.1 · 10 F5.1 · 11 F5.1, F5.2 · 12 F3.3, F5.2 · 13 F4.7 · 14 F4.7, F5.2 · 15 F5.1 · 16 F5.1 · 17 F5.1                                                                                    |
| PROD     | 01 F6.1, F6.3 · 02 F6.2, F6.3 · 03 F1.5, F6.2 · 04 F1.5, F6.2 · 05 F1.5, F6.2 · 06 F1.5 · 07 F1.5, F6.2 · 08 F0.4, F6.2 · 09 F6.2, F6.3 · 10 F6.3 · 11 F6.1, F3.4 · 12 F6.3 · 13 F6.3 · 14 F6.3 · 15 F4.2, F6.3                                                                                      |
| KEYS     | 01 F1.5, F7.1, F7.3 · 02 F7.2 · 03 F7.2 · 04 F1.5, F7.2 · 05 F7.1, F7.2 · 06 F7.3 · 07 F7.2 · 08 F7.2 · 09 F7.2 · 10 F1.3, F7.3 · 11 F7.3                                                                                                                                                            |
| ACCT     | 01 F1.5, F7.4 · 02 F7.4 · 03 F7.4 · 04 F7.4                                                                                                                                                                                                                                                          |
| OVER     | 01 F4.2, F4.6, F8.1 · 02 F3.5, F8.1 · 03 F8.1 · 04 F2.7 · 05 F2.7, F8.1 · 06 F3.4, F8.1 · 07 F8.1                                                                                                                                                                                                    |
| PLAY     | 01 F9.1 · 02 F9.1 · 03 F9.1 (in scope, U17)                                                                                                                                                                                                                                                          |
| HIST     | 01 F9.2 · 02 F9.2 (in scope, U17)                                                                                                                                                                                                                                                                    |
| ADMIN    | 01 F9.3 · 02 F9.3 · 03 F9.3 · 04 F9.3 · 05 F9.3                                                                                                                                                                                                                                                      |
| SPEC     | 01 F1.6 (+ F2.1, F2.3 Implementation) · 02 F3.7 (+ F3.9) · 03 F4.3 (+ F4.4) · 04 F4.6 (+ F4.8) · 05 F5.1 · 06 F7.2 · 07 F1.6 (+ F3.4) · 08 F9.3                                                                                                                                                      |
| PDOC     | 01 F2.4 · 02 F2.5 · 03 F2.7, F8.1 · 04 F3.6 · 05 F3.9 · 06 F4.5 · 07 F4.8 · 08 F5.2 · 09 F6.3 · 10 F7.3 · 11 F7.4 · 12 F9.1 · 13 F9.2 · 14 F9.3                                                                                                                                                      |
