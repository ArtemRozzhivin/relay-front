---
routes:
  - /jobs/[id]
page: job-details
status: real
---

# Job details

## Purpose

Shows one job in full, so its owner can see what it was asked to do, how far it got, what it
produced or why it failed, and act on it: stop it, send it back to work, or download an import's
bad rows.

## Access

Signed-in users only. A job opens only for the account that owns it, however it was started:
imports and their pipeline steps, and jobs sent with the account's API keys. Another account's
job shows exactly like a job that doesn't exist. A signed-out visitor is sent to Sign in and
comes back to this job after signing in.

## User flows

### Look at a job

- **Starts from:** a row of the Jobs or Failed jobs list, a link to the job, or its address.
- **Goal:** see one job in full.
- **Steps:** read the page; **Jobs** in the trail at the top goes back to the list.
- **Result:** —
- **Next:** act on the job, open its pipeline, or go back to the list.
- **Blocked when:** the job doesn't exist, isn't the account's, or the address isn't a job's
  (see States & messages).

### Follow a job live

- **Starts from:** the page, while the job waits or runs.
- **Goal:** watch it move without reloading.
- **Steps:** keep the page open.
- **Result:** the status, attempts, progress, error and result change in place as Relay reports
  them. About a second after the job starts, the page reads it once more and "Latest start"
  appears; about a second after it ends, once more, and "Finished" and "Took" appear.
- **Next:** —
- **Blocked when:** —

### Stop a job

- **Starts from:** **Cancel**, shown while the job waits or runs.
- **Goal:** stop work that is no longer wanted.
- **Steps:** press **Cancel**. It is sent at once, without a question.
- **Result:** "Job cancelled." when it hadn't started. A running job stops at its next safe point:
  **Stopping…** shows (the button, and the status) with "Stopping at the next safe point.", then
  **Cancelled**. A step that can't stop midway (AI enrichment, a charge, a one-step mock job) shows
  "This step can't stop midway, so it will finish first." and ends **Done**. A charge that has
  already gone through: "The charge has already gone through, so this job will finish instead of
  stopping."
- **Next:** —
- **Blocked when:** the job has finished, a stop was already asked, a charge has gone through, the
  job is a pipeline's Summary step, or the job is the import of a pipeline (stopping it before its
  batches are handed out would fail the whole pipeline, and there is no way to stop a pipeline).

### Send a failed job back to work

