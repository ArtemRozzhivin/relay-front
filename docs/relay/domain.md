# Relay — what the data means

The words, states and rules behind every screen: what a status means to the person looking at it,
what they may do in it, and what to tell them when something is refused. The exact fields and
routes are in [api.md](api.md).

---

## 1. The product in one page

Relay runs slow or important work **in the background** and promises that each piece of work
happens **exactly once**, even when a worker crashes or the browser sends the same request twice.
The API accepts work at once (`202 Accepted`), separate worker processes do it, failures are
retried with growing pauses, work that truly can't finish is parked as a **dead letter** for a
person to look at and retry, and the browser sees every change live.

The demo built on it is a **store catalog pipeline**. A store owner:

1. **Picks a product CSV.** The browser asks Relay for an upload slip and sends the file straight
   to S3: Relay never carries the file itself.
2. **Starts a pipeline.** Relay imports the file: it reads it row by row, checks each row, and
   saves the good ones as products, 500 at a time. Bad rows don't stop the import: they are
   counted and listed in a downloadable error report. (Only a file that is mostly wrong — more
   than half of its first 100 rows bad — is refused as "not a product file".)
3. **Waits while it fans out.** Once imported, the products are split into **batches**:
   - **AI enrichment** — batches of up to 20 products. A language model reads each product's text
     and photo and gives a category from a fixed list of 12, up to 5 tags, the attributes the text
     or photo shows (brand, color, material, size, gender, age group), a title and description for
     search results, and a description when the product has none. The model is Claude, as on the
     deployed server (`LLM_PROVIDER=claude` and a key in the worker), and each batch costs real
     money; without that setting, as in CI and the e2e stack, a built-in fake answers the same
     shape from the sku and the name's words, and costs nothing. The dashboard can't tell which one
     answered.
   - **Images** — batches of up to 50. The worker downloads each product's picture from the
     seller's link and stores three sizes.

   Photos come first: a product whose image is still to be made goes to an image batch, and to an
   AI batch once that batch has tried its image, made or failed, so the model sees the photo when
   there is one. AI batches keep appearing while image batches run. A product without an image
   link, or whose image is already made, goes straight to an AI batch.

   Only products that need it get a batch: one already enriched for its current name and
   description, or already imaged from its current link, is skipped. So importing the same catalog
   again costs nothing for those, but products whose enrichment or image is `FAILED` are batched
   again, and with Claude turned on their enrichment is billed again
   (`relay-api/src/jobs/handlers/import-csv/import-csv.fan-out.ts:29-37`,
   `src/products/product-state.ts:45-61`, `src/jobs/handlers/ai-enrich/ai-enrich.handler.ts:47-52`).

4. **Reads the summary.** When the last batch ends, a final step adds everything up and marks the
   pipeline finished, with or without errors.
5. **Browses the result.** The products list shows each product with its thumbnail, category and
   tags, or why they failed. Failed batches can be retried from the failed-jobs view.

Two more job types, `MOCK` and `CHARGE`, exist to show the engine itself: a job that sleeps and can
fail on purpose (retries, progress, cancel), and a fake payment that is written exactly once even if
the worker dies mid-way. They are test types: the API takes them only with `TEST_JOB_TYPES=true`
(local runs, CI, demos), and the dashboard offers its "Playground" screen only when built with
`NEXT_PUBLIC_TEST_JOB_TYPES=true`. Production leaves both off; they aren't part of the store story.

### Glossary

| Word            | Means                                                                                         |
| --------------- | --------------------------------------------------------------------------------------------- |
| Job             | One piece of background work, with a type, a status and a history of attempts                 |
| Attempt         | One try at running a job. A failed attempt is retried, up to `maxAttempts`                    |
| Dead letter     | A job Relay gave up on (`DEAD_LETTERED`). Call it **Failed** in the UI. A person can retry it |
| Re-drive        | Retrying a dead letter: it goes back to the queue with a fresh set of attempts                |
| Pipeline        | One catalog run: an import, then enrichment and image batches, then a summary                 |
| Batch           | One enrichment or image job inside a pipeline, covering up to 20 or 50 products               |
| Upload slip     | A one-minute permission to put one file into S3                                               |
| Idempotency key | The id the browser gives a request that starts work, so sending it twice starts it once       |

---

## 2. Jobs

### Statuses

