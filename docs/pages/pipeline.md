---
routes:
  - /pipelines/[id]
page: pipeline
status: partial
---

# Pipeline

## Purpose

Follows one catalog import from start to finish: the import itself, then the AI enrichment and
the images of its products, then the summary. Its owner watches it move live, sees what it did once
it ends, and sends failed batches back to work.

## Access

Signed-in users only, and only for their own pipelines: a pipeline of another account looks exactly
like one that doesn't exist. A signed-out visitor is sent to Sign in and comes back to this page
after signing in. The page is opened from a link: a row of Pipelines, a job's or a failed job's
**View pipeline**, an Imports row's **View pipeline**, New import's **Open the running pipeline**,
the overview, and right after **Import and enrich** starts one.

## User flows

### Follow a running pipeline

- **Starts from:** a link to the pipeline, usually right after starting an import.
- **Goal:** see how far the run has got.
- **Steps:** watch the relay track under the title: **Import**, which splits into **AI
  enrichment** and **Images**, which meet again at the **Summary**. The stage that is moving is
  amber and pulses, and so is the line leading into it. Nothing needs pressing: the page updates
  by itself while the pipeline runs.
- **Result:** the track moves from stage to stage, each one's state beside its name ("2 of 6
  batches" while a batch stage runs). Below it, the import shows the rows read so far, then what
  it imported; the two batch stages show "{done} of {total} batches done" (", {n} failed" when
  some failed) with a bar; the summary stage shows "Writing the summary" once the last batch is
  done; once it has written the final status, which shows beside the title, the track's Summary
  reads Done. Photos
  come first: a product whose image is still to be made is enriched once its image has been tried
  (from its text when the image failed), so while image batches run, AI enrichment reads "Waiting
  for images. A product with a photo is enriched once its image is tried." until its first batch,
  then "{done} batches done so far" with no bar, since more batches are still to come. Once the
  images are done it reads "{done} of {total} batches done" like the other stage.
- **Next:** read the summary, or retry failed batches.
- **Blocked when:** —

### Read the outcome

- **Starts from:** a finished pipeline (**Completed**, **Completed with errors** or **Failed**).
- **Goal:** know what the run did.
- **Steps:** read the status beside the title, the track and the finish time, and the Summary
  below them.
- **Result:** the Summary shows, for the import: rows read, imported, invalid rows; for AI
  enrichment and Images: batches, failed batches, products enriched (or processed) and products
  that failed, with "Products are counted only from batches that succeeded.". When the AI cost can
  be added up, the AI enrichment card shows "AI cost (estimate)". The Summary is the run's record:
  the stage details above it keep only what it doesn't say (the sample bad rows and the error
  report, why an import failed, why a stage never started, the note about a failed image batch's
  products, a batch retried since), so a run that went cleanly shows the header and the Summary
  only.
- **Next:** retry failed batches, or start a new import.
- **Blocked when:** —

### Retry a failed batch

- **Starts from:** **Retry** on a row under **Failed batches**. The section shows only when an AI
  or image batch of this pipeline failed for good.
- **Goal:** send that batch back to work.
- **Steps:** press **Retry**.
- **Result:** "Queued to run again." with "If its pipeline has already finished, the products
  update but the pipeline's status and summary stay as they are."; the row's buttons go at once and
  the row leaves the table as it reloads. The batch's stage moves again (Running) while it runs;
  on a finished pipeline it adds "A batch retried after the pipeline finished is still going. The
  pipeline’s status and summary won’t change."
- **Next:** watch the stage, or open the batch from its type.
- **Blocked when:** the account already has 10 unfinished AI batches (or 50 image batches): Relay's
  own message shows, e.g. "At most 10 AI enrichment jobs can be unfinished at once; …", and **Retry**
  stays to try again later.

### Retry the summary step

- **Starts from:** the Summary stage reading **Summary step failed**: "The summary step failed.
  Until it is retried, the pipeline stays running and no new import can start."
