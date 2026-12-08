# Pipeline

## Summary

A pipeline is one catalog import followed by its AI and image batches and a summary, shown as
four stages: **Import → AI enrichment ∥ Images → Summary**. The pipeline page (`/pipelines/[id]`)
shows them in full; the overview's current-pipeline card shows them compact. It is complex because
the stages are derived from two sources that update at different times (the pipeline's per-status
counts and the import job), the run moves on its own through hundreds of job events that don't
name their pipeline, its final status is a record that later retries don't change while its counts
do, and the API's gaps (no list of a pipeline's jobs, no cancel, no pipeline event) are patched
with workarounds.

What the API does is in [`domain.md` §4](../relay/domain.md#4-pipelines) and
[`api.md` → `GET /pipelines/:id`](../relay/api.md#get-pipelinesid); this spec says what the
dashboard does about it.

Covers PIPE-01..16, RT-11 and OVER-01 (card reuse) ([`docs/requirements.md`](../requirements.md));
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
  `GET /jobs/{importJobId}` (`useJob`). The overview's card reads the pipeline found by
  `find-current-pipeline` and the import job from its `GET /jobs?type=import.csv` list.
- `PipelineStages` takes that `pipeline` and, optionally, that `importJob`; without the import job
  the import stage reads its status from the pipeline's counts and shows no rows or report.

## Flow

### 1. The stages

`derivePipelineStages(pipeline, importJob?)` (`src/widgets/pipeline-stages/lib`) turns the two
sources into four stages, each with a state, a badge (label and tone) and one line of detail.

**Import** — from the import job (status, `progress.processed`, `result`, `error`); a job whose id
isn't `pipeline.importJobId` is ignored. Without one, the status comes from
`pipeline.jobs['import.csv']`.

| Import job                        | Badge     | Full card shows                                                                                                      | Compact line                             |
| --------------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `QUEUED`                          | Waiting   | —                                                                                                                    | —                                        |
| `QUEUED` after a failed attempt   | Retrying  | "Attempt {n} failed: {message}"                                                                                      | The same                                 |
| `RUNNING`                         | Running   | An indeterminate bar, "{n} rows read" (no total: none exists)                                                        | The same bar and line                    |
| `RUNNING`, no progress for 10 s   | Running   | The bar and rows read, then "Finishing import…" ([§2](#2-live-behaviour))                                            | The same                                 |
| `SUCCEEDED`                       | Done      | Rows read, Imported, Invalid rows; "Sample bad rows" (≤ 10, line + reason); **Download error report** if invalid > 0 | "{imported} imported, {invalid} invalid" |
| `DEAD_LETTERED`                   | Failed    | The reason in plain words, its meaning, the `IMPORT_MOSTLY_INVALID` hint, and `error.message`                        | The hint, else the reason                |
| `CANCELLED`                       | Cancelled | "Stopped at {n} rows read"                                                                                           | The same                                 |
| A cancel requested, not yet final | Stopping… | As `RUNNING`                                                                                                         | As `RUNNING`                             |

**AI enrichment / Images** — from `pipeline.jobs['ai.enrich']` / `['image.process']` through
`countBatchStage` (`@/entities/pipeline`): total = the sum of the counts; done = `SUCCEEDED +
DEAD_LETTERED + CANCELLED`; failed = `DEAD_LETTERED + CANCELLED`; a missing status counts 0. The
bar is `floor(done / total × 100)`: progress is **per batch**, never per product. The line is
"{done} of {total} batches done", plus ", {failed} failed" when any failed ("1 of 1 batch done").

| `jobs[type]`              | Pipeline                             | Import, as the pipeline's counts say                 | Badge            | Line                                                                                      |
| ------------------------- | ------------------------------------ | ---------------------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------- |
| Any `QUEUED` or `RUNNING` | any                                  | —                                                    | Running          | The batches line (+ the PIPE-14 note when the pipeline is final, [§2](#2-live-behaviour)) |
| All final, none failed    | any                                  | —                                                    | Done             | The batches line                                                                          |
| All final, some failed    | any                                  | —                                                    | Done with errors | The batches line                                                                          |
| All final, all failed     | any                                  | —                                                    | Failed           | The batches line                                                                          |
| Absent                    | `COMPLETED`, `COMPLETED_WITH_ERRORS` | —                                                    | Nothing to do    | "No products needed enriching" / "No products needed images"                              |
| Absent                    | `RUNNING`                            | `SUCCEEDED`, or the other batch key is present       | Nothing to do    | As above                                                                                  |
| Absent                    | `FAILED`                             | any (a later retry of the import included)           | Not started      | "The import didn’t finish, so no batches were handed out."                                |
| Absent                    | `RUNNING`                            | `DEAD_LETTERED` or `CANCELLED`, no batch key present | Not started      | As above                                                                                  |
| Absent                    | `RUNNING`                            | `QUEUED` or `RUNNING`, no batch key present          | Waiting          | "Waiting for the import"                                                                  |

**Summary** — from the pipeline's status and `pipeline.jobs['pipeline.finalize']`.

| Pipeline  | `pipeline.finalize` counts | Badge                                                  | Line                                                                                                                                 |
| --------- | -------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Final     | —                          | **Completed** / **Completed with errors** / **Failed** | —                                                                                                                                    |
| `RUNNING` | `DEAD_LETTERED` ≥ 1        | Summary step failed                                    | "The summary step failed. Until it is retried, the pipeline stays running and no new import can start." + the page's Retry (PIPE-11) |
| `RUNNING` | `QUEUED` or `RUNNING`      | Running                                                | "Writing the summary"                                                                                                                |
| `RUNNING` | absent                     | Waiting                                                | —                                                                                                                                    |

The page shows the summary's figures itself (PIPE-06, F4.8); the stage shows only the status.

#### Absent keys

A batch key is absent until the import fans out. The import fans out **while still `RUNNING`**,
as its last step after writing the error report
(`relay-api/src/jobs/handlers/import-csv/import-csv.handler.ts:255-275`), in **one transaction**
that writes every batch and marks the pipeline fanned out, even when it writes none
(`relay-api/src/jobs/engine/job-transition.service.ts:532-603`). So:

- Once either batch key shows, every batch exists, and an absent key had nothing to do, even
  before the import reads Done.
- "Nothing to do" is decided from the **pipeline's own counts**, never from the import job. The
  counts come from one query, so they agree with each other; the import job comes from the socket
  and is often newer. A `SUCCEEDED` import next to a snapshot taken before the fan-out would
  otherwise read "Nothing to do" for the second before the refetch brings the batches. Instead
  the stage keeps "Waiting for the import" until the pipeline catches up.
- A `FAILED` pipeline never fanned out. Retrying its import imports the rows but writes no batch
  (its place in the pipeline is gone: `job-transition.service.ts:548-549`), so its stages stay
  "Not started" even after the import reads Done.

#### Final statuses

| Status                  | The dashboard shows                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `COMPLETED`             | **Completed**                                                                                                            |
| `COMPLETED_WITH_ERRORS` | **Completed with errors**; the page lists the failed batches (F4.8)                                                      |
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

### 2. Live behaviour

- **Refetching** ([`realtime.md`](realtime.md) R8, RT-11, PIPE-08): on **any** `job.updated`, every
  cached `getPipeline(id)` that is `RUNNING`, or whose counts hold a `QUEUED` or `RUNNING` job,
  is refetched, batched to about once a second. A final pipeline with nothing unfinished is left
  alone. The import job follows its own events (R1–R7: its status and `progress` are patched into
  `getJob(id)`). A reconnect refetches both.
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
- The compact card has no actions; it sits beside a link to the pipeline page (F8.1).

## States & transitions

| From                      | Event                                       | To                                                                   | Side effects                                                 |
| ------------------------- | ------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------ |
| —                         | `POST /pipelines` answers `202`             | `RUNNING`; Import Waiting, batch stages "Waiting for the import"     | `startPipeline` upserts `getPipeline`                        |
| Import Waiting            | The import starts and reports rows          | Import Running, "{n} rows read"                                      | `getJob` patched by events; the pipeline refetched (R8)      |
| Import Running            | No progress for 10 s                        | + "Finishing import…"                                                | —                                                            |
| Import Running            | It fans out (no event of its own)           | Batch stages Running, or Nothing to do                               | Seen at the next refetch: the batches' own events trigger it |
| Import Running            | It succeeds                                 | Import Done with its counts and report                               | —                                                            |
| Import Running or Waiting | It fails or is cancelled before fanning out | Import Failed or Cancelled; batch stages Not started; then `FAILED`  | The summary job runs at once                                 |
| Batch stages Running      | The last batch finishes                     | Summary Running, "Writing the summary"                               | —                                                            |
| Summary Running           | The summary job succeeds                    | `COMPLETED`, `COMPLETED_WITH_ERRORS` or `FAILED`; the summary is set | Refetching stops unless a count is still unfinished          |
| Summary Running           | The summary job dead-letters                | Stays `RUNNING`; "Summary step failed"                               | Blocks new pipelines until retried (the page's Retry)        |
| Final                     | A batch is retried                          | The stage reads Running with the PIPE-14 note; status unchanged      | The pipeline refetches while the batch is unfinished         |

## Rules & invariants

- The stages come from `pipeline.jobs` and the import job only. Progress is per batch; there is
  no product-level progress, no list of the pipeline's jobs and no pipeline event (PIPE-13).
- An absent key is never shown as "0 of 0 batches"; a running import shows rows read, never a
  made-up total or percentage.
- "Nothing to do" only once the pipeline's own counts show the import succeeded or the fan-out
  happened.
- **Never:** offer a pipeline cancel, including a Cancel on the import stage (U13, PIPE-13, M9).
- **Never:** derive or correct the pipeline's status from its summary, or the summary from the
  counts.
- **Never:** show a quiet import, a flapping AI batch or a killed worker's job as stuck, timed out
  or failed (R14–R16).
- **Never:** offer a retry of a `FAILED` pipeline's import as a way to finish it (U13); the page
  offers a new import.

## Failure & edge cases

| Case                                                                                                       | Expected behavior                                                                                                       | User sees                                                      |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| The import job isn't loaded (yet), or failed to load                                                       | The import stage's status comes from the pipeline's counts                                                              | The badge only: no rows, no samples, no download               |
| The import job is newer than the pipeline (it succeeded, the refetch is due)                               | Batch stages keep waiting until the pipeline catches up (about a second)                                                | Import Done; "Waiting for the import" briefly                  |
| A script cancels the import before it fans out                                                             | The pipeline turns `FAILED`                                                                                             | Import Cancelled; batch stages Not started; Summary **Failed** |
| A `FAILED` pipeline's import is retried and succeeds                                                       | No batch is written                                                                                                     | Import Done; batch stages still Not started                    |
| `COMPLETED_WITH_ERRORS` with `failedBatches: 0`                                                            | Status shown as given; stages from the counts                                                                           | Every stage Done; Summary **Completed with errors**            |
| A batch failed, then was retried to success after the pipeline finished                                    | Stage from the counts, summary unchanged                                                                                | The stage Done; the summary still counts the failed batch      |
| The summary job dead-letters                                                                               | The pipeline stays `RUNNING` and blocks new imports                                                                     | "Summary step failed" and the page's Retry                     |
| The page opens while the import is already quiet                                                           | The 10 s count from when the page first sees the value                                                                  | "Finishing import…" after up to 10 s                           |
| AI batches handed back while the provider is busy (R15)                                                    | Counts move between `RUNNING` and `QUEUED`                                                                              | AI enrichment stays Running; done doesn't move                 |
| A worker is killed mid-run (R16)                                                                           | Its jobs stay `RUNNING` ~30 s, then resume                                                                              | Stages keep reading Running; no stuck state                    |
| A batch retried from another tab or a script while this tab holds a final pipeline with nothing unfinished | R8 doesn't fire; the counts catch up at the next reconnect or reload ([`realtime.md`](realtime.md#failure--edge-cases)) | Stale counts until then (a known limit)                        |
| A job status or pipeline status the build doesn't know                                                     | Shown as the API names it, neutral                                                                                      | The raw status                                                 |
| The error report has expired                                                                               | [`job-actions.md`](job-actions.md)                                                                                      | "The error report has expired (they're kept 7 days)."          |

## Security & privacy

- The API checks ownership on every call; another account's pipeline is a not-found, as is a
  missing one.
- The error report link follows [`job-actions.md`](job-actions.md#security--privacy).

## Page workarounds (F4.8)

<!-- F4.8 writes this section as built: the failed-batch scan (U11, M2: dead letters from
`createdAt`, `limit=100`, filtered by `pipelineId`, stopping at the stage's count, the last page
or 5 pages), the summary-step retry lookup (PIPE-11), the AI cost scan (PIPE-10: final only,
at most 3 pages, no figure when it can't reach the pipeline's start), and their limits. -->

_To be written by F4.8 (pipeline page)._

## Implementation

- **Pages:** the pipeline page (`docs/pages/pipeline.md`, F4.8) and the overview
  (`docs/pages/overview.md`, F8.1).
- **Code:**
  - `src/widgets/pipeline-stages` — `PipelineStages` (`variant: 'full' | 'compact'`,
    `summaryAction`); `derivePipelineStages` (lib); `useImportQuiet` (model).
  - From `@/entities/pipeline`: `countBatchStage`, `isPipelineFinal`, `pipelineStatusView`;
    `refreshUnfinishedPipelines` (R8).
  - From `@/entities/job`: `jobStatusView`, `progressView`, `deadLetterReason`,
    `JobProgressBar`, `JobErrorMessage`, `JobResultSummary`.
  - From `@/features/download-error-report`: `DownloadErrorReportButton`.
  - `IMPORT_QUIET_MS` from `@/shared/config`.
- **API:** [`GET /pipelines/:id`](../relay/api.md#get-pipelinesid),
  [`GET /jobs/:id`](../relay/api.md#get-jobsid) for the import.

## Open questions

- A `FAILED` pipeline's batch stages read "Not started" ("The import didn’t finish, so no batches
  were handed out."): `screens.md` names no state for them. Confirm the copy.
