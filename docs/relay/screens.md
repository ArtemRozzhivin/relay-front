# Relay dashboard — the screens

What to build, in what order, which routes feed each screen, and what the API can't provide yet.
It follows the owner's dashboard proposal, adjusted to the API as it is. The proposal's billing pages
(`/pricing`, `/settings/billing`) are left out: the API has no billing.

**Rule for every gap below:** don't invent an endpoint and don't fill a screen with made-up
numbers. Use the workaround given, or leave the feature out and list it under the page doc's
"Known limitations". If a gap blocks a screen, stop and tell the user: the API is theirs to change.

When you build a screen, write its page doc in [`docs/pages/`](../pages/README.md), and a spec in
[`docs/specs/`](../specs/README.md) for the flows marked **spec**.

---

## Build order

| #   | What                                                                                             | Why this order                                                      |
| --- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| 0   | **Task 0** — wire the template to Relay ([README](README.md#task-0--wire-the-template-to-relay)) | Every later call depends on the envelope, the base URL and the port |
| 1   | Sign in, register, sign out, the app shell (navigation, connection badge, user menu)             | Every other screen needs a session                                  |
| 2   | Jobs list and job details, with the socket                                                       | The core loop: a job changes, the screen follows                    |
| 3   | New import → pipeline page                                                                       | The demo's centrepiece                                              |
| 4   | Failed jobs: retry one, retry all                                                                | Recovering a failed batch is the second half of the demo            |
| 5   | Products                                                                                         | The pipeline's output                                               |
| 6   | API keys, account                                                                                | Self-contained                                                      |
| 7   | Overview                                                                                         | Composed from the pieces above                                      |
| 8   | Optional: playground, import history, admin keys                                                 | Nice to have                                                        |

---

## Sign in · `/login`, `/register` — buildable now

- Sign in through the app's own `/api/session/login` ([integration.md §1](integration.md#1-session));
  register straight against `POST /auth/register`, then sign in.
- Trim the email (the API lower-cases it); require 8+ character passwords in the form.
- After sign-in, go to the page the user was sent away from, or `/`.
- Limits to expect: 10 sign-in attempts a minute and 5 registrations an hour per address
  (`429 TOO_MANY_REQUESTS` with `Retry-After`): show the wait, and disable the button for it. The
  attempt over a limit blocks the route for a full window, so a 6th registration waits a whole
  hour ([api.md §1](api.md#rate-limits-and-429)).
- **spec:** `session.md` — sign-in, start-up refresh, refresh across tabs, sign-out of every device.

## Jobs · `/jobs` — buildable now

- `GET /jobs` with **one** status filter and **one** type filter, as URL state (`nuqs`), and
  "Load more" (`nextCursor`). No total: never write "showing 20 of N".
- Columns: type, status badge (with **Retrying** and **Stopping…** variants, [domain.md
  §2](domain.md#2-jobs)), progress, attempts, created (relative), pipeline link if `pipelineId`.
- Live: `job.updated` patches rows in place; a new job invalidates the list.
- Gap: no date filter, no "several statuses", no filter by pipeline.

## Job details · `/jobs/[id]` — buildable now

- `GET /jobs/:id`: status, progress, the result by type, the error with its meaning, payload,
  attempts as "n of m", timestamps, AI cost (`modelUsage`) when not zero, the `correlationId` as
  "Reference".
- Actions: **Cancel** (rules in [domain.md §2](domain.md#cancelling)), **Retry** and, for imports,
  **Start over** (dead letters only), **Download error report** (succeeded import with
  `invalid > 0`). Disable the button while its request runs; after it, use the job the answer
  returns.
- A link to its pipeline when `pipelineId` is set.
- Gap: no attempts timeline and no logs. Show the latest error and the latest start → finish only.
- **spec:** `job-actions.md` — cancel and retry: which state allows which, what each answer means.

## New import · `/imports/new` — buildable, with limits

1. Drop or pick a `.csv`. Check it in the browser ([integration.md §3](integration.md#3-uploading-a-csv)):
   size, required columns. Show a preview of the first 10 rows, read in the browser.
2. Choose **Import and enrich** (`POST /pipelines`: import, then AI and images) or **Import only**
   (`POST /jobs`, type `import.csv`).
3. Start: slip → S3 → submit, with a progress bar for the upload and one `Idempotency-Key` for the
   click. Then go to the pipeline (or the job).

- Offer a sample CSV to download, with the exact header `sku,name,price,currency,description,imageUrl`
  and public image links.
- Gap: the API takes no column mapping and no separate AI or images switch: only the two choices
  above. A mapping step can be built in the browser by rewriting the header (integration.md §3);
  it is optional.
- If a pipeline is already running (`TOO_MANY_RUNNING_PIPELINES`), say so before the upload when you
  know it, and link to it.
- **spec:** `csv-import.md` — checks, upload, slip expiry, submit, every failure on the way.

## Pipeline · `/pipelines/[id]` — buildable, the demo screen

- `GET /pipelines/:id` plus `GET /jobs/{importJobId}`. Four stages — Import → AI enrichment ∥
  Images → Summary — each with its status and progress, derived as in
  [domain.md §4](domain.md#4-pipelines).
- Import stage: rows read while running (no total), then imported / invalid, sample bad rows and the
  error report.
- Batch stages: "12 of 50 batches done, 1 failed". Progress is per batch.
- When final: the summary, and the status (**Completed**, **Completed with errors**, **Failed**).
  On **Failed**, offer "Start a new import" rather than retrying its import: a retried import
  saves the products but starts no batches.
- Live: while it is `RUNNING`, or its counts hold a `QUEUED` or `RUNNING` job (a batch retried after
  it finished), refetch the pipeline (batched) on any `job.updated` event — the event doesn't name
  its pipeline, and an account runs one at a time; refetch the import job on its own events.
- **Failed batches** (a workaround): `GET /jobs/dead-letters?type=ai.enrich` and
  `?type=image.process`, kept where `pipelineId` matches, with **Retry** on each. Fine for a
  handful; label it "Failed batches".
- **AI cost** (a workaround): once the pipeline is final, page through `GET /jobs?type=ai.enrich`
  (limit 100) until you pass the pipeline's `createdAt`, summing `modelUsage.estimatedCostUsd` where
  `pipelineId` matches. At most 301 batches: each image batch of 50 hands on up to 20 + 20 + 10
  AI batches, and the import cuts the rest into batches of 20 across the file, so 4 951 products
  with photos and 49 without make 99 × 3 + 1 + 3 (5 000 all with photos make 300).
- If the summary job failed: "The summary step failed — Retry" (the pipeline stays `RUNNING` and
  blocks new ones until then). Find that job in `GET /jobs/dead-letters?type=pipeline.finalize` by
  `pipelineId` ([domain.md §4](domain.md#4-pipelines)).
- Gap: no list of a pipeline's jobs, no product-level progress, no pipeline cancel, no pipeline
  event. The API could add a `pipelineId` filter on `/jobs`, which would replace both workarounds.
- **spec:** `pipeline.md` — stages, how each is derived, what live updates do.

## Failed jobs · `/failed` — buildable now

- `GET /jobs/dead-letters` with type, reason (`errorCode`) and date-range filters in the URL;
  oldest first; "Load more".
- Group by reason as three tabs or sections (**Can't be fixed by retrying**, **Gave up after
  retries**, **Workers lost it**, [domain.md §2](domain.md#why-it-failed-errorcode-on-a-dead_lettered-job)).
  Counts per tab: one `GET /jobs/dead-letters/counts` with the type and dates (never `errorCode`),
  on the 300-a-minute baseline, so they can follow the filters and live changes. Until 2026-12-22
  they were dry runs of `POST /jobs/retry`, which allows only 10 calls a minute: never count that
  way.
- **Retry** per row; **Retry all** with the current filters: count with
  `GET /jobs/dead-letters/counts` → confirm → loop while `remaining > 0` and the last call
  re-drove something, with `deadLetteredTo` fixed when Retry all is clicked, to a fresh counts
  read's `settledBefore` at the latest, and counted again up to that end for the confirm. A call
  that re-drives nothing means the caps are full: stop and say so.
- **spec:** `dead-letter-redrive.md` — single and bulk retry, the loop, the caps.

## Products · `/products` — buildable now

- `GET /products`, by sku, "Load more". Thumbnail, sku, name, price, category badge and tags, image
  and enrichment status with the failure reason ([domain.md §5](domain.md#5-products)).
- Search with `?q=` (sku or name, any case; api.md §11, 2026-12-15): debounce typing, send the same
  `q` with every cursor, and show `total` ("1,240 products", or "12 match"). Never page through all
  5 000 automatically.
- Filter by `priceMin`/`priceMax` (cents), `enrichment` and `category` (api.md §11, 2026-12-18),
  and-ed with `q`; several values repeat the parameter. A category implies READY, so don't offer a
  category beside PENDING or FAILED. Drop the cursor when a filter changes.
- A product's dialog: its facts and, for a READY enrichment, its attributes, then its search
  listing and the AI's description (where it has none) with Copy buttons; the list marks a product
  with an AI description ([enrichment.md](enrichment.md) E2–E4,
  [domain.md §5](domain.md#5-products)).
- Empty state: "No products yet — import your first CSV" → `/imports/new`; a search or filters with
  no match say so and offer to clear them.
- Live: refetch (batched) when an import, image or AI job succeeds, a standalone one
  (`pipelineId: null`) included.
- Select products (a box per row, one for every loaded row) and send them with `POST /jobs`:
  **Enrich with AI** (`ai.enrich`, 20 SKUs a job) and **Process images** (`image.process`, 50).
  Send batches one at a time, each with its own Idempotency-Key, and stop at the first refusal:
  at most 10 unfinished AI jobs and 50 image jobs (`TOO_MANY_UNFINISHED_JOBS`, never retried on a
  timer), 60 `POST /jobs` a minute. An AI batch past the month's allowance fails whole, every
  product in it "Couldn't enrich", so confirm against `GET /billing` and send only what fits. A
  standalone image job doesn't hand its products to enrichment as a pipeline's does, and a photo
  made after an enrichment makes the product read "Not enriched yet" again.
  **spec:** `product-actions.md`.
- **Export CSV** (api.md §11, 2026-12-21): `GET /products/export` with the list's search and
  filters, no `limit` or `cursor`, downloads every match as one file, the AI's work included
  ([integration.md §4](integration.md#the-products-export)). 10 a minute.
- Gap: no filter by tag, attribute or image status, and no sort choice. A price range compares
  amounts as stored, whatever the currency; `currency` narrows it to one. Don't filter the loaded
  rows instead: the search and filters cover the whole catalogue.

## API keys · `/settings/api-keys` — buildable now

- `GET /api-keys`: name, `prefix…`, scopes, created, last used, revoked, switched off (`disabledAt`: "Off on your plan — upgrade to use it").
- **New key** (name + scopes `read` / `write`): the secret in a dialog once, with Copy and "You won't
  see this key again." Disabled at the plan's limit of active keys.
- **Revoke** with confirmation.
- A short "Using your key" block: `Authorization: Bearer relay_…`, what `read` and `write` allow
  ([api.md §7](api.md#7-api-keys-for-the-sellers-own-scripts)), and a link to the API's `/docs`.
- `403 API_KEYS_DISABLED` on create: the operator turned keys off; say so and keep the list.
- **spec:** `api-keys.md` — the one-time secret, one key per account, revocation.

## Account · `/settings` — partly buildable

- Email and role, read from the session (there is no `/auth/me`; `createdAt` is only known right
  after a sign-in). **Sign out (all devices)**, with "Other devices are signed out within 15
  minutes.": logout revokes the refresh tokens, but an access token already issued lives until it
  expires ([integration.md §1](integration.md#1-session), step 5;
  `relay-api/src/auth/auth.service.ts:96-98`).
- Gap: no password change or reset, no email change, no account deletion. Leave them out.

## Overview · `/` — partly buildable

What the API can feed today:

- **The current pipeline**: the newest `import.csv` job with a `pipelineId`
  (`GET /jobs?type=import.csv&limit=5`), then that pipeline, drawn on the relay track while it
  runs or for 7 days after it finished.
- **Recent activity**: `GET /jobs?limit=20`, kept live by the socket.
- **Failed jobs**: `GET /jobs/dead-letters/counts` → `total`, exact, linking to `/failed` (until
  2026-12-22, a 100-row page of `GET /jobs/dead-letters`, "100+" past it).
- **Jobs running now**: `GET /jobs?status=RUNNING&limit=100`, counted the same way.
- **Products in the store, AI products this month**: `usage` against `limits` from `GET /billing`.
- **New import**: in the page header; each figure links to its page.

What it can't, and must not fake: jobs in the last 24 hours, success rate, average duration, AI
spend, throughput chart, queue depth. They need statistics routes the API doesn't have; leave them
out of the first version rather than drawing empty cards.

## Optional

- **Playground** · `/playground` — submit `MOCK` (duration, steps, failure rate) and `CHARGE`
  (amount, reference) jobs to show retries, cancel and exactly-once. Useful in a demo. **Local
  only:** the API takes `MOCK` and `CHARGE` only with `TEST_JOB_TYPES=true`, never on the live API,
  so the page and its nav link sit behind the dashboard's own `NEXT_PUBLIC_TEST_JOB_TYPES`, off in
  a production build, rather than finding out from a `400`.
- **Import history** · `/imports` — `GET /jobs?type=import.csv` gives the imports, and each with a
  `pipelineId` costs one `GET /pipelines/:id`: `GET /pipelines` pages by pipeline, not by import, so
  its pages don't line up with the imports'. Fine for one page of 20; note the cost.
- **All API keys** (under Admin) · `/admin/api-keys` — only for `user.role === 'ADMIN'`
  ([api.md §8](api.md#8-admin-role-admin-only--not-in-the-openapi-document)). The bulk revoke
  without an email revokes **every account's** keys: confirm it with a typed phrase.

---

## Missing from the API

For the user to decide on; the screens above work around each one.

| Missing                                                                        | Would give                                                                                                    |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `GET /pipelines` (a list) — **done 2026-12-15**                                | The Pipelines list below; Import history keeps one `GET /pipelines/:id` per import                            |
| `pipelineId` filter on `GET /jobs` and `/jobs/dead-letters`                    | A pipeline's failed batches and AI cost in one call                                                           |
| Statistics: jobs over time, success rate, durations, AI spend                  | The overview's KPI cards and charts                                                                           |
| Product search, total, filters — **done 2026-12-15, 2026-12-18**               | A usable catalog over 100 products                                                                            |
| Per-attempt history                                                            | An attempts timeline on job details                                                                           |
| Lower-cased emails — **done 2026-12-07**                                       | `Bob@x.com` and `bob@x.com` are one account; the client still lower-cases, harmlessly                         |
| `GET /auth/me`, and the user in the refresh answer                             | `createdAt` and a fresh role without decoding the token                                                       |
| Password change and reset, account deletion                                    | A complete account page                                                                                       |
| A pipeline cancel, and pipeline events on the socket                           | Stopping a whole run; a pipeline page that doesn't refetch on every job event                                 |
| Which AI model answered, or whether API keys are on                            | Honest labels ("demo model"), and a disabled "New key" before the click                                       |
| A per-address limit that sees the real client behind the Next server           | Sign-in and refresh not shared by every user once deployed ([integration.md §5](integration.md#5-deployment)) |
| Enrich an enriched product again; images then enrichment in one standalone job | Re-asking the AI from Products; one press for a product's photo and the enrichment that uses it               |
| How many jobs of a type are unfinished                                         | Planning a bulk send around the cap instead of learning it from a refusal                                     |
| Dead-letter counts by reason — **done 2026-12-22**                             | Failed jobs tabs that follow the filters, without spending the re-drive's 10 a minute                         |

## Billing · `/settings/billing` — buildable now

Added at the end, so the line numbers cited elsewhere stay put. The contract is in
[api.md §10](api.md#10-billing-plans-free-and-pro).

- `GET /billing`: the plan's name and, for Pro, "Renews on …" or "Pro until …" (`cancelAtPeriodEnd`).
- Three meters from `usage` against `limits`: AI products this month ("resets on 1 January"),
  products in the store, active API keys. At 80 % and over, a hint to upgrade.
- **Upgrade to Pro — $19/month** on Free; **Manage billing** once `subscription` is not null. Both
  hidden, with "Billing is off on this server", when `billingEnabled` is false.
- After the redirect back (`?checkout=success`): poll as api.md §10 says, then a success toast; on
  `?checkout=cancelled`: "No charge was made." Remove the query from the URL afterwards.
- A "Test mode" badge with the 4242 card next to the Upgrade button: nobody pays real money.

## Pipelines · `/pipelines` — buildable now

Added at the end, so the line numbers cited elsewhere stay put. The contract is in
[api.md §11](api.md#11-changed-since-this-guide-was-written).

- `GET /pipelines?status=&cursor=`: the account's pipelines, newest first, 20 a page, with
  **Load more** and a status filter (Running, Completed, Completed with errors, Failed) kept in the
  URL. Each item is a whole pipeline, as `GET /pipelines/:id` answers it.
- A row: created, status ("Summary step failed" under Running when the `pipeline.finalize` job is
  dead-lettered), the four stages on a mini relay track (`RelayTrack size="mini"`, derived as on
  the pipeline page), imported and invalid rows from `summary.import` once final, and a link to
  `/pipelines/[id]`.
- Live: a `job.updated` with a `pipelineId` refetches the loaded pages, batched like the jobs list
  (once every n seconds with n pages loaded). No per-row `GET /pipelines/:id`.
- No total, no date or text filter, newest first only.