- **Goal:** let the pipeline finish.
- **Steps:** press **Retry** in the Summary stage.
- **Result:** "Queued to run again."; the stage reads "Writing the summary", then Done, with the
  final status beside the title.
- **Next:** read the outcome.
- **Blocked when:** the failed summary step can't be found (see Known limitations): the stage says
  "The failed summary step wasn't found among recent failures. Retry it from Failed jobs."

### Start over after a failed pipeline

- **Starts from:** a pipeline whose status is **Failed**: "This pipeline failed — Its import didn't
  finish, so no products were enriched or imaged. Retrying the import would save the products but
  start no batches."
- **Goal:** get the catalog imported and enriched after all.
- **Steps:** press **Start a new import**.
- **Result:** New import opens.
- **Next:** upload the file again (fixed if the import said why it failed).
- **Blocked when:** —

## What's on the page

The trail "Pipelines / Pipeline" at the top, then the title "Pipeline" with the pipeline's status.
Under it, one panel: the relay track, the run's four stages drawn as the pipeline's shape (Import,
which splits into AI enrichment and Images side by side, which meet again at the Summary), each
with its name and state; then when the pipeline was created, when it finished (once it has), a
**View import job** link and its Reference with a copy button. On the track a stage that moves is
amber and pulses twice, and again whenever its status changes (never when the computer asks for
reduced motion); a finished one is green with a check, a failed one red with a cross, one where
some batches failed half green and half red with "!", a cancelled import grey with a dash, a stage
still to come an empty ring on a dashed line, and one that had nothing to do or never started a
dashed ring. The Summary is the step that writes the pipeline's status, so once the pipeline has
finished it reads Done, green with a check, whatever status it wrote: a failure stays red on the
stage where it happened, and the status beside the title says how the run ended. A failed
pipeline then shows "This pipeline failed" with **Start a new import**. On the Free plan, once
this month's AI allowance is used, a banner follows: "This month's AI
allowance is used. Upgrade for 5,000 a month.", the second sentence a link to Billing. While the pipeline runs, one panel follows with
what each stage did: Import across the top, AI enrichment and Images side by side, and Summary
across the bottom only while the summary is being written or its step failed. Once the pipeline
has finished, its Summary follows, and the panel above keeps only what the Summary doesn't say: a
stage left with nothing drops out, one left alone spans the panel, and with nothing left at all
the panel goes. Whenever an AI or image batch of it has failed for
good, **Failed batches** comes last: a table for AI enrichment and one for Images, each row with
**Retry**, under two notes about what a retry changes and the limits it counts against.

The browser tab reads "Pipeline · Relay".

## Fields, filters & statuses