| Status          | Final? | Show it as                                                                                               | Cancel? | Retry?  |
| --------------- | ------ | -------------------------------------------------------------------------------------------------------- | ------- | ------- |
| `QUEUED`        | no     | **Waiting**. If `error?.code === 'ATTEMPT_FAILED'`: **Retrying** — "Attempt {n} failed: {error.message}" | yes     | no      |
| `RUNNING`       | no     | **Running**, with progress                                                                               | yes     | no      |
| `SUCCEEDED`     | yes    | **Done**. Per-item problems (bad rows, broken images) are numbers in `result`, not a failure             | no      | no      |
| `DEAD_LETTERED` | yes    | **Failed**, with why (below)                                                                             | no      | **yes** |
| `CANCELLED`     | yes    | **Cancelled**, keeping its last progress ("stopped at 3 200 rows")                                       | no      | no      |

- There is **no "retrying" status**: it is `QUEUED` with an `ATTEMPT_FAILED` error. The error stays
  while the next attempt is `RUNNING` too, so show "Attempt {attempts} of {maxAttempts}" there.
- `attempts` can be **higher than `maxAttempts`**: every start counts, but a start cut short by a
  crashed worker isn't held against the job's budget, so the queue may start it again. Show
  `min(attempts, maxAttempts)`.
- A `CANCELLED` job may still carry an old `ATTEMPT_FAILED` error. Decide by `status`, never by
  whether `error` is set.
- `startedAt` is the **latest** start, not the first; `finishedAt` is set exactly when the status
  is final. "Took" = `finishedAt − startedAt` of the last attempt only.
- There is **no per-attempt history and no log** of a job: only the count, the latest error and
  the latest start and finish. Don't design an attempts timeline.

How a job moves (everything not listed is impossible):

| From                  | To              | When                                                                                                                                                                                                   |
| --------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| —                     | `QUEUED`        | Submitted, or made by a pipeline                                                                                                                                                                       |
| `QUEUED`              | `RUNNING`       | A worker picked it up (`attempts` + 1)                                                                                                                                                                 |
| `RUNNING`             | `RUNNING`       | Its worker died; another picked it up again (`attempts` + 1). The status doesn't change, so only `attempts` and `startedAt` say so                                                                     |
| `RUNNING`             | `SUCCEEDED`     | It finished                                                                                                                                                                                            |
| `RUNNING`             | `QUEUED`        | An attempt failed; it is retried after a random pause of up to 1 s, 2 s, 4 s, 8 s… Or a worker shut down, or the AI provider was busy: those hand it back without using up an attempt (`attempts` − 1) |
| `RUNNING`             | `DEAD_LETTERED` | An error retrying can't fix, or the last attempt failed                                                                                                                                                |
| `QUEUED` or `RUNNING` | `DEAD_LETTERED` | The queue gave up delivering it (workers kept dying)                                                                                                                                                   |
| `QUEUED` or `RUNNING` | `CANCELLED`     | Cancelled before it started, or stopped at a safe point after a cancel request                                                                                                                         |
| `DEAD_LETTERED`       | `QUEUED`        | A person retried it                                                                                                                                                                                    |

`SUCCEEDED` and `CANCELLED` are for good; only `DEAD_LETTERED` can come back.

### Why it failed: `error.code` on a `DEAD_LETTERED` job

| `error.code`         | Plain meaning                                                                                                                                                                                   | Retry helps?                      |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `TERMINAL_FAILURE`   | Retrying can't fix it: a wrong or missing file, a file that isn't CSV, a missing column, a file that is mostly bad rows (`error.reason === 'IMPORT_MOSTLY_INVALID'`)                            | Usually not — fix the input first |
| `ATTEMPTS_EXHAUSTED` | Every attempt failed on something temporary (the AI provider down, storage or database errors). Images that keep timing out don't do this: they end as failed products in a batch that succeeds | Yes, later                        |
| `DELIVERY_ABANDONED` | The workers kept dying while holding it, so the queue stopped trying. Part of the work may be done                                                                                              | Yes                               |

`error.message` is written for the owner and safe to show as it is, on a retrying job as on a
failed one. Some you will meet:

| Message (start)                                                                    | Means                                                                           |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `The file has no sku, price column — the header must name …`                       | A required column is missing (`TERMINAL_FAILURE`)                               |
| `The file is not valid CSV near line 12: …`                                        | Unparseable, or a row over 64 KB or 1 000 fields (`TERMINAL_FAILURE`)           |
| `57 of the first 100 rows are invalid (line 3: price: …); …`                       | `reason: 'IMPORT_MOSTLY_INVALID'`: probably the wrong file (`TERMINAL_FAILURE`) |
| `The uploaded file no longer exists`                                               | The bucket removed it after 7 days: upload it again (`TERMINAL_FAILURE`)        |
| `The file was replaced after this import began; retry with ?from=start …`          | **Start over** fixes this one (`TERMINAL_FAILURE`)                              |
| `3 of 50 images could not be downloaded this time (Timed out)`                     | An image batch will try those again (`ATTEMPT_FAILED`)                          |
| `A service the job calls is busy; retry after 60000 ms`                            | The AI provider kept answering "busy" (`ATTEMPTS_EXHAUSTED`)                    |
| `The AI model is unavailable: …`, `The AI model gave no reply within … ms`         | The AI provider couldn't answer (`ATTEMPTS_EXHAUSTED`). Show it as it is        |
| `Internal error; the worker's log has it under correlationId {id}`                 | Anything else: a database or storage error. Show it with the id                 |
| `job stalled more than allowable limit`, `The queue no longer delivers this job …` | `DELIVERY_ABANDONED`                                                            |

### Cancelling

`POST /jobs/:id/cancel` asks; the job decides when. Show **Cancel** when
`status ∈ {QUEUED, RUNNING}`, `!cancelRequested`, `!effectCommitted` and
`type !== 'pipeline.finalize'`. While `cancelRequested` is true and the job isn't final, show
**Stopping…** instead.

A running job stops only at a **safe point**: between import batches of 500 rows, between images,
between `MOCK` steps. A running `ai.enrich`, a `CHARGE` and a one-step `MOCK` have none: a cancel
stops them only while they're still `QUEUED`, and once running they finish (show **Stopping…**,
then **Done**). A `CHARGE` whose payment already happened (`effectCommitted`) can't be cancelled:
the API takes the request, but only the job's own handler may finish it, and it ends `SUCCEEDED`
(`relay-api/src/jobs/engine/job-transition.service.ts:332-346, 356-366`). Hence no Cancel for it.
There is **no cancel for a whole pipeline**.

### Retrying a failed job

- **Retry** (`POST /jobs/:id/retry`) resumes where the job stopped: an import continues from its
  last saved batch. **Start over** (`?from=start`) throws that away. Offer Start over only for
  `import.csv`, as a secondary action.
- A retried job gets fresh attempts, loses its old error, result, progress and any cancel request
  (`cancelRequested` goes back to `false`), and keeps its AI cost (`modelUsage` never resets); a
  bulk retry resets each job the same way
  (`relay-api/src/jobs/engine/job-transition.service.ts:31-51`). A retried image or AI batch skips
  the products an earlier attempt already finished, and still counts them in its result.
- Retrying a pipeline's batch after the pipeline finished does the work (products update) but
  doesn't change the pipeline's status or summary.
- **Retry all** on the failed view is `POST /jobs/retry` with the current filters (type, dates),
  **always including the tab's reason (`errorCode`)**. The API refuses a call with no filter at
  all, `dryRun` included (`400`, `"At least one filter is required"`,
  `relay-api/src/jobs/jobs.schema.ts:201-211`), and the reason is the one filter every tab (or section) has. Count
  first with `GET /jobs/dead-letters/counts` (the same filters less the reason; a dry run would
  spend one of the re-drive's 10 a minute), show "Retry 42 failed jobs?", then run it, repeating
  while `remaining > 0` and the last call re-drove something. The count and every call carry that
  same filter; only `deadLetteredTo` is replaced, when Retry all is clicked, by the earlier of the
  filter's own end and the `settledBefore` of a fresh counts read (a dead letter can take a few
  seconds to show up; Relay names the instant by which all have), so the dialog counts what the
  loop retries. `redriven: 0` with `remaining > 0`
  means the account's caps are full: stop, and say "{remaining} more can be retried once running
  jobs finish".

### Progress

`progress` is `{ processed, total?, message? }`, or `null` before the first report.

- With `total`: a bar of `processed / total`.
- **Without `total` (`import.csv`):** a file is read as a stream, so its length is unknown. Show
  an indeterminate bar and "{processed} rows read". It counts bad rows too and moves once per
  saved batch (every 500 good rows), not row by row; a resumed import starts at its last batch.
