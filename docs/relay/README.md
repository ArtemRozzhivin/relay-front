# Relay — start here

This repository is the **dashboard for Relay**, a background-job API. The API is a separate
repository: [`relay-api`](https://github.com/ArtemRozzhivin/relay-api), checked out next to this
one at `../relay-api`. You build the dashboard; the API is the user's, and you don't change it.

Read this page before your first task. Open the others when a task touches them:

| When you're…                                                                | Read                                             |
| --------------------------------------------------------------------------- | ------------------------------------------------ |
| learning what Relay is, its words, statuses and limits, or writing UI copy  | [domain.md](domain.md)                           |
| calling a route: envelope, errors, auth header, pagination, every endpoint  | [api.md](api.md)                                 |
| building sign-in, live updates, the CSV upload, downloads or product images | [integration.md](integration.md)                 |
| deploying the dashboard, or pointing it at the deployed API                 | [integration.md §5](integration.md#5-deployment) |
| choosing what to build next, or building a screen                           | [screens.md](screens.md)                         |

---

## What Relay is

Relay accepts slow or important work over HTTP, runs it in separate worker processes, and
guarantees each piece runs **exactly once**: retried when something temporary fails, parked as a
**failed job** (a "dead letter") when it can't finish, and reported live over a socket. The demo
on top of it is a store catalog: a seller uploads a product CSV, Relay imports it, an AI model
categorises and tags the products, a worker makes thumbnails, and a summary closes the run.

The dashboard is where a seller does all of that: upload a catalog, watch it run live, see the
products it produced, retry what failed, and make an API key for their own scripts. It is also the
project's portfolio showcase, so the pipeline page, the live updates and the failure recovery are
what matters most.

---

## Run both locally

| Process            | Where          | Command                                                             |
| ------------------ | -------------- | ------------------------------------------------------------------- |
| Postgres and Redis | `../relay-api` | `docker compose up -d`                                              |
| The API            | `../relay-api` | `npm run start:dev` → `http://localhost:3000`, reference at `/docs` |
| The worker         | `../relay-api` | `npm run start:worker:dev` — without it, jobs stay **Waiting**      |
| The dashboard      | here           | `npm run dev` → **`http://localhost:3001`**                         |

First-time setup of the API (database, `.env`, S3) is in `../relay-api/README.md`. Three settings
tie the two together:

1. **The dashboard runs on port 3001**, because the API holds 3000.
2. **The API allows that origin:** set `CORS_ORIGINS=http://localhost:3001` in `../relay-api/.env`
   and restart the API. A `.env` copied from the API's `.env.example` holds
   `CORS_ORIGINS=http://localhost:3000`, the API's own port (`relay-api/.env.example:36`): change
   it. Otherwise the API answers without an `Access-Control-Allow-Origin` for 3001 (it allows only
   the listed origins, `relay-api/src/configure-app.ts:33, 47-50`), and the browser turns every
   request into a network error. To check, this must print `http://localhost:3001`:
   `curl -si -X OPTIONS http://localhost:3000/jobs -H 'Origin: http://localhost:3001' -H 'Access-Control-Request-Method: GET' | grep -i '^access-control-allow-origin'`.
3. **The S3 bucket allows that origin too**, or CSV uploads from the browser fail. The operator sets
   it once, in the AWS console (bucket → Permissions → CORS):
   `[{ "AllowedOrigins": ["http://localhost:3001"], "AllowedMethods": ["POST"], "AllowedHeaders": ["*"], "MaxAgeSeconds": 3000 }]`.
   If the bucket isn't set yet, build the upload anyway and tell the user.

And in this repo's `.env.local`: `NEXT_PUBLIC_API_URL=http://localhost:3000`.

- The Playground and the `MOCK` and `CHARGE` filters need two switches, both off by default:
  `TEST_JOB_TYPES=true` in `../relay-api/.env` (restart the API), and
  `NEXT_PUBLIC_TEST_JOB_TYPES=true` in `.env.local` (restart `npm run dev`). With the API's off, it
  refuses those types as unknown ([api.md §3](api.md#post-jobs--start-one-job)). Both stay off in
  production. The API's switch is on the `relay-api` branch `feature/hide-test-job-types`, not
  merged yet.

- The AI step runs Claude on the deployed server: the categories and tags are real, and every batch
  is billed (about 1.3 cents per batch of 20 with Sonnet), which is why each plan caps its AI
  products a month. The API's own default is a free, built-in fake (`LLM_PROVIDER=fake`), which CI
  and the e2e stack keep: its categories and tags are made up, and a job's
  `modelUsage.estimatedCostUsd` is a nominal figure. A local API runs Claude when its `.env` says
  `LLM_PROVIDER=claude` and gives the worker an `ANTHROPIC_API_KEY`. The API doesn't say which
  model answered, so don't label it in the UI.
- Image links in a demo CSV must be **public internet** addresses: the worker refuses `localhost`
  and private networks on purpose.
- An admin account is made by hand: register it, then run the SQL in `../relay-api/README.md`.
- The API's own reference: `http://localhost:3000/docs`, and the OpenAPI document at
  `/docs/openapi.json`. Its route schemas are built from the routes themselves
  (`relay-api/src/docs/api-docs.ts:54-58, 85-87`); its introduction does not quite follow them: it
  says refresh needs the `Authorization: Bearer` header (it doesn't), implies a `GET` on uploads,
  omits `error.details`, and calls every list newest first
  (`relay-api/src/docs/api-docs.ts:21, 27, 40, 50`). Where they differ,
  [api.md](api.md) and the API's answers win.

**Deployed**, the API answers at **`https://relay-jobs.duckdns.org`**, with its reference at
`/docs` (`relay-api/README.md:183-184`). The dashboard is live at
**`https://relay-front.vercel.app`**, on Vercel; that origin is in the API's `CORS_ORIGINS` and must
be in the prod bucket's CORS rule:
[integration.md §5](integration.md#5-deployment).

---

## Rules that hold everywhere

1. **The API's answers are the truth.** When this guide, the OpenAPI document and the API disagree,
   the API wins: tell the user and correct this guide in the same change.
2. **Never invent an endpoint or a number.** If a screen needs something the API lacks, use the
   workaround in [screens.md](screens.md) or leave it out and say so in the page doc's "Known
   limitations". Don't mock data in shipped screens.
3. **The envelope is `{ success, data, requestId }`** or `{ success: false, error: { code, message, details? }, requestId }`. No `message`, `meta` or `category` ([api.md §1](api.md#the-envelope)).
4. **Branch on `error.code`**, never on the message or only the status. Show `error.message` only
   for the API's own domain codes (framework codes carry raw text: [api.md §1](api.md#the-envelope)),
   and the `requestId` for anything unexpected.
5. **Ids are UUID strings.** Paths have **no `/api` prefix**.
6. **Every request that starts work carries one `Idempotency-Key` per click**, reused if that
   request is retried ([api.md §1](api.md#idempotency-key)). A click that sends several jobs (Products'
   bulk actions) makes one key per job ([PATTERNS.md → Forms](../PATTERNS.md#forms), "One press, many
   jobs").
7. **The access token lives in memory; the refresh token in an httpOnly cookie** that only this
   app's session route handlers touch. Refresh one at a time across tabs. No cookies to the API
   ([integration.md §1](integration.md#1-session)).
8. **The socket is a hint and `GET` is the truth.** Merge `job.updated` into the cache, and refetch
   what is on screen after every (re)connect ([integration.md §2](integration.md#2-realtime)).
9. **A `429` without `Retry-After` is a cap, not a rate limit**: show the message, never retry on a
   timer.
10. **Lists have cursors, not pages**: "Load more", no totals, and only defined query parameters.
11. **Uploads go to S3 directly**, never through the API client ([integration.md §3](integration.md#3-uploading-a-csv)).
12. **Data is fetched on the client.** Server Components and the request interceptor never call the
    API with the user's token.

---

## Task 0 — wire the template to Relay

**Done** (#7 and #9, merged 2026-12-06; F0 in `docs/IMPLEMENTATION_PLAN.md`). This repository
started as a generic Next.js + FSD template whose parts assumed a different backend. Task 0 rewired
them: the code, the fsd skill (`.claude/skills/fsd/SKILL.md`) and the plop templates now follow
Relay's contract, as `docs/PATTERNS.md`, `STRUCTURE.md` and `SCRIPTS.md` describe it. The list
stays as the record of what changed. If any of them disagrees with this guide about the API, the
guide is right and the other is a bug.

Blocking — nothing works without them:

- [x] **Port 3001:** `"dev": "next dev -p 3001"`, `dev:https` and `start` likewise;
      the e2e base URL (`playwright.config.ts`); `docker-compose.yml` ports; the README.
- [x] **`.env.example`:** `NEXT_PUBLIC_API_URL=http://localhost:3000`, with a comment naming the
      Relay API.
- [x] **The envelope types** in `src/shared/types/api-response.ts`: success
      `{ success: true; data: T; requestId: string }`, error
      `{ success: false; error: { code: string; message: string; details?: string[] }; requestId: string }`,
      and `Page<T> = { items: T[]; nextCursor: string | null }`.
- [x] **`src/shared/api/api-error.ts`:** read `requestId` from the top level (or the `X-Request-Id`
      header), drop `category`, type `details` as `string[]`, and add a helper that maps
      `VALIDATION_FAILED` details onto form fields.
- [x] **The same corrections where the template teaches them:** `.claude/skills/fsd/SKILL.md`,
      `plop/templates/entity/model/entity.ts.hbs` (`id: string`), and the example in the comment of
      `src/shared/config/api-routes.ts` (no `/api/` prefix, `id: string`). `docs/PATTERNS.md`
      already shows the right shapes: match them.

Before the first feature:

- [x] **`HTTP_STATUS_CODES`** (`src/shared/config/http.ts`): add `202` (every start, cancel and
      retry answers it), `413`, `422` and `503` (the session handler's "try again later").
- [x] **Query failures** are silent today (the network-error toast covers mutations only): decide
      how a failed query shows (an error state in the page, or a toast) and make it consistent.
- [x] **Shared UI:** `Input` is referenced by the form templates but missing; the Relay screens also
      need Label, Textarea, Select, Checkbox, Table, Badge, Card, Tabs, Tooltip, DropdownMenu and
      Progress. Add them with `npx shadcn add …` and move each into the template's
      `src/shared/ui/<name>/` folder shape. Reuse the existing `Modal` for dialogs rather than adding
      a second one.
- [x] **`socket.io-client@4.8.x`** as a dependency.
- [x] **Status colours** as tokens in `src/app/styles/globals.css`: waiting, running, retrying,
      done, failed, cancelled, completed-with-errors. The brand colours there are another product's:
      ask the user before replacing them.

Cleanup — any time, in their own commit:

- [x] `package.json` name (`relay-front`), the README (what this is, how to run it beside the API),
      the page title in `app/layout.tsx`.
- [x] Template leftovers: `cypress/e2e/home.cy.ts` (fails today), Cypress's `projectId` and example
      fixture, `src/shared/lib/validation/phone.ts` and its exports, unused packages (`cmdk`,
      `embla-carousel-react`, `input-otp`, `@types/qs`) unless a shadcn component needs them.
- [x] `src/app/store/root-reducer.ts` lacks the `// plop:reducer` marker the `redux-slice`
      generator writes at. _Since removed, with the generator: Redux slices are written by hand._
- [x] MSW handlers in tests must use the same base URL as the app (`${apiUrl}/jobs`), and return
      Relay's envelope.
- [x] `.github/workflows/ci.yml` is commented out, on Node 20; the API uses Node 24.
- [x] The `Dockerfile` copies `.env` into the image. Leave Docker alone until the dashboard's
      hosting is decided ([integration.md §5](integration.md#5-deployment)), but don't rely on it.
      _Since fixed: it builds in stages with `npm ci`, runs as `node`, takes `NEXT_PUBLIC_*` as
      build args and keeps `.env*` out. The dashboard is hosted on Vercel, which doesn't use it
      ([ADR 0008](../adr/0008-host-on-vercel.md))._

---

## Notes on the stack

- **RTK Query, not TanStack Query.** The owner's original proposal mentions TanStack Query; this
  repository is built on RTK Query, so use it, and its cache utilities for socket updates.
- **No charts yet.** The API has no statistics routes, so the overview has nothing to chart. Don't
  add a chart library until it does.
- **One `Idempotency-Key` per intent** is easiest held in the form hook: make it when the user
  submits, keep it while that submit is retried, drop it on success.
- Tag types to declare in `@/shared/api`: `Job`, `Pipeline`, `Product`, `ApiKey`, with
  `{ type, id }` tags for single items and a `'LIST'` id for lists.

---

## Plans and billing (added 2026-12-15)

The API now has two plans, Free and Pro, paid through Stripe in test mode. Building the billing page
or anything that depends on the plan's limits? Read [billing.md](billing.md): what the API offers,
how to run it locally, the tasks in order (B1–B6) and how to check them. Add a `Billing` tag type
to `@/shared/api` beside the four above.

---

## Richer AI enrichment (added 2026-12-17)

An enriched product now has attributes, a search-result title and description, and a description
the model wrote when the product has none; the model also sees the product's photo, and a pipeline
makes photos before it enriches. Building the product details, the products list or the pipeline
screen? Read [enrichment.md](enrichment.md): what changed, how to run it locally, the tasks in
order (E1–E6) and how to check them. It also points to five API changes from 2026-12-15 that this
guide had missed ([api.md §11](api.md#11-changed-since-this-guide-was-written)).