| Name                | Type   | Required    | Rules / meaning                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------- | ------ | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status              | Status | Always      | **Running**, **Completed** (everything succeeded the first time), **Completed with errors** (some batch, or the import, failed or was cancelled; it stays so after they are retried), **Failed** (the import failed before handing out any batch). A status the dashboard doesn't know shows as Relay names it                                                                                                                                                                                                                                                                                      |
| Relay track         | Status | Always      | The four stages, Import, then AI enrichment and Images side by side, then Summary, each with its state: a batch stage that runs reads "{done} of {total} batches" ("{done} batches so far" while images are still being made), every other state its name as below. Once the pipeline has finished, Summary reads Done: it is the step that wrote the status, which shows beside the title, not on the track. The moving stage and the line into it are amber                                                                                                                                       |
| Created             | Field  | Always      | Date and time the pipeline started, in the computer's time zone                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Finished            | Field  | Conditional | Date and time it finished; only once it is no longer running                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Import              | Field  | Always      | **View import job**: the import's own page                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Reference           | Field  | Always      | The pipeline's reference, to quote when asking for help; the copy button copies it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Import stage        | Status | Conditional | Waiting, Retrying, Running (rows read, then "Finishing import…" when it goes quiet), Done (rows read, imported, invalid rows; when some were bad, a closed **Sample bad rows** disclosure and **Download error report**), Failed (why), Stopping… (a stop was asked, the import hasn't stopped), Cancelled. Once the pipeline has finished with the import in its Summary, only the samples and the download stay, and the section goes when there were no bad rows                                                                                                                                 |
| AI enrichment stage | Status | Conditional | Waiting, Running, Done, Done with errors, Failed, Nothing to do ("No products needed enriching"), Not started (on a failed pipeline, or when an image batch failed and no AI batch came). "{done} of {total} batches done", per batch, never per product; while images are made, "Waiting for images. …", then "{done} batches done so far" with no bar, never Done. Once the pipeline has finished, the section goes when its batches are the ones the Summary counts; it keeps only why it never started or the failed image batch note, and shows its live counts when a batch was retried since |
| Images stage        | Status | Conditional | As AI enrichment; "No products needed images" when there was nothing to do. Once the pipeline has finished, the section follows the same rule                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Summary stage       | Status | Conditional | While the summary is being written ("Writing the summary") or its step failed (**Summary step failed** with **Retry**); its state is on the track                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Summary             | Field  | Conditional | Once finished: the import's rows read, imported and invalid rows ("The import didn't succeed, so nothing was imported." when it didn't); for AI enrichment and Images, batches, failed batches, products enriched or processed, products failed                                                                                                                                                                                                                                                                                                                                                     |
| AI cost (estimate)  | Field  | Conditional | Once finished, when it can be added up and is above zero: Relay's estimate for this pipeline's AI batches, to four decimals (e.g. $0.0024). No model is named                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| AI allowance banner | Status | Conditional | Only on the Free plan, once the products sent to the AI model this month reach the plan's allowance (or pass it, after a move to Free). "Upgrade for 5,000 a month" links to Billing; on a Relay with billing off it is left out, since nothing can upgrade there. Never on Pro                                                                                                                                                                                                                                                                                                                     |
| Failed batches      | Table  | Conditional | Only when a batch of this pipeline failed for good. Per row: type (a link to the batch), why it failed, attempts, when it failed, **Retry**. No pipeline link: every row is this pipeline's                                                                                                                                                                                                                                                                                                                                                                                                         |

## States & messages