- `image.process` reports after each product, `MOCK` after each step, both with `total`.
- Progress **never goes backwards** within a run, survives a retry of an attempt, and is wiped by a
  re-drive. Live updates come at most twice a second per job.
- `ai.enrich` reports nothing until the model answers, then jumps: expect `null`, then a big step.

---

## 3. Job types

| `type`              | Who starts it                                                                 | What to show                                                                                                                                                                                                        |
| ------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `import.csv`        | The user, alone (`POST /jobs`, no enrichment or images after) — or a pipeline | Rows read; then imported / invalid, up to 10 sample bad rows (`line`, `reason`), "Download error report" if `invalid > 0`                                                                                           |
| `ai.enrich`         | A pipeline (or the user, with up to 20 skus)                                  | Requested / enriched / failed / superseded / already done; skus not found; the AI cost `modelUsage.estimatedCostUsd` and tokens (an estimate at list price; with the fake model it is a nominal figure nobody pays) |
| `image.process`     | A pipeline (or the user, with up to 50 skus)                                  | Requested / processed / failed / superseded / already done / without image; skus not found                                                                                                                          |
| `pipeline.finalize` | Only the pipeline itself, at the end                                          | Nothing of its own: it writes the pipeline's summary                                                                                                                                                                |
| `MOCK`              | The user (playground)                                                         | Steps as progress; `sleptMs`                                                                                                                                                                                        |
| `CHARGE`            | The user (playground)                                                         | `charged`, `reference`; `deduplicated: true` means a crashed worker's retry found the payment already made — the exactly-once proof                                                                                 |

`ai.enrich` runs on a queue of its own; every other type, `MOCK` and `CHARGE` included, waits in
the same queue as imports, image batches and pipeline summaries
(`relay-api/src/jobs/delivery/job-queue.ts`).

Each type's `result` holds exactly the fields in [api.md §3](api.md#3-jobs); show them all for
`ai.enrich` and `image.process` (`pipeline.finalize`'s result is the pipeline's summary, shown on
the pipeline page)
(`relay-api/src/jobs/handlers/ai-enrich/ai-enrich.handler.ts:120-133`,
`src/jobs/handlers/image-process/image-process.handler.ts:165-182`). **Superseded** counts products
whose name or description (AI) or image link (images) an import changed while the batch worked on
them: the newer input wins, and it is the next run's to do
(`src/jobs/handlers/ai-enrich/ai-enrich.handler.ts:64-65`,
`src/jobs/handlers/image-process/image-process.handler.ts:170-172`).

### The CSV the import reads

- A header row is required. Columns are matched by name, ignoring case: **`sku`, `name`, `price`,
  `currency`** (required) and `description`, `imageUrl` (optional). Other columns are ignored.
  There is **no column mapping** on the API side.
- Comma-separated, UTF-8 (a byte-order mark is fine), quotes as usual for CSV; cells are trimmed
  and blank lines skipped. A row missing a required cell is a bad row, not a bad file; cells past
  the header's last column are ignored.
- `price` like `19.99` (up to 7 digits before the point, 2 after; no thousands separators, no
  decimal comma); `currency` three letters, any case (`eur` → `EUR`); `imageUrl` an
  `http`/`https` link of up to 2 000 characters; `sku` up to 100 characters, `name` 500,
  `description` 5 000. An empty `description` or `imageUrl` cell means none.
- Up to 50 MB. A product with an existing `sku` is updated, not duplicated; a sku twice in one
  file keeps its last row. A re-import **never deletes** products missing from the file.
- A row over 64 KB, or with more than 1 000 cells, fails the whole file as "not valid CSV".
- So does a misplaced quote: the parser (csv-parse, without `relax_quotes`) lets a `"` only open
  a cell, after any spaces, and close it, followed by nothing but spaces before the comma or the
  line's end. `12" Pizza pan` and `"12" Pizza pan` both fail the file; `"12"" Pizza pan"` is the
  way to write it (`src/jobs/handlers/import-csv/import-csv.parse.ts`).
- Image links must point at the **public internet**, on port 80 or 443, without a user name or
  password in them: the worker refuses private and local addresses, so `localhost` images fail
  on purpose. It accepts JPEG, PNG, WebP, GIF and AVIF up to 10 MB, downloaded within 15
  seconds; not SVG, and not images over 40 megapixels.
