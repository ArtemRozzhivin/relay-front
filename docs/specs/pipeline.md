# Pipeline

## Summary

A pipeline is one catalog import followed by its AI and image batches and a summary, shown as
four stages: **Import → AI enrichment ∥ Images → Summary**. The pipeline page (`/pipelines/[id]`)
draws them on the relay track and shows each stage's details below it; the Pipelines list draws
each run on a mini track; the overview draws its latest pipeline on the full track. It is complex because
the stages are derived from two sources that update at different times (the pipeline's per-status
counts and the import job), the run moves on its own through hundreds of job events that don't
name their pipeline, its final status is a record that later retries don't change while its counts
do, and the API's gaps (no list of a pipeline's jobs, no cancel, no pipeline event) are patched
with workarounds.

What the API does is in [`domain.md` §4](../relay/domain.md#4-pipelines) and
[`api.md` → `GET /pipelines/:id`](../relay/api.md#get-pipelinesid); this spec says what the
dashboard does about it.

Covers PIPE-01..16, RT-11 and OVER-01 (the track on the overview) ([`docs/requirements.md`](../requirements.md));
SPEC-04. The stages (derivation, live behaviour, the import stage) are F4.6; the page and its
workarounds are F4.8.

## Actors & permissions

- **Signed-in user** — sees their own pipelines only. Another account's answers
  `404 PIPELINE_NOT_FOUND`, exactly like one that doesn't exist.
- **The workers** — run the import, its batches and the summary job; the counts follow them.
- **Another tab, or the user's script with an API key** — may retry a batch or the import, or
  cancel the import through the API. This tab learns it from the socket
  ([`realtime.md`](realtime.md)); the dashboard itself never offers a cancel here.

## Preconditions

- Signed in ([`session.md`](session.md)).
- The pipeline page reads `GET /pipelines/:id` (`useGetPipeline`) and the import job
  `GET /jobs/{importJobId}` (`useJob`). The overview's latest pipeline reads the pipeline found by
  `find-current-pipeline` and the import job from its `GET /jobs?type=import.csv` list.
- `RelayTrack` (all three places) and `PipelineStages` (the pipeline page) take that `pipeline`
  and, optionally, that `importJob`; `PipelineStages` also takes `importJobLoading` and, once the
  pipeline is final, its summary as `record`. Without the import job the import stage reads its status from the pipeline's counts and
  shows no rows or report, and while it loads, placeholders shaped like what that status will bring.

## Flow

### 1. The stages

`derivePipelineStages(pipeline, importJob?)` (`src/widgets/pipeline-stages/lib`) turns the two
sources into four stages, each with a state, a badge (label and tone) and one line of detail.

**Import** — from the import job (status, `progress.processed`, `result`, `error`); a job whose id
isn't `pipeline.importJobId` is ignored. Without one, the status comes from
`pipeline.jobs['import.csv']`.

| Import job                        | Badge     | Its section shows                                                                                                    |
| --------------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------- |
| `QUEUED`                          | Waiting   | —                                                                                                                    |
| `QUEUED` after a failed attempt   | Retrying  | "Attempt {n} failed: {message}"                                                                                      |
| `RUNNING`                         | Running   | An indeterminate bar, "{n} rows read" (no total: none exists)                                                        |
| `RUNNING`, no progress for 10 s   | Running   | The bar and rows read, then "Finishing import…" ([§2](#2-live-behaviour))                                            |
| `SUCCEEDED`                       | Done      | Rows read, Imported, Invalid rows; "Sample bad rows" (≤ 10, line + reason); **Download error report** if invalid > 0 |
| `DEAD_LETTERED`                   | Failed    | The reason in plain words, its meaning, the `IMPORT_MOSTLY_INVALID` hint, and `error.message`                        |
| `CANCELLED`                       | Cancelled | "Stopped at {n} rows read"                                                                                           |
| A cancel requested, not yet final | Stopping… | As `RUNNING`                                                                                                         |

The sample bad rows sit in a disclosure, closed until the user opens it: up to 10 rows appearing
when the import job lands would push the batch stages, the summary and the failed batches' Retry
buttons down. While the import job loads, its section holds placeholders for the body its status (from
the counts) brings: a bar and a line while it runs; the three facts while it is Done, plus the
disclosure and the download unless the final pipeline's summary counts no invalid row; a few lines
when it failed; one when cancelled; nothing while it waits.

**AI enrichment / Images** — from `pipeline.jobs['ai.enrich']` / `['image.process']` through
`countBatchStage` (`@/entities/pipeline`): total = the sum of the counts; done = `SUCCEEDED +
DEAD_LETTERED + CANCELLED`; failed = `DEAD_LETTERED + CANCELLED`; a missing status counts 0. The
bar is `floor(done / total × 100)`: progress is **per batch**, never per product. The line is
"{done} of {total} batches done", plus ", {failed} failed" when any failed ("1 of 1 batch done").

| `jobs[type]`                  | Pipeline                             | Import, as the pipeline's counts say                 | Badge            | Line                                                                                      |
| ----------------------------- | ------------------------------------ | ---------------------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------- |
| Any `QUEUED` or `RUNNING`     | any                                  | —                                                    | Running          | The batches line (+ the PIPE-14 note when the pipeline is final, [§2](#2-live-behaviour)) |
| All final, none failed        | any                                  | —                                                    | Done             | The batches line                                                                          |
| All final, some failed        | any                                  | —                                                    | Done with errors | The batches line                                                                          |
| All final, all failed         | any                                  | —                                                    | Failed           | The batches line                                                                          |
| Absent, an image batch failed | `RUNNING`, `COMPLETED_WITH_ERRORS`   | —                                                    | Not started      | AI enrichment only: "Products from a failed image batch weren’t enriched."                |
| Absent                        | `COMPLETED`, `COMPLETED_WITH_ERRORS` | —                                                    | Nothing to do    | "No products needed enriching" / "No products needed images"                              |
| Absent                        | `RUNNING`                            | `SUCCEEDED`, or the other batch key is present       | Nothing to do    | As above                                                                                  |
| Absent                        | `FAILED`                             | any (a later retry of the import included)           | Not started      | "The import didn’t finish, so no batches were handed out."                                |
| Absent                        | `RUNNING`                            | `DEAD_LETTERED` or `CANCELLED`, no batch key present | Not started      | As above                                                                                  |
| Absent                        | `RUNNING`                            | `QUEUED` or `RUNNING`, no batch key present          | Waiting          | "Waiting for the import"                                                                  |

The first row that matches applies. The table holds for Images always, and for AI enrichment
once no `image.process` batch is `QUEUED` or `RUNNING`, or once the pipeline is final or has a
`pipeline.finalize` job. Until then AI enrichment follows [Photos first](#photos-first). Either
way, when `jobs['image.process']` counts a failed batch (`DEAD_LETTERED` or `CANCELLED`), AI
enrichment adds the note "Products from a failed image batch weren’t enriched.", or, where it
would read Nothing to do, reads Not started with that line: its products needed enriching.

**Summary** — from the pipeline's status and `pipeline.jobs['pipeline.finalize']`.

| Pipeline  | `pipeline.finalize` counts | Badge               | Line                                                                                                                                 |
| --------- | -------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Final     | any                        | Done                | —                                                                                                                                    |
| `RUNNING` | `DEAD_LETTERED` ≥ 1        | Summary step failed | "The summary step failed. Until it is retried, the pipeline stays running and no new import can start." + the page's Retry (PIPE-11) |
| `RUNNING` | `QUEUED` or `RUNNING`      | Running             | "Writing the summary"                                                                                                                |
| `RUNNING` | absent                     | Waiting             | —                                                                                                                                    |

A final pipeline's summary stage is Done whatever `pipeline.finalize` reads: that job is the only
writer of the status, writes it once and can't be cancelled
(`relay-api/src/jobs/handlers/pipeline-finalize/pipeline-finalize.handler.ts`,
`relay-api/src/jobs/api/jobs.service.ts` `cancel`), so its work is done once the status is final,
and a pipeline whose import was cancelled still gets one and turns `FAILED`. The status it wrote
is the page's badge, not the stage's: on the track a failure stays on the stage where it happened.
The track's full status adds what the step recorded ("Done, recorded the pipeline as completed",
"… as completed with errors", "… as failed"). The page shows the summary's figures itself
(PIPE-06, F4.8); the stage shows only its step's state.

#### Absent keys

A batch key is absent until the import fans out. The import fans out **while still `RUNNING`**,
as its last step after writing the error report
(`relay-api/src/jobs/handlers/import-csv/import-csv.handler.ts:276-287`), in **one transaction**
that writes every batch it plans and marks the pipeline fanned out, even when it writes none
(`relay-api/src/jobs/engine/job-transition.service.ts:595-702`). So:

- Once either batch key shows, every image batch exists, and so does every AI batch the import
  writes; an absent key had nothing to do, even before the import reads Done. The AI batches
  image batches hand on later are [Photos first](#photos-first)'s, checked before this rule.
- "Nothing to do" is decided from the **pipeline's own counts**, never from the import job. The
  counts come from one query, so they agree with each other; the import job comes from the socket
  and is often newer. A `SUCCEEDED` import next to a snapshot taken before the fan-out would
  otherwise read "Nothing to do" for the second before the refetch brings the batches. Instead
  the stage keeps "Waiting for the import" until the pipeline catches up.
- A `FAILED` pipeline never fanned out. Retrying its import imports the rows but writes no batch
  (its place in the pipeline is gone: `job-transition.service.ts:618-620`), so its stages stay
  "Not started" even after the import reads Done.

#### Photos first

The import sends a product whose image is still to be made to an image batch only
(`relay-api/src/jobs/handlers/import-csv/import-csv.fan-out.ts:32-39`); a product without an image
link, or whose image is already made, goes to an AI batch at once, as before. Each image batch,
once every image of it is concluded (made or failed) and before it reads `SUCCEEDED`, writes the
AI batches for its products in one transaction, through the same fan-out the import uses
(`image-process.handler.ts:167-172`), so the model sees the photo when there is one and reads the
text alone when it couldn't be made. So `jobs['ai.enrich']` can be absent at first and keeps
growing while image batches run, and its counts can read "all done" before the next image batch
adds more ([`domain.md` → Its stages](../relay/domain.md#its-stages-as-the-dashboard-shows-them),
Photos first).

While the pipeline is `RUNNING`, has no `pipeline.finalize` job and any `image.process` batch is
`QUEUED` or `RUNNING`, AI enrichment's total isn't known yet:

| `jobs['ai.enrich']` | Badge   | Line                                                                              | Bar  |
| ------------------- | ------- | --------------------------------------------------------------------------------- | ---- |
| Absent, or all zero | Waiting | "Waiting for images. A product with a photo is enriched once its image is tried." | None |
| Present, in any mix | Running | "{done} batches done so far" (+ ", {failed} failed"; "1 batch done so far")       | None |

`percent` is `null` in both, and there is no bar: a share of a total still growing would go back
as image batches finish, and a bar sweeping for the whole image phase would move for minutes. The
badge and the line carry the state. The rule is exact: an image batch writes its AI batches before
it reads `SUCCEEDED`, so a snapshot with no image batch `QUEUED` or `RUNNING` holds all of them.
And relay-api writes the `pipeline.finalize` job only in the transaction where the last job
holding a place in the pipeline gives it up (`job-transition.service.ts:146-148`); from then on no
fan-out writes anything (`:618-620`). Either way the [table above](#1-the-stages) takes over.

- **A failed or cancelled image batch hands nothing on.** Its products aren't enriched by this
  pipeline, and the pipeline ends `COMPLETED_WITH_ERRORS`. Neither does a retry of it: a job hands
  on only while it still holds its place in the pipeline, which its first finish gives up
  (`job-transition.service.ts:618-620`). So while `jobs['image.process']` counts one, AI enrichment
  notes "Products from a failed image batch weren’t enriched." under its line (the full details only,
  like the PIPE-14 note), or, when it had no batch, reads **Not started** with that as its line
  (on the relay track, its stop reads Not started). The bar's `aria-valuetext` stays the batches line.
- **Once the pipeline is final or has a `pipeline.finalize` job**, an image batch still `QUEUED`
  or `RUNNING` is a retry, which hands nothing on: the stage follows its own counts, with their
  total, even while the summary step waits for its Retry.
- **Until the summary job exists, the counts can't tell a retry apart.** An image batch
  dead-lettered and retried while the pipeline's other batches still run keeps AI enrichment
  Running until it ends, though it adds no AI batch; and once its retry succeeds, the counts show
  no failed image batch, so the note goes although its products weren't enriched. The stages
  follow the counts; they never read the summary for it.
- **In rare crash timing**, an image batch can be cancelled or dead-lettered after it handed on its
  AI batches (its worker died between the fan-out and its success); the note then says its products
  weren't enriched though they were.

#### Final statuses

| Status                  | The dashboard shows                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `COMPLETED`             | **Completed**                                                                                                            |
| `COMPLETED_WITH_ERRORS` | **Completed with errors**; the page lists the dead-lettered batches it finds (F4.8)                                      |
| `FAILED`                | **Failed**; batch stages "Not started"; the page offers "Start a new import", never a retry of its import (PIPE-07, U13) |

The status and the summary count different things
(`relay-api/src/jobs/handlers/pipeline-finalize/pipeline-summary.ts:30-47, 89-98`):

- The **status** counts each job's **first** outcome: a job's first finish that isn't `SUCCEEDED`
  adds one to the pipeline's failed count, and nothing takes it back
  (`job-transition.service.ts:117-136`); `FAILED` means it never fanned out.
- The **summary** counts the batches **not `SUCCEEDED` when the summary job ran**
  (`failedBatches`), and products only from batches that succeeded.

So `COMPLETED_WITH_ERRORS` can come with `failedBatches: 0` in both stages: a batch that
dead-lettered and was retried to success before the last batch finished, or an import that failed
after it fanned out. The dashboard shows the status the API gives and the stages from the live
counts; it never derives or "corrects" one from another.

#### On the relay track

`relayTrackOf(stages)` (`src/widgets/pipeline-stages/lib`) turns the four derived stages into what
`RelayTrack` draws; it adds no state of its own.

- **A node** has its stage's state, except a Retrying import, which is between attempts and so
  moves (amber, like its badge). Running is amber and pulses twice, and again whenever its status
  changes, except under reduced motion, where it holds still. Done is green with a check, Failed red
  with a cross, Done with errors half green and half red, Cancelled grey, Waiting a ring, Nothing to
  do and Not started a dashed ring. On the mini track, too small for those marks, the outcome is the
  node's shape: Done a dot, Done with errors a dot split down the middle, Failed a cross, Cancelled a
  square.
- **A segment** carries the work into the stage it ends at: amber while that stage runs, solid once
  it finished, dashed while it waits, and dashed whenever either end had nothing to do or never
  started. Where two segments share a line (the import's, the summary's), the stronger one draws it.
- **Its words:** the full track writes each stage's title and short status (its badge label; for a
  running batch stage "{done} of {total} batches", or "{done} batches so far" while images hand
  batches on). The mini track writes nothing: its name, and the tooltip it shows on hover or
  focus, give each stage's badge label and, for a batch stage, its batches line; for a finished
  pipeline's Summary, what it recorded. The tooltip isn't also its description, so a screen reader
  hears the stages once.

#### Once the summary is the record

A final pipeline's `summary` is shown below the stages, and the stage details leave out what it
already says (`importDetailsScope`, `batchDetailsScope` in `src/widgets/pipeline-stages/lib`):

- **Import**, when it is Done and `summary.import` holds its counts (the job's own result, read
  when the summary was written): only the sample bad rows and **Download error report** stay, and
  the section goes when `summary.import.invalid` is 0 or the job can't be read. A failed or
  cancelled import, or one that succeeded only after its pipeline failed (`summary.import` null),
  keeps everything.
- **A batch stage**, when its live counts are the summary's (no batch unfinished, `total` =
  `batches`, `failed` = `failedBatches`, or no batch and `batches` 0): only why it never started
  and the failed-image-batch note stay, and the section goes without them. A batch retried since
  moves the counts away from the summary, and the stage shows its live details again.
- A stage left alone spans the panel; with nothing left, the panel and its heading go.

### 2. Live behaviour

- **Refetching** ([`realtime.md`](realtime.md) R8, RT-11, PIPE-08): on **any** `job.updated`, every
  cached `getPipeline(id)` that is `RUNNING`, or whose counts hold a `QUEUED` or `RUNNING` job, is
  refetched, batched to about once a second. A final pipeline with nothing unfinished is left
  alone. The import job follows its own events (R1–R7: its status and `progress` are patched into
  `getJob(id)`). A reconnect refetches both.
- **Before the first copy** ([`realtime.md`](realtime.md#what-an-answer-or-a-first-read-can-miss)):
  events that land while the start's answer, the page's first read, or the refetch of a final copy
  (a batch retried after the pipeline finished) is out refresh nothing, so when any of them lands
  unfinished after a job event or a reconnect, the pipeline is read again, up to 3 times while
  events keep overtaking the reads. A failed read is never read again by events.
- **A quiet import (R14).** The import reports progress after every 500 rows. After its last
  batch it writes the error report, reads the file again to plan the batches and fans out, with
  no event for a while (`import-csv.handler.ts:164, 255-275`). When a `RUNNING` import's progress
  (rows read and attempt number) hasn't changed for `IMPORT_QUIET_MS` (10 s), the stage adds
  "Finishing import…" (`role="status"`) under the rows read (`useImportQuiet`). Any change of
  rows read or attempt starts the 10 s again; any other status clears it; an import that hasn't
  reported progress yet never shows it (it is starting, not finishing).
- **AI batches that flap `RUNNING ↔ QUEUED` (R15).** When the AI provider is busy, a running AI
  batch is handed back to `QUEUED` without using up an attempt (`attempts` − 1) and picked up
  again later (`relay-api/src/jobs/engine/job-transition.service.ts:388-399`;
  [`domain.md` §2](../relay/domain.md#2-jobs)). The counts move between `RUNNING` and `QUEUED`;
  done doesn't. The stage reads **Running** whenever any batch is `QUEUED` or `RUNNING`, so its
  badge and bar stay calm: no "retrying" or "stuck" state for the stage.
- **A killed worker (R16).** Its jobs stay `RUNNING` for about 30 s, then another worker picks
  them up (`attempts` + 1, the status unchanged). The stages keep their last counts and read
  Running; there is no "stuck" or timeout UI. A killed import may read "Finishing import…" during
  that wait; its next attempt resumes from its checkpoint and its next progress report clears it.
  The G4 demo rehearses it.
- **A final pipeline whose batch is retried (PIPE-14).** A batch retried after the pipeline
  finished does the work, but the pipeline's status and summary stay as they were
  ([`api.md`](../relay/api.md#get-pipelinesid)). While that batch is `QUEUED` or `RUNNING` the
  pipeline keeps refreshing (R8 checks the counts): its stage's counts and bar move and the stage
  reads Running with "A batch retried after the pipeline finished is still going. The pipeline’s
  status and summary won’t change." The final status badge and the summary don't move. The page
  says so near "Failed batches" too (F4.8).

### 3. Actions

- The import stage holds **Download error report** only
  ([`job-actions.md` §3](job-actions.md#3-download-the-error-report)): no Cancel, Retry or Start
  over. Cancelling the import before it fans out fails the whole pipeline, so it would be a
  pipeline cancel the API doesn't offer (U13, PIPE-13, M9).
- The summary step's Retry (PIPE-11) and each failed batch's Retry (PIPE-09) are the page's
  ([Page workarounds](#page-workarounds-f48)); the widget only holds the page's `summaryAction`.
- The overview's latest pipeline has no actions: the track, the status and a link to the pipeline
  page (F8.1).

## States & transitions

| From                      | Event                                       | To                                                                                 | Side effects                                                 |
| ------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| —                         | `POST /pipelines` answers `202`             | `RUNNING`; Import Waiting, batch stages "Waiting for the import"                   | `getPipeline` upserted; read again if events beat it         |
| Import Waiting            | The import starts and reports rows          | Import Running, "{n} rows read"                                                    | `getJob` patched by events; the pipeline refetched (R8)      |
| Import Running            | No progress for 10 s                        | + "Finishing import…"                                                              | —                                                            |
| Import Running            | It fans out (no event of its own)           | Batch stages Running, or Nothing to do                                             | Seen at the next refetch: the batches' own events trigger it |
| Import Running            | It fans out image batches only              | Images Running; AI enrichment Waiting, "Waiting for images. …"                     | As above                                                     |
| AI enrichment Waiting     | An image batch hands its products on        | AI enrichment Running, "{n} batches done so far", no bar                           | —                                                            |
| AI enrichment Waiting     | The last image batch fails, none handed on  | AI enrichment Not started, "Products from a failed image batch …"                  | —                                                            |
| AI enrichment Running     | The last image batch finishes               | From its counts: "{done} of {total} batches done", with its bar                    | —                                                            |
| Import Running            | It succeeds                                 | Import Done with its counts and report                                             | —                                                            |
| Import Running or Waiting | It fails or is cancelled before fanning out | Import Failed or Cancelled; batch stages Not started; then `FAILED`                | The summary job runs at once                                 |
| Batch stages Running      | The last batch finishes                     | Summary Running, "Writing the summary"                                             | —                                                            |
| Summary Running           | The summary job succeeds                    | Summary Done; `COMPLETED`, `COMPLETED_WITH_ERRORS` or `FAILED`; the summary is set | Refetching stops unless a count is still unfinished          |
| Summary Running           | The summary job dead-letters                | Stays `RUNNING`; "Summary step failed"                                             | Blocks new pipelines until retried (the page's Retry)        |
| Final                     | A batch is retried                          | The stage reads Running with the PIPE-14 note; status unchanged                    | The pipeline refetches while the batch is unfinished         |

## Rules & invariants

- The stages come from `pipeline.jobs` and the import job only. Progress is per batch; there is
  no product-level progress, no list of the pipeline's jobs and no pipeline event (PIPE-13).
- An absent key is never shown as "0 of 0 batches"; a running import shows rows read, never a
  made-up total or percentage.
- "Nothing to do" only once the pipeline's own counts show the import succeeded or the fan-out
  happened, and, for AI enrichment, no image batch failed and none of a `RUNNING` pipeline without
  a `pipeline.finalize` job is `QUEUED` or `RUNNING`.
- **Never:** show AI enrichment as Done, Nothing to do, with a percent or with a bar while the
  pipeline is `RUNNING` without a `pipeline.finalize` job and an image batch is `QUEUED` or
  `RUNNING`: its total is still growing.
- **Never:** say the products of a failed or cancelled image batch were enriched, or that they
  needed nothing.
- **Never:** offer a pipeline cancel, including a Cancel on the import stage (U13, PIPE-13, M9).
- **Never:** derive or correct the pipeline's status from its summary, or the summary from the
  counts.
- **Never:** show the pipeline's status as the Summary stage's: the stage is the step that wrote
  it, Done on every final pipeline, a `FAILED` one included.
- **Never:** show a quiet import, a flapping AI batch or a killed worker's job as stuck, timed out
  or failed (R14–R16).
- **Never:** offer a retry of a `FAILED` pipeline's import as a way to finish it (U13); the page
  offers a new import.
- **Never:** show an AI cost the scan didn't finish, or present a failed-batch table that found
  fewer than the stage's count as complete (M2).
- **Never:** scan for a type's dead letters while its count holds none.

## Failure & edge cases

| Case                                                                                                       | Expected behavior                                                                                                       | User sees                                                                   |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| The import job is still loading                                                                            | The status from the counts; placeholders shaped like the body that status brings                                        | The track's state, and placeholders where the body will be                  |
| The import job failed to load                                                                              | The import stage's status comes from the pipeline's counts                                                              | Its state only: no rows, no samples, no download                            |
| The import job is newer than the pipeline (it succeeded, the refetch is due)                               | Batch stages keep waiting until the pipeline catches up (about a second)                                                | Import Done; "Waiting for the import" briefly                               |
| A script cancels the import before it fans out                                                             | The pipeline turns `FAILED`                                                                                             | Import Cancelled; batch stages Not started; Summary Done; status **Failed** |
| The import fails before the start's answer is handled (an all-bad file, an idle worker)                    | The answer shows, then a read brings `FAILED` ([`realtime.md`](realtime.md) R8)                                         | Running, then "This pipeline failed"                                        |
| The pipeline page's first read fails while other jobs report                                               | The error shows; events don't read it again                                                                             | Its error state, or not found for a `404`                                   |
| A `FAILED` pipeline's import is retried and succeeds                                                       | No batch is written                                                                                                     | Import Done; batch stages still Not started                                 |
| `COMPLETED_WITH_ERRORS` with `failedBatches: 0`                                                            | Status shown as given; stages from the counts                                                                           | Every stage Done; status **Completed with errors**                          |
| A batch failed, then was retried to success after the pipeline finished                                    | Stage from the counts, summary unchanged                                                                                | The stage Done; the summary still counts the failed batch                   |
| The summary job dead-letters                                                                               | The pipeline stays `RUNNING` and blocks new imports                                                                     | "Summary step failed" and the page's Retry                                  |
| The page opens while the import is already quiet                                                           | The 10 s count from when the page first sees the value                                                                  | "Finishing import…" after up to 10 s                                        |
| AI batches handed back while the provider is busy (R15)                                                    | Counts move between `RUNNING` and `QUEUED`                                                                              | AI enrichment stays Running; done doesn't move                              |
| A worker is killed mid-run (R16)                                                                           | Its jobs stay `RUNNING` ~30 s, then resume                                                                              | Stages keep reading Running; no stuck state                                 |
| A batch retried from another tab or a script while this tab holds a final pipeline with nothing unfinished | R8 doesn't fire; the counts catch up at the next reconnect or reload ([`realtime.md`](realtime.md#failure--edge-cases)) | Stale counts until then (a known limit)                                     |
| Every product has an image to make                                                                         | The import writes image batches only; AI batches appear as each image batch finishes                                    | "Waiting for images. …", then "{n} batches done so far"                     |
| The text-only products' AI batches all finish while image batches run                                      | AI enrichment's total is still growing                                                                                  | Running, "{n} batches done so far", never Done at 100 %                     |
| An image batch dead-letters or is cancelled                                                                | It hands nothing on; the pipeline ends `COMPLETED_WITH_ERRORS`; AI enrichment Not started if none came                  | "Products from a failed image batch weren’t enriched."                      |
| A failed image batch is retried while the pipeline's other batches run                                     | It counts as an image batch going, though it hands nothing on                                                           | AI enrichment Running with no bar until it ends                             |
| A failed image batch is retried after the summary job exists (its step failed, say)                        | No AI batch can come any more                                                                                           | AI enrichment keeps its total and state                                     |
| A job status or pipeline status the build doesn't know                                                     | Shown as the API names it, neutral; not counted as running, since the API refuses a start only on `RUNNING`             | The raw status                                                              |
| The error report has expired                                                                               | [`job-actions.md`](job-actions.md)                                                                                      | "The error report has expired (they're kept 7 days)."                       |

## Security & privacy

- The API checks ownership on every call; another account's pipeline is a not-found, as is a
  missing one.
- The error report link follows [`job-actions.md`](job-actions.md#security--privacy).

## Page workarounds (F4.8)

The API holds no ids of a pipeline's batch jobs and can't filter `GET /jobs` or
`GET /jobs/dead-letters` by pipeline (M2). So the page finds a pipeline's failed batches, its
failed summary step and its AI cost by **scanning** the account's lists and keeping the rows whose
`pipelineId` is this pipeline's. Each scan is one of the job entity's infinite queries
(`useDeadLetters`, `useJobs`) whose pages the page asks for itself, one after another, until a
stop condition holds. Each is bounded, and none passes a partial result off as the whole.
`TODO(M2)` marks both hooks: a `pipelineId` filter would replace each scan with one request.

### Failed batches (PIPE-09, U11)

`usePipelineFailedBatches(pipeline, type)` (`src/_pages/pipeline/model`).

- **When:** only for a batch type whose `pipeline.jobs[type].DEAD_LETTERED` is above 0
  (`deadLetteredCount`): `countBatchStage().failed` also counts `CANCELLED` batches, which no
  dead-letter list holds. A type without dead letters mounts no scan and sends nothing. Any
  pipeline status: a `RUNNING` pipeline can hold dead letters too.
- **What:** `GET /jobs/dead-letters?type=<type>&deadLetteredFrom=<pipeline.createdAt>&limit=100`,
  then the same with each `cursor`. Dead letters come oldest dead first and a batch can't die before
  its pipeline started, so the window starts at the pipeline's `createdAt` (the API's own instant,
  `Z` included). Rows whose `pipelineId` matches are kept.
- **Stops** at the first of: the stage's `DEAD_LETTERED` count found; the last page
  (`nextCursor: null`); 5 pages (500 rows of that type: a pipeline has at most 301 AI or 100
  image batches, which leaves room for other failures). A failed request stops it too; its
  **Retry** reloads the loaded pages and the scan goes on.
- **Shown** under "Failed batches", with "Found by scanning recent failures.": one table per type
  (AI enrichment, Images; `DeadLettersTable` without its Pipeline column, since every row is this
  pipeline's), a **Retry** per row, no **Load more**. When the scan stops short of the count:
  "Found {n} of {count} failed batches among the failures the page scanned. Find the rest in
  Failed jobs." (the table's empty state when it found none).
- **Notes** beside them: PIPE-14 "Once a pipeline has finished, retrying a batch updates its
  products, but not the pipeline's status or summary."; PIPE-15 "A retried batch counts against
  your limits: at most 10 AI batches and 50 image batches can be unfinished at once. Over the
  limit, Retry shows the reason; try again when some finish." (the row's toast is the server's
  `error.message`, [`job-actions.md`](job-actions.md)).
- **Live:** the list provides `{Job,'DEAD_LETTERS'}`, so a retry, or a job the socket reports
  joining or leaving the dead letters, refetches its loaded pages inside the batcher's window
  ([`realtime.md`](realtime.md), R5). A count
  that grows resumes the scan from the last loaded page; a count that falls to 0 unmounts it. A
  retried row loses its buttons at once (the answer) and leaves the table at the next refetch.

### The summary step's Retry (PIPE-11)

`SummaryStepRetry`, passed to `PipelineStages` as `summaryAction`.

- **When:** the pipeline is `RUNNING` and `pipeline.jobs['pipeline.finalize'].DEAD_LETTERED` is
  above 0. A final pipeline's summary step has succeeded (it is what set the status), so no Retry
  shows on a final pipeline, a `FAILED` one included (PIPE-07).
- **What:** the same scan with `type=pipeline.finalize`, stopping at 1 found.
- **Shown:** `RetryJobButton` for that job, without a warning. While the scan runs, a placeholder
  ("Looking up the failed summary step…" for screen readers); not found: "The failed summary step
  wasn't found among recent failures. Retry it from Failed jobs."; a failed request: "Couldn't look
  up the failed summary step." with the error and **Retry**.
- **After the retry:** `retryJob` invalidates `{Pipeline,id}`; the refetched counts show the step
  `QUEUED`, so the action unmounts and the stage reads "Writing the summary".

### AI cost (PIPE-10, M10)

`usePipelineAiCost(pipeline)` → `{ costUsd, complete, isScanning, error }`.

- **When:** once the pipeline is final and its counts hold an `ai.enrich` key. Without one it had
  no AI batches: nothing to add up, so no request.
- **What:** `GET /jobs?type=ai.enrich&limit=100` (newest first), then each `cursor`, summing
  `modelUsage.estimatedCostUsd` over the rows whose `pipelineId` matches.
- **Complete** only when a loaded page holds a job created before the pipeline (its batches were
  all created after it, so all are loaded) or the last page is loaded. At most 4 pages (400 rows):
  a pipeline has at most 301 AI batches, and the older job can then sit on the fourth page. A
  store holds at most 5 000 products (Pro, `relay-api/src/billing/plans.ts`); each image batch of
  50 hands on up to 20 + 20 + 10, and the import cuts the rest into batches of 20 across the whole
  file. So 4 951 products with a photo to make and 49 without give 99 × 3 + 1 + 3 = 301; 5 000
  all with photos give 300.
- **Shown** in the summary's AI enrichment card as "AI cost (estimate)", to four decimals
  (`$0.0024`), with no model name (M10); hidden when the sum is 0. Incomplete after 4 pages: **no
  figure** (a partial sum would be a made-up number) and "The AI cost isn't shown: more AI batches
  have run since this pipeline started than the page can add up."; a failed request: "The AI cost
  isn't shown: it couldn't be loaded."
- `costUsd` is `null` until `complete`, so no caller can show a partial sum.

### Limits and cost

- More than 500 dead letters of one type since the pipeline started (later pipelines, the user's
  scripts) can hide some of its batches; the note then sends the user to Failed jobs.
- The counts and the lists are read at different moments, so for about a second a table can hold
  one batch more or fewer than its stage counts.
- 400 or more AI jobs created since the pipeline started (later pipelines, scripts) leave the AI
  cost out. It is the API's own estimate; a retried batch keeps its usage.
- Each page is one GET on that route's 300-a-minute counter. Opening a pipeline costs at most 5
  per batch type with dead letters, 5 for a failed summary step and 4 for the cost; while it is on
  screen, each `{Job,'DEAD_LETTERS'}` invalidation refetches the scans' loaded pages and each
  `{Job,'LIST'}` one the cost's, each in a window that grows with its own pages loaded
  ([`realtime.md` → `windowFor`](realtime.md)).

## Implementation

- **Pages:** the pipeline page (`docs/pages/pipeline.md`, F4.8), the Pipelines list
  (`docs/pages/pipelines.md`, the mini track) and the overview (`docs/pages/overview.md`, F8.1).
- **Code:**
  - `src/_pages/pipeline` — the page: `usePipelineFailedBatches`, `usePipelineAiCost` (model);
    `scanFailedBatches`, `scanAiCost` (lib, the stop rules); the scan limits (config). Route file
    `app/(dashboard)/pipelines/[id]/page.tsx`.
  - `src/widgets/pipeline-stages` — `PipelineStages` (the stage details, `summaryAction`),
    `RelayTrack` (`size: 'full' | 'mini'`) and `RelayTrackSkeleton` (the full track's loading
    shape); `derivePipelineStages`, `relayTrackOf` (lib); `useImportQuiet` (model).
  - From `@/entities/pipeline`: `countBatchStage`, `deadLetteredCount`, `isSummaryStepFailed`
    (the stage's badge and the page's Retry share it), `isPipelineFinal`, `pipelineStatusView`;
    `refreshUnfinishedPipelines` (R8).
  - From `@/entities/job`: `jobStatusView`, `progressView`, `deadLetterReason`,
    `JobProgressBar`, `JobErrorMessage`, `JobResultSummary`.
  - From `@/features/download-error-report`: `DownloadErrorReportButton`.
  - `IMPORT_QUIET_MS` from `@/shared/config`.
- **API:** [`GET /pipelines/:id`](../relay/api.md#get-pipelinesid),
  [`GET /jobs/:id`](../relay/api.md#get-jobsid) for the import;
  [`GET /jobs/dead-letters`](../relay/api.md#get-jobsdead-letters--the-failed-jobs) and
  [`GET /jobs`](../relay/api.md#get-jobs--the-accounts-jobs) for the scans;
  [`POST /jobs/:id/retry`](../relay/api.md#post-jobsidretry--re-drive-one-dead-letter) through
  `RetryJobButton`.

## Open questions

- A `FAILED` pipeline's batch stages read "Not started" ("The import didn’t finish, so no batches
  were handed out."): `screens.md` names no state for them. Confirm the copy.