| State                  | When                                                                                          | What the user sees                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading                | the page opens, or **Retry** reads a pipeline that isn't shown yet                            | placeholder blocks; screen readers hear "Loading pipeline…"                                                                                                                                                                                                                                                                                                                                         |
| Loading the import     | the pipeline is shown and its import job is still being read                                  | the track shows the import's state; its section holds placeholder blocks where its rows read or results will be                                                                                                                                                                                                                                                                                     |
| Not found              | the address isn't a pipeline id, the pipeline doesn't exist, or it belongs to another account | "Pipeline not found" — "This pipeline doesn't exist, or isn't yours." Nothing is asked of Relay for an address that can't be an id                                                                                                                                                                                                                                                                  |
| Error                  | the pipeline can't be loaded                                                                  | the error ("Something went wrong. Please try again.", "Can't reach Relay. Check your connection." or "Too many requests — try again in {N} s.", counting down, then "Too many requests — try again shortly."), "Reference: {reference}" with a copy button when Relay answered, and **Retry**, which can't be pressed until that wait ends; a pipeline already shown stays under it                 |
| Error                  | the import job can't be read                                                                  | "Couldn't load the import job." under the stages, with the error, its reference and **Retry** (after too many requests, the wait counts down and **Retry** can't be pressed until it ends); meanwhile the Import section shows its state in words, or, once a finished pipeline's Summary holds the import, isn't shown                                                                             |
| Waiting for images     | image batches are being made and no AI batch exists yet                                       | AI enrichment reads Waiting: "Waiting for images. A product with a photo is enriched once its image is tried."                                                                                                                                                                                                                                                                                      |
| Enrichment growing     | image batches are still being made and some AI batches have come                              | AI enrichment reads Running with "{done} batches done so far" and no bar; never Done or a share done                                                                                                                                                                                                                                                                                                |
| Failed image batch     | an image batch of this pipeline failed or was cancelled                                       | AI enrichment adds "Products from a failed image batch weren’t enriched."; when it had no batch, it reads Not started with that line, never Nothing to do                                                                                                                                                                                                                                           |
| Failed                 | the pipeline's status is Failed                                                               | "This pipeline failed" — "Its import didn't finish, so no products were enriched or imaged. Retrying the import would save the products but start no batches." and **Start a new import**; no retry anywhere                                                                                                                                                                                        |
| Failed at once         | the import failed before the start was confirmed (a file with no valid row, on an idle Relay) | **Running** at first, then "This pipeline failed" once the page has read the pipeline again                                                                                                                                                                                                                                                                                                         |
| Loading failed batches | a batch failed for good and the page is looking for it                                        | placeholder rows; screen readers hear "Loading failed jobs…"                                                                                                                                                                                                                                                                                                                                        |
| Failed batches         | the batches were found                                                                        | "Failed batches", "Found by scanning recent failures.", the two notes ("Once a pipeline has finished, retrying a batch updates its products, but not the pipeline's status or summary." and "A retried batch counts against your limits: at most 10 AI batches and 50 image batches can be unfinished at once. Over the limit, Retry shows the reason; try again when some finish.") and the tables |
| Some batches not found | the page found fewer failed batches than the stage counts                                     | "Found {n} of {count} failed batches among the failures the page scanned. Find the rest in Failed jobs." with a link to Failed jobs                                                                                                                                                                                                                                                                 |
| Error                  | the failed batches can't be loaded                                                            | "Couldn't load the failed batches." with the error, its reference and **Retry** (after too many requests, the wait counts down and **Retry** can't be pressed until it ends)                                                                                                                                                                                                                        |
| Summary step           | the summary step is being looked up                                                           | a placeholder where its **Retry** will be; screen readers hear "Looking up the failed summary step…"                                                                                                                                                                                                                                                                                                |
| Error                  | the summary step can't be looked up                                                           | "Couldn't look up the failed summary step." with the error and **Retry** (after too many requests, the wait counts down and **Retry** can't be pressed until it ends)                                                                                                                                                                                                                               |
| Summary step not found | the failed summary step isn't among the failures the page scanned                             | "The failed summary step wasn't found among recent failures. Retry it from Failed jobs." with a link to Failed jobs                                                                                                                                                                                                                                                                                 |
| AI cost left out       | too many AI batches ran after this pipeline to add its cost up                                | "The AI cost isn't shown: more AI batches have run since this pipeline started than the page can add up."                                                                                                                                                                                                                                                                                           |
| AI cost left out       | the AI cost can't be loaded                                                                   | "The AI cost isn't shown: it couldn't be loaded."                                                                                                                                                                                                                                                                                                                                                   |
| Success                | a batch or the summary step is queued again                                                   | "Queued to run again." (for a batch, also "If its pipeline has already finished, the products update but the pipeline's status and summary stay as they are.")                                                                                                                                                                                                                                      |
| Error                  | the account has too many unfinished batches of that type                                      | Relay's own message, e.g. "At most 10 AI enrichment jobs can be unfinished at once; …"; **Retry** stays                                                                                                                                                                                                                                                                                             |
| Error                  | a batch was already retried elsewhere                                                         | "Only failed jobs can be retried."; its buttons go once the batch is read again                                                                                                                                                                                                                                                                                                                     |
| Busy                   | a **Retry** or **Download error report** request runs                                         | **Retrying…** or **Preparing download…**; that button can't be pressed again                                                                                                                                                                                                                                                                                                                        |
| Error                  | a **Retry** or **Download error report** is used too often                                    | "Too many requests — try again in {N} s."; that button can't be pressed until then                                                                                                                                                                                                                                                                                                                  |
| Error                  | a **Retry** or **Download error report** gets no answer                                       | "Can't reach Relay. Check your connection."; the button is as before                                                                                                                                                                                                                                                                                                                                |
| Expired                | the import's error report is older than 7 days                                                | "The error report has expired (they're kept 7 days)." in place of the button                                                                                                                                                                                                                                                                                                                        |
| AI allowance used      | Free plan, and this month's AI products have reached the allowance                            | "This month's AI allowance is used. Upgrade for 5,000 a month." under the header; with billing off on Relay, only "This month's AI allowance is used." It appears without a reload when an AI batch that used the last of it finishes                                                                                                                                                               |
| Plan unknown           | the plan is still loading, or can't be loaded                                                 | no banner, and no error or placeholder for it: the rest of the page is unaffected                                                                                                                                                                                                                                                                                                                   |