- In `invalidSamples`, `line` counts the header as line 1, so it matches a spreadsheet's row
  numbers.

A "Download a sample CSV" link on the import screen saves a lot of failed first tries.

---

## 4. Pipelines

| Status                  | Final? | Means                                                                                                                                                                                                       |
| ----------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RUNNING`               | no     | Importing, or batches still going, or the summary being written. One per account at a time                                                                                                                  |
| `COMPLETED`             | yes    | Everything succeeded the first time                                                                                                                                                                         |
| `COMPLETED_WITH_ERRORS` | yes    | The import fanned out, but some batch (or the import) failed or was cancelled. Stays so even after those are retried                                                                                        |
| `FAILED`                | yes    | The import failed or was cancelled before it handed out its batches, so nothing was enriched or imaged. Retrying the import afterwards imports the rows but starts no batches: start a new pipeline instead |

A product that failed **inside** a successful batch (one broken image) is not a pipeline error:
it is a number in the summary and a `FAILED` status on that product.

### Its stages, as the dashboard shows them

```
Import ──► AI enrichment ──┐
        └► Images ─────────┴──► Summary
```

- **Import:** read `GET /jobs/{importJobId}` — its status, `progress.processed` (rows read) and,
  when done, `result` and the error report.
- **AI enrichment / Images:** from `pipeline.jobs['ai.enrich']` / `['image.process']`, counts by
  status. Total batches = the sum; done = `SUCCEEDED + DEAD_LETTERED + CANCELLED`; failed =
  `DEAD_LETTERED + CANCELLED`; running = `RUNNING`. Progress is **per batch**, not per product.
  The keys appear when the import hands out its batches, which happens while the import is still
  `RUNNING`, all in one write. So once any batch key is present, or the import has succeeded, an
  absent key means that stage had nothing to do ("No products needed images") — unless the
  pipeline is `FAILED`: an import retried after its pipeline failed imports the rows but hands out
  no batches (`relay-api/src/jobs/engine/job-transition.service.ts` `fanOut`), so its keys stay
  absent and the stages never ran.
- **Photos first (since 2026-12-17):** that one write holds every image batch, but not every AI
  batch. A product whose image is still to be made goes to an image batch only, and that batch,
  once it has tried every image (made or failed), hands it on to an AI batch just before it reads
  `SUCCEEDED`, so the model sees the photo when there is one. So `ai.enrich` can be absent at
  first and keeps growing while any `image.process` batch is `QUEUED` or `RUNNING`: show AI
  enrichment as waiting, then as a running count with no total, until none is. A dead-lettered or
  cancelled image batch, or a retry of one, hands nothing on: its products aren't enriched by this
  pipeline. Once the pipeline is final, or `pipeline.finalize` shows in its counts, no batch can
  hand on any more, so an image batch still going is such a retry.
- **Summary:** `pipeline.summary`, once the status is final.
- If the summary job itself dead-letters (`pipeline.jobs['pipeline.finalize']?.DEAD_LETTERED`), the
  pipeline stays `RUNNING` and blocks new ones until it is retried. Show "The summary step failed —
  Retry"; the job to retry is the one in `GET /jobs/dead-letters?type=pipeline.finalize` whose
  `pipelineId` matches.

---

## 5. Products

- **Price:** `priceCents / 100`, formatted with `Intl.NumberFormat(locale, { style: 'currency', currency })`.
- **Image:** `null` (only without an image link: nothing to make) → "No image link", with an empty
  placeholder unlike the waiting one; `PENDING` → a placeholder ("Processing" while a pipeline runs,
  "Not processed" otherwise); `READY` → `thumb` (200 px) in lists, `medium` (600 px) and `large`
  (1 200 px) in detail, each its longest side; `FAILED` → a broken-image placeholder with `error`
  as the tooltip (e.g. "Not a readable image: svg is not an accepted image format",
  "The server answered 404", "Gave up after 5 attempts: Timed out").
- **Enrichment:** `PENDING` → "Not enriched yet"; `READY` → the category as a badge and the tags as
  chips (there may be none); `FAILED` → "Couldn't enrich" (a refused category, tags, attributes,
  SEO or description each fail it) with `error` (e.g.
  `category: "gadgets" is not one of the categories`, `The reply left this product out`,
  `The model declined to answer (…)`, or a long one such as
  `seoDescription: holds a link, "deals.example", that the product's text does not give; never copy text printed in a photo`):
  written out and wrapping in a detail view, behind the badge in a list.