- **Starts from:** **Retry** (and **Start over**, for an import), shown when the job failed.
- **Goal:** run it again.
- **Steps:** press **Retry** to carry on where the job stopped, or **Start over** to read an import
  again from its first row. For an import of a pipeline, the page first checks that pipeline, so
  the buttons show a moment later, and a dialog may ask first ("Retry this job?" or "Start this
  import over?"):
  - the pipeline failed: "This import's pipeline failed, so retrying saves the products but starts
    no batches. Start a new import instead."
  - the pipeline is still being finished, or couldn't be checked: "If this import's pipeline
    failed, retrying saves the products but starts no batches. Start a new import instead."
  - the pipeline finished, with or without errors: no dialog.

  **Start a new import** opens New import; **Back** sends nothing; **Retry anyway** or **Start over
  anyway** goes ahead.

- **Result:** "Queued to run again." or "Queued to start over from the first row." (for an AI or
  image batch of a pipeline, also "If its pipeline has already finished, the products update but
  the pipeline's status and summary stay as they are."). The job shows **Waiting**, its attempts
  start again from 0 and its error goes; the AI cost it had is kept. Focus stays on the button
  while it reads **Retrying…** (closing the dialog gives it back), then moves to the nearest
  control once the buttons go.
- **Next:** follow it live.
- **Blocked when:** see the retry messages under States & messages.

### Download an import's bad rows

- **Starts from:** **Download error report**, shown for an import that is Done and has invalid
  rows.
- **Goal:** get the rows Relay refused, with why.
- **Steps:** press **Download error report**. It reads **Preparing download…** until the file
  starts downloading.
- **Result:** the browser saves `import-errors.csv`; the page stays.
- **Next:** fix the rows and import them again.
- **Blocked when:** the report has expired (see States & messages).

### Open the job's pipeline

- **Starts from:** **View pipeline** under Details (and in the result of a Summary step).
- **Goal:** see the whole catalog run this job belongs to.
- **Steps:** click the link.
- **Result:** the pipeline's page opens.
- **Next:** —
- **Blocked when:** the job doesn't belong to a pipeline (no link shows).

## What's on the page

The trail "Jobs / Job" at the top, then the job's type as the title with its status beside it and,
on the right, the actions the job allows (**Cancel**, **Retry**, **Start over**, **Download error
report**). Nothing else shares that row, so progress arriving never moves a button.

Under it, two columns (one above the other on a narrow screen). The wide one holds, in order:
**What went wrong** for a failed job; **Progress** while the job waits or runs, with its bar and
message ("Waiting for the first report…" before the first), and "Attempt {n} failed: …" while a
retry is coming; **Result** once it is Done, its
counts as large figures; and **Input**, what it was asked to do. The narrow one, **Details**, lists
the attempts, the times, how far a failed or cancelled job got (or a Done one whose Result
counts nothing), the AI cost and tokens when there
are any, the pipeline link and the Reference, one per line.

The browser tab reads "Job details · Relay".

## Fields, filters & statuses

| Name               | Type   | Required    | Rules / meaning                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------ | ------ | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Title              | Status | Always      | The job's type: Mock job, Charge, Import, Images, AI enrichment or Summary. A type this version of the dashboard doesn't know shows as Relay names it, with no Input section                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Status             | Status | Always      | Waiting · Retrying · Running · Stopping…, when a stop was asked and the job hasn't stopped yet · Done · Failed · Cancelled. A status this version of the dashboard doesn't know shows as Relay names it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Progress           | Status | Conditional | While the job waits or runs, in the **Progress** section: "{done} of {total}" with an amber bar; without a total, "{n} rows read" for an import (the file's length is unknown) or "{n} processed", with a moving bar; the job's own progress message under it. For a job whose type reports progress (import, AI enrichment, images, Mock), the section is there from the moment it waits, reading "Waiting for the first report…" until the first report replaces it in place. Once a job has failed or been cancelled, a **Progress** line in Details with no bar: "Stopped at …". Once Done, a Details line only when the Result counts nothing (a Mock job, the pipeline summary, a type this version doesn't know); an import's, an AI batch's or an image batch's Result already counts what it got through. A finished job that never reported shows none |
| What went wrong    | Status | Conditional | Retrying: "Attempt {n} failed: {reason}", in the Progress section. Failed: a **What went wrong** section with the reason in plain words (**Can't be fixed by retrying**, **Gave up after retries**, **Workers lost it**), what it means, "Most of the first rows are invalid: this is probably the wrong file." for an import that was mostly bad rows, then Relay's own message as it is. A reason this version doesn't know: "Something went wrong. Reference: {reference}". Nothing for a cancelled job                                                                                                                                                                                                                                                                                                                                                       |
| Attempts           | Field  | Always      | "{n} of {max}". Never more than the maximum                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Created            | Field  | Always      | Date and time, in the computer's time zone                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Latest start       | Field  | Conditional | When the latest attempt started (not the first). Absent until the job has started                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Finished           | Field  | Conditional | When the job ended. Only once it is Done, Failed or Cancelled                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Took               | Field  | Conditional | Finished minus Latest start: the last attempt only ("3.5 s", "2 min 5 s"). Absent for a job that ended without starting                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| AI cost (estimate) | Field  | Conditional | In US dollars, at list price, with two to four decimals ("$0.0012", "$1.50"; a cost under $0.00005 shows as "$0.00"). Only when it isn't zero. It may not be what anyone pays: when the server uses its built-in test model, the figure is nominal. Kept when the job is retried                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| AI tokens          | Field  | Conditional | "{in} in, {out} out". Only when not zero                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Pipeline           | Field  | Conditional | **View pipeline**, a link to the pipeline the job belongs to                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Reference          | Field  | Always      | The id of the request that made the job, with a copy button. Give it to support when something looks wrong                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Result             | Field  | Conditional | Only once the job is Done, its counts as large figures (failed and invalid rows in red above 0). Import: rows read, imported, invalid rows, and up to 10 sample bad rows (line numbers count the header as line 1). AI enrichment: requested, enriched, failed, superseded, already done, SKUs not found. Images: requested, processed, failed, superseded, already done, without image, SKUs not found. Mock job: slept. Charge: charged (in cents), charge reference, and "Deduplicated: …" when a retry found the payment already made. Summary: a link to the pipeline                                                                                                                                                                                                                                                                                       |
| Input              | Field  | Always      | Mock job: steps, duration, failure rate. Charge: amount (in cents), charge reference, delay. Import: the file key. Images and AI enrichment: the SKUs. Summary: the pipeline's id                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

## States & messages

| State              | When                                                                                        | What the user sees                                                                                                                                                                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading            | the page opens, or **Retry** reads a job that isn't shown yet                               | placeholders in the shape of the page; screen readers hear "Loading job…"                                                                                                                                                                                           |
| Not found          | the job doesn't exist or isn't the account's, or the address doesn't hold a job id          | "Job not found" — "This job doesn't exist, or isn't yours." No **Retry**. For an address that can't be a job's, Relay isn't even asked                                                                                                                              |
| Not found          | the job on screen is read again and Relay says it doesn't exist (another account signed in) | the same not-found message replaces the job                                                                                                                                                                                                                         |
| Error              | Relay answers with an unexpected error                                                      | "Something went wrong. Please try again.", then "Reference: {reference}" with a copy button, and **Retry**                                                                                                                                                          |
| Error              | too many requests                                                                           | "Too many requests — try again in {N} s." ("… in {M} min." for 2 minutes or more), counting down, the reference, and **Retry**, which can't be pressed until the wait ends; then, or when no wait is given, "Too many requests — try again shortly." with **Retry** |
| Error              | Relay is unavailable, or doesn't answer at all                                              | "Can't reach Relay. Check your connection." and **Retry** (with the reference when Relay answered)                                                                                                                                                                  |
| Error over the job | the job is on screen and reading it again fails                                             | the error, its reference and **Retry** above the job, which stays as it was last read                                                                                                                                                                               |
| Busy               | an action's request runs                                                                    | **Stopping…**, **Retrying…**, **Starting over…** or **Preparing download…**, also read out; the button keeps focus but can't be pressed again                                                                                                                       |
| Success            | the job is stopped, or queued again                                                         | "Job cancelled.", "Stopping at the next safe point.", "This step can't stop midway, so it will finish first.", "Queued to run again." or "Queued to start over from the first row."                                                                                 |
| Error              | the job finished before the stop arrived                                                    | "This job has already finished."; the buttons go once the job is read again                                                                                                                                                                                         |
| Error              | the job was already retried elsewhere                                                       | "Only failed jobs can be retried."; the buttons go once the job is read again                                                                                                                                                                                       |
| Error              | the account already has the most unfinished jobs of that type                               | Relay's own message, e.g. "At most 3 CSV import jobs can be unfinished at once; …"; the buttons stay                                                                                                                                                                |
| Error              | an action is used too often                                                                 | "Too many requests — try again in {N} s."; that action can't be pressed until then                                                                                                                                                                                  |
| Error              | an action gets no answer                                                                    | "Can't reach Relay. Check your connection."; the button is as before                                                                                                                                                                                                |
| Expired            | the error report is older than 7 days                                                       | "The error report has expired (they're kept 7 days)." in place of the button                                                                                                                                                                                        |

**Retry** in an error reads the job again. The page's sections are announced to screen readers as
"What went wrong", "Progress", "Result", "Input" and "Details". A status change while the page is open is read out once, politely
("Job status: Done"); progress updates aren't. When **Cancel**, **Retry**, **Start over** or
**Download error report** goes away while it has the keyboard focus, focus moves to the nearest
control still on the page.

## Known limitations

- No attempts history and no log: Relay keeps only the number of attempts, the latest error, and
  the latest start and finish. "Took" is the last attempt's time, not the whole job's.
- Relay's live news about a job doesn't carry its times, so they follow the status by about a
  second: the page reads the job once more after each start, end or retry from elsewhere.
- The AI cost is an estimate at list price, and the page can't say which AI model did the work.
- A job can't be stopped while it is the import of a pipeline: there is no way to stop a pipeline,
  and stopping its import early would fail the whole pipeline.
- Neither **Cancel** nor **Start over** asks for confirmation, except the pipeline warning above,
  which screen readers hear as the dialog's description.

## For developers

- **Code:** `src/_pages/job-details` — `JobDetailsPage` (`ui/job-details.tsx`) checks the id with
  `isUuid` and reads `useJob(id | null)`; `JobDetailsView` composes the job entity's
  `JobStatusBadge` (`showDetail={false}`: the attempt line shows in the Progress section instead),
  `JobStatusAnnouncer`, `JobProgressBar`, `JobErrorMessage`, `JobResultSummary`
  (`factsAs="figures"`) and `JobPayloadView`, with the page's Details list
  (`ui/job-facts.tsx`, `FactList layout="rows"`). Where progress shows is `progressPlacement`
  (`lib/`): the Progress section, a Details line, or nowhere; `JobActions` composes `CancelJobButton`, `RetryJobButton` and
  `DownloadErrorReportButton`. `SectionCard` and `DateTime` come from `@/shared/ui`. Route file `app/(dashboard)/jobs/[id]/page.tsx` (awaits `params`).
- **Data:** `useJob` → `getJob`, `GET /jobs/:id`, providing `{Job,id}`, read each time the page
  opens (`refetchOnMountOrArgChange`): a copy that an action's answer wrote can lack the times only
  a read brings, and the answer reads them only for a view already on screen. For a dead-lettered
  `import.csv` with a `pipelineId` only, `useImportRetryWarning` (`model/`) reads `useGetPipeline`
  → `GET /pipelines/:id` (`{Pipeline,id}`): `FAILED` → the warning, `RUNNING`, an unknown status or
  a failed read → the conditional one, `COMPLETED`/`COMPLETED_WITH_ERRORS` → none. Writes come from
  the features: `cancelJob`, `retryJob` (they upsert `getJob` with the answer, or with a newer
  socket event that landed before it:
  [`realtime.md`](../specs/realtime.md#an-event-before-the-answer)) and `getErrorReport`.
- **Live:** no socket code here. The realtime connection
  (`src/app/providers/realtime/realtime-connection.ts`) runs `applyJobEvent`, which patches
  `getJob` (status, attempts, result, error, progress, cancel request) and, when the event moves
  the job's times (an attempt starts, the job ends, a final job is retried or ends again), or lands
  while the page's first read is out, returns `{Job,id}` so the mounted query reads it once more, a
  batch window later, for `startedAt`, `finishedAt` and `modelUsage`. Progress events read nothing.
  A read that an event overtakes keeps the event's status (`getJob`'s `merge`); if that leaves a
  status without its times, one more read follows (`readMissingTimes`). A reconnect refetches it
  too. Rules:
  [`docs/specs/realtime.md`](../specs/realtime.md).
- **Spec:** [`docs/specs/job-actions.md`](../specs/job-actions.md) (Cancel, Retry, Start over, the
  warning, the error report, and this page's two rules).
- **Gotchas:**
  - Check `error` before `job`: RTK keeps the last answer in `currentData` when a refetch fails,
    so a `404` arriving for a shown job would otherwise leave it on screen.
  - `RetryJobButton` isn't mounted until the pipeline has answered (or failed), so its warning is
    never missing on a first click; nothing else on the page waits for the pipeline.
  - The `header` holds only `PageHeader` (title, status, actions), so progress below it can't
    shift **Cancel** under a pointer. The Progress section mounts while the job waits, for the
    types that report progress (`reportsProgress`), with a placeholder line as tall as the bar's
    row, so the first report doesn't push Input and Details down.
  - "Finished" and "Took" show only for a final status: an event doesn't touch `finishedAt`, so a
    job retried elsewhere still holds its old one until the read that follows the retry.
  - The id goes through `isUuid` (the API's own `z.uuid()` check), so a bad address sends no
    request. An upper-case id redirects to the lower-case address: Relay matches either case but
    answers and sends events with the lower-case id, which is the cache key.