The track is announced to screen readers as the list "Pipeline stages", each stage with its state
("Import Done"); the panel under it, when it shows, as "Stage details", under a "Stages" heading
only they get, which goes with the panel; the tables as "Failed AI enrichment batches" and "Failed
image batches", and a batch's **Retry** names it ("Retry the AI enrichment job that failed 5
minutes ago"). A change of the pipeline's status while the page
is open is read out once, politely ("Pipeline status: Completed with errors"), and so is "Finishing
import…" when it appears. When a **Retry** or **Download error report** goes away after use, keyboard
focus moves to the nearest control before it instead of being lost.

## Known limitations

- Relay can't list a pipeline's jobs, so the page finds its failed batches by reading the
  account's recent failures, up to 500 of each kind since the pipeline started. If many other jobs
  failed in that time, some of this pipeline's failed batches may not be found; the page says how
  many it found and points to Failed jobs, where every failed job can be retried.
- The AI cost is added up from the account's most recent 400 AI batches. If that many ran
  after this pipeline started (later imports, scripts), the AI cost is left out rather than shown
  too low. It is Relay's estimate, and it doesn't say which AI model answered.
- There is no progress per product, only per batch, and no way to stop a running pipeline: Relay
  has no pipeline cancel, and stopping its import would fail the whole pipeline, so the page offers
  neither.
- While image batches run, AI enrichment has no total or share done: each image batch adds AI
  batches for its products as it finishes, and Relay doesn't say how many are still to come.
- The products of a failed or cancelled image batch aren't enriched by this pipeline, not even
  when that batch is retried: their next import, or an AI enrichment job for them, does. Once a
  retry of it succeeds, the stages no longer show it failed, so the "weren’t enriched" note goes.
  A failed image batch retried while the pipeline's other batches still run keeps AI enrichment
  reading Running until it ends, though it adds no AI batch.
- A batch retried after the pipeline finished changes its products and its stage, not the
  pipeline's status or summary: they are a record of the first run.
- A batch retried from another tab or a script while this page shows a finished pipeline doesn't
  move the stage until the page reloads or reconnects.
- Relay sends no news about pipelines, only about jobs: the page asks for the pipeline again after
  job news while it runs, about once a second.
- The banner only says that the allowance is used. Which products it stopped, and when it resets,
  is in each one's AI enrichment reason on the Products page, as Relay wrote it. The banner follows
  the plan as it is now, not as it was when this pipeline ran.

## For developers

- **Code:** `src/_pages/pipeline` composes `RelayTrack` (in `PipelineHeader`, with the import
  job) and `PipelineStages` (`src/widgets/pipeline-stages`, the summary step's Retry passed as
  `summaryAction`, the finished pipeline's summary as `record`, whose counts it leaves out by
  `importDetailsScope` and `batchDetailsScope`), `DeadLettersTable` and
  `DeadLettersTableSkeleton` (`src/widgets/dead-letters-table`, with `showPipelineLink={false}`,
  which drops the Pipeline column) and `RetryJobButton` (`src/features/retry-job`). The header and
  summary facts use `FactList` from `@/shared/ui`. The scans are `usePipelineFailedBatches`
  and `usePipelineAiCost` (`model/`), their stop rules `scanFailedBatches` and `scanAiCost`
  (`lib/`), their limits in `config/scan-limits.ts`. Route file
  `app/(dashboard)/pipelines/[id]/page.tsx` awaits `params`.