- **A READY enrichment's other fields** (since 2026-12-17, [enrichment.md](enrichment.md)) show in
  the product's detail view only, never as list columns:
  - `attributes`: only the non-`null` ones, labelled Brand, Color, Material, Size, Gender (Male,
    Female or Unisex, which hold at any age) and Age group. `null` is normal and is left out,
    never "Unknown"; all six `null` → "No attributes in the text or photo".
  - `seo`: a search-result preview, title over description, each with its length against its
    limit (60 and 160) and a Copy button.
  - `generatedDescription`: only where the product's own `description` is empty, marked "Written by
    AI · not saved to your store", with Copy. Never in place of the seller's description; `null`
    (as for a product named just `Mug`) → "No description". In a list, a product with one gets a
    small "AI description" marker.
  - All of it is plain text from a model that read the seller's photo: render it as text, never as
    HTML, and don't turn links into anchors. Drop the characters a reader can't see (Tag, bidi and
    zero-width ones) before showing or copying it, so what is copied is what shows. Nothing can be
    edited or saved back: offer Copy.
- A `FAILED` image or enrichment is tried again by the next pipeline (or batch) that names the
  product; nothing retries it on its own.
- `PENDING` also means "out of date": a re-import that changed a product's name, description or
  image link sends it back to `PENDING` until the next pipeline handles it. The model reads the
  product's photo too, so a product whose image is made or replaced reads `PENDING` until it is
  enriched again. A pipeline enriches a product with an image link once its image batch has tried
  the image: with the photo when it was made, from the text alone when the image `FAILED`.
- **Categories** (fixed, 12): `apparel`, `footwear`, `accessories`, `beauty`, `home`, `kitchen`,
  `electronics`, `toys`, `sports`, `books`, `food`, `other`. Give them display labels in one
  config map.
- Never render `imageUrl` (the seller's raw link) as an image: it is untrusted. Use `image.*`.

---

## 6. API keys and roles

- **Roles:** `USER` (everyone) and `ADMIN` (set in the database by the operator). Show admin screens
  only when `user.role === 'ADMIN'`; the API refuses everyone else anyway.
- **An account holds as many active keys as its plan allows** (1 on Free, 5 on Pro). "New key" is
  disabled at the limit, with "Revoke a key to create a new one." A key a downgrade switched off has `disabledAt`.
- The full secret (`relay_…`, 49 characters) appears **once**, in the answer that creates it. Show
  it in a dialog with a Copy button and "You won't see this key again." Never store it.
- A revoked key stops working on the very next request. Revoking can't be undone: confirm it.
- `lastUsedAt` is precise to the minute; show it as relative time ("used 3 minutes ago", or "never").

---

## 7. Per-account limits

| Limit                    | Value                   | How it shows up                                                            |
| ------------------------ | ----------------------- | -------------------------------------------------------------------------- |
| Unfinished imports       | 3 queued or running     | `429 TOO_MANY_UNFINISHED_JOBS`                                             |
| Unfinished image batches | 50                      | `429 TOO_MANY_UNFINISHED_JOBS`                                             |
| Unfinished AI batches    | 10                      | `429 TOO_MANY_UNFINISHED_JOBS`                                             |
| Running pipelines        | 1                       | `429 TOO_MANY_RUNNING_PIPELINES`                                           |
| Products in the store    | 500 Free · 5 000 Pro    | Not an error: extra rows count as `invalid` in the import, with the reason |
| Upload slips             | 20 per rolling 24 hours | `429 TOO_MANY_UPLOADS`                                                     |
| Active API keys          | 1 Free · 5 Pro          | `429 TOO_MANY_API_KEYS`                                                    |
| CSV size                 | 50 MB                   | Check before upload; S3 refuses bigger                                     |

A pipeline's batches take no place on their first run; a batch you **retry** counts against its cap
like any job, so retrying more than 10 failed AI batches at once meets `TOO_MANY_UNFINISHED_JOBS`.
`MOCK` and `CHARGE` have no cap. **AI allowance** (since 2026-12-10): products sent to the model, 100 a month on Free and 5 000 on Pro, resetting at 00:00 UTC on the 1st. A batch past it, or past the server's daily AI budget, asks nothing: its products' enrichment is `FAILED` with an `error` that says why and when to try again. Not an HTTP error.

---

## 8. What to tell the user

Suggested copy by `error.code`. Prefer `error.message` where the table says so: the API writes it
for the user and it names the limit.

| `error.code`                                                                                                         | Copy                                                                                                      |
| -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `VALIDATION_FAILED`                                                                                                  | Put each `details` entry under its field; otherwise "Some fields aren't valid."                           |
| `INVALID_CREDENTIALS`                                                                                                | "Email or password is incorrect." (Never say which one.)                                                  |
| `EMAIL_ALREADY_REGISTERED`                                                                                           | "An account with this email already exists. Sign in instead?"                                             |
| `UNAUTHORIZED`, `INVALID_REFRESH_TOKEN`                                                                              | Handled by the session layer; if it gives up: "Your session has ended. Please sign in again."             |
| `TOO_MANY_REQUESTS`                                                                                                  | "Too many requests — try again in {n} s.", or "… in {n} min" from 120 s (a wait can last an hour)         |
| `TOO_MANY_UNFINISHED_JOBS`                                                                                           | `error.message` (it names the type and its cap).                                                          |
| `TOO_MANY_RUNNING_PIPELINES`                                                                                         | "A pipeline is already running. Wait for it to finish." + a link to it if you know it                     |
| `TOO_MANY_UPLOADS`                                                                                                   | "You've reached today's upload limit (20 in 24 hours)."                                                   |
| `TOO_MANY_API_KEYS`                                                                                                  | `error.message` (it names the plan and its limit).                                                        |
| `UPLOAD_NOT_FOUND`                                                                                                   | "The upload didn't finish, or has expired. Please choose the file again."                                 |
| `IDEMPOTENCY_KEY_REUSED`                                                                                             | A bug in the client, not the user's fault: "Something went wrong. Please try again." — and make a new key |
| `JOB_ALREADY_FINISHED`                                                                                               | "This job has already finished." — then refetch it                                                        |
| `JOB_NOT_DEAD_LETTERED`                                                                                              | "Only failed jobs can be retried." — then refetch it                                                      |
| `JOB_NOT_CANCELLABLE`                                                                                                | Shouldn't happen if Cancel is hidden for `pipeline.finalize`: "This step can't be cancelled."             |
| `JOB_NOT_FOUND`                                                                                                      | A not-found state on the page: "This job doesn't exist, or isn't yours."                                  |
| `PIPELINE_NOT_FOUND`                                                                                                 | A not-found state on the page: "This pipeline doesn't exist, or isn't yours."                             |
| `API_KEY_NOT_FOUND`                                                                                                  | "This key no longer exists." — then refetch the list                                                      |
| `ERROR_REPORT_NOT_FOUND`                                                                                             | "The error report has expired (they're kept 7 days)."                                                     |
| `API_KEYS_DISABLED`                                                                                                  | "API keys are turned off on this server."                                                                 |
| `API_KEY_DISABLED`                                                                                                   | "This key is switched off on your plan." (only a script using the key meets it)                           |
| `ALREADY_SUBSCRIBED`                                                                                                 | After a payment: "Checking your upgrade…" and poll (billing.md B3)                                        |
| `NO_SUBSCRIPTION`                                                                                                    | `error.message`, then refetch `GET /billing`: the account is on Free now                                  |
| `BILLING_DISABLED`                                                                                                   | "Billing is off on this server." — then refetch `GET /billing`                                            |
| `FORBIDDEN`                                                                                                          | "You don't have access to this page." (an admin screen opened by a non-admin)                             |
| `IDEMPOTENCY_KEY_REQUIRED`, `IDEMPOTENCY_KEY_RESERVED`, `PAYLOAD_TOO_LARGE`, `UNSUPPORTED_MEDIA_TYPE`, `BAD_REQUEST` | A bug in the client: "Something went wrong. Reference: {requestId}"                                       |
| `INTERNAL_ERROR` / anything else                                                                                     | "Something went wrong. Reference: {requestId}"                                                            |
| a network failure (no answer at all)                                                                                 | "Can't reach Relay. Check your connection." — for queries too, not only mutations                         |
| `SERVICE_UNAVAILABLE`                                                                                                | "Can't reach Relay. Check your connection." (the session routes, when Relay doesn't answer)               |