- **Data:** `useGetPipeline(id)` → `GET /pipelines/:id` (`{Pipeline,id}`; refetched by the realtime
  provider's R8 while unfinished; a first read, a final copy's refetch, or the start's answer,
  that job events or a reconnect overtook is read again while unfinished, up to 3 times, and a
  failed read never is:
  `rereadWhileOvertaken` in `src/entities/pipeline/api/pipeline.ts`); `useJob(importJobId)` →
  `GET /jobs/:id` (patched by job events, and read once more when it starts or ends: R6 in
  [`realtime.md`](../specs/realtime.md)). Failed batches and the summary step: `useDeadLetters`
  with `type`, `deadLetteredFrom` (the pipeline's `createdAt`) and `limit: 100` →
  `GET /jobs/dead-letters`, up to 5 pages per type, only for a type whose `DEAD_LETTERED` count is
  above 0. AI cost: `useJobs` with `type: 'ai.enrich'` and `limit: 100` → `GET /jobs`, up to 4
  pages, only once final and when the counts hold `ai.enrich`. The dead-letter scans provide
  `{Job,'DEAD_LETTERS'}`, the AI cost list `{Job,'LIST'}`; `retryJob` invalidates both and
  `{Pipeline,id}`. The banner (`ui/ai-allowance-banner.tsx`) reads `useGetBilling()` →
  `GET /billing`, asked on every mount and again when an import or AI batch succeeds (R10 in
  [`realtime.md`](../specs/realtime.md)) or the socket connects; it compares `usage.aiProducts`
  with `limits.aiProductsPerMonth`, and takes Pro's figure from `PRO_OFFER`, since `GET /billing`
  gives only the account's own plan. Loading and errors render nothing.
- **Spec:** [`docs/specs/pipeline.md`](../specs/pipeline.md) (stages, live behaviour, the page
  workarounds and their limits), [`docs/specs/job-actions.md`](../specs/job-actions.md) (Retry) and
  [`docs/specs/billing.md`](../specs/billing.md) (the plan, its limits and usage).
- **Gotchas:**
  - The error decides before the data: a `404` on a refetch keeps the last pipeline in the cache.
    A non-UUID id never reaches the API (it would answer `400`).
  - An address with upper-case letters redirects to its lower-case form before anything is read.
    Relay matches an id in any case but answers in lower case, so an upper-case cache key would
    miss every answer and tag that names the pipeline by the id Relay gave it.
  - The entity's list hooks can't be skipped, so a scan runs exactly while its component is
    mounted: `FailedBatchGroup` per type with dead letters, `SummaryStepRetry` while the summary
    step is dead-lettered, `EnrichFactsWithCost` once final with AI batches.
  - The scans count loaded pages from the rows (every page but the last holds `limit` rows). The
    failed-batch scan asks for the next page only while nothing is being fetched, and a failed page
    stops it until its **Retry**. The AI-cost scan waits only for a next page already on its way and
    has no Retry: a failed page leaves the cost out ("The AI cost isn't shown: it couldn't be
    loaded.").
  - `COMPLETED_WITH_ERRORS` may come with no failed batch to show (a batch retried to success
    before the end, or a cancelled one): the section shows only for `DEAD_LETTERED` counts.
  - Photos first: `jobs['ai.enrich']` keeps growing while any `image.process` count is `QUEUED`
    or `RUNNING` in a `RUNNING` pipeline with no `pipeline.finalize` key (each image batch hands
    its products on before it succeeds), so the stage reads Waiting or Running with
    `percent: null` and no bar until none is left; with a failed image batch and no AI batch it
    reads Not started ([spec](../specs/pipeline.md#photos-first)).
