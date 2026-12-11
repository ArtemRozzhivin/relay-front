# Job actions

## Summary

The actions a person takes on one job: **Cancel**, **Retry**, **Start over** (imports only) and
**Download error report** (imports with bad rows). Cancel and Retry can't be undone: a cancelled
job is final for good, a retry wipes the job's error, result and progress, and Start over throws
away an import's saved place. They are also racy: the job moves on its own while the screen shows
it, another tab or an API-key script can act on it first, and the socket's news can arrive before
or after the action's answer.

What the API does is in [`api.md` §3](../relay/api.md#3-jobs) and
[`domain.md` §2](../relay/domain.md#2-jobs); this spec says what the dashboard does about it.

Covers JOB-06..12, JOB-18 (copy), JOB-19 (the warning's mechanism) and X-STATE-04
([`docs/requirements.md`](../requirements.md)); SPEC-02.

## Actors & permissions

- **Signed-in user** — may act on their own jobs only. Another account's job answers
  `404 JOB_NOT_FOUND`, exactly like a job that doesn't exist, so nothing reveals that it does.
  Roles make no difference here.
- **Another tab, or the user's own script with an API key** — may cancel or retry the same job
  first. This tab learns it from the socket ([`realtime.md`](realtime.md)), or from a `409` when it
  acts on what it last saw.
- **The worker** — finishes, fails or stops the job whenever it gets there; a cancel only asks
  ([`domain.md` §2 → Cancelling](../relay/domain.md#cancelling)).

## Preconditions

- Signed in ([`session.md`](session.md)); a `401` is the base query's to handle.
- The job is on screen, read from `GET /jobs/:id` (job details) or a list row (failed jobs, a
  pipeline's failed batches and its summary step). Each button takes that `Job` and decides from it alone whether it
  shows.

## Flow

### 1. Cancel

`CancelJobButton` shows **Cancel** when the job is `QUEUED` or `RUNNING`, no cancel was requested,
its effect isn't committed and it isn't a `pipeline.finalize` (`canCancel`). While a cancel is
requested and the job isn't final, it shows **Stopping…**, `aria-disabled`, in Cancel's place
(`isStopping`); a job whose effect is committed shows neither.

**A pipeline's import has no Cancel** (U13). Cancelling it before it hands out its batches fails
the whole pipeline ([`domain.md` §4](../relay/domain.md#4-pipelines)), and there is no pipeline
cancel to offer instead. The button would allow it, so this is a page rule: job details doesn't
render `CancelJobButton` for an `import.csv` with a `pipelineId`, and the pipeline page doesn't
offer it on its import stage. The status badge still shows **Stopping…** if a cancel was asked
elsewhere (another tab, a script).

1. The user clicks **Cancel**. The button turns **Stopping…**, `aria-disabled` and `aria-busy`,
   until the answer, and a status region next to it reads "Stopping…" out. A second click in the
   meantime sends nothing.
2. `POST /jobs/:id/cancel`, no body, no `Idempotency-Key`.
3. `202` with the job as it now stands. That answer is the job from now on: the entity writes it
   into `getJob(id)`, unless the cached copy or an event that came before it is newer, and reads
   the job once when the socket reconnected meanwhile and the job is unfinished, or when a read of
   it was already out, which could otherwise replace the answer
   ([`realtime.md`](realtime.md#an-event-before-the-answer)), and the button shows the newest of the
   job it was given, the answer and any refetch (by `updatedAt`), so a list row whose own data is
   older still updates at once.
4. The copy depends on the answer:

| Answer                                                                                                       | What happens next                                                                | Button                      | User sees (toast)                                                                   |
| ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------- |
| `CANCELLED`                                                                                                  | It hadn't started (or was already cancelled: the API answers that as a success)  | Gone                        | "Job cancelled."                                                                    |
| `RUNNING`, `cancelRequested`, a type with a safe point (`import.csv`, `image.process`, a `MOCK` of 2+ steps) | It stops at the next safe point and ends `CANCELLED`                             | **Stopping…** until it ends | "Stopping at the next safe point."                                                  |
| `RUNNING`, `cancelRequested`, no safe point (`ai.enrich`, `CHARGE`, a one-step `MOCK`)                       | It runs to the end and ends `SUCCEEDED` (or fails): **Stopping…**, then **Done** | **Stopping…** until it ends | "This step can't stop midway, so it will finish first."                             |
| `QUEUED`, `cancelRequested`, `effectCommitted` (a `CHARGE` whose payment went through)                       | Only its handler may finish it, as a success                                     | Gone                        | "The charge has already gone through, so this job will finish instead of stopping." |
| `QUEUED`, `cancelRequested`, not committed (a worker took it between the API's two writes)                   | It is cancelled before it runs again, or stops at a safe point                   | **Stopping…**               | "Stopping at the next safe point."                                                  |
| `SUCCEEDED` or `DEAD_LETTERED` (it finished between the API's two writes)                                    | Nothing                                                                          | Gone                        | "This job has already finished."                                                    |

"Job cancelled." is a success toast; the others are information toasts. The status badge says the
same in its own words (**Stopping…**, **Cancelled**, **Done**).

### 2. Retry and Start over

`RetryJobButton` shows only for a `DEAD_LETTERED` job (`canRetry`): **Retry**, plus a secondary
(outline) **Start over** when the job is an `import.csv` (`canStartOver`).

1. The user clicks **Retry** or **Start over**.
   - Without a `warning`, the request goes at once.
   - With a `warning`, a dialog opens first: title "Retry this job?" or "Start this import over?",
     the warning as its description (`aria-describedby`, so a screen reader reads it with the
     title), and **Back** / **Retry anyway** (or **Start over anyway**). Nothing is sent until the
     user confirms; **Back**, Escape or the close button send nothing.
2. Both buttons are `aria-disabled` until the answer, and the clicked one reads **Retrying…** or
   **Starting over…** (`aria-busy`), which a status region next to them reads out. A second click
   in the meantime sends nothing.
3. `POST /jobs/:id/retry` to resume where the job stopped, or `POST /jobs/:id/retry?from=start` to
   start an import over from its first row. No body, no `Idempotency-Key`.
4. `202` with the job back in `QUEUED`: `attempts: 0`, no error, result, progress, `startedAt` or
   `finishedAt`, `cancelRequested: false`, `modelUsage` kept. That answer is the job from now on
   (as for Cancel), so both buttons go at once, even in a list row that refetches later.
5. A success toast: "Queued to run again." or "Queued to start over from the first row." For an
   AI or image batch of a pipeline it adds: "If its pipeline has already finished, the products
   update but the pipeline's status and summary stay as they are." (`FINISHED_PIPELINE_BATCH_NOTE`;
   the retry hook adds it from the answer, so no page passes it.)

**The warning.** The button doesn't know about pipelines; the page passes `warning` when retrying
can't do what the user expects. A retried import of a `FAILED` pipeline saves the products but
starts no batches ([`domain.md` §4](../relay/domain.md#4-pipelines)), so the page warns and points
to a new import. The warning applies to Retry and Start over alike: both are retries of the same
import. A list row (the failed-jobs page) can't tell a `FAILED` pipeline from one that finished with
errors, so it passes a conditional warning for every `import.csv` with a `pipelineId`.

Job details reads the pipeline (`GET /pipelines/:id`) for a `DEAD_LETTERED` `import.csv` with a
`pipelineId`, and for no other job. It doesn't mount `RetryJobButton` until that read has answered
or failed, so a first click never goes out without the warning it should have carried. Then:

| The pipeline                                                                                          | Warning                                                                                                                                 |
| ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `FAILED`                                                                                              | "This import's pipeline failed, so retrying saves the products but starts no batches. Start a new import instead."                      |
| `RUNNING` (its summary step hasn't decided yet), a status this build doesn't know, or the read failed | The conditional one: "If this import's pipeline failed, retrying saves the products but starts no batches. Start a new import instead." |
| `COMPLETED` or `COMPLETED_WITH_ERRORS`                                                                | None: the import fanned out                                                                                                             |

"Start a new import" links to New import. A `RUNNING` pipeline is refetched on every job event
([`realtime.md`](realtime.md) R8), so the warning firms up once the pipeline finishes.

### 3. Download the error report

`DownloadErrorReportButton` shows only for a `SUCCEEDED` `import.csv` whose result has
`invalid > 0` (`canDownloadErrorReport`). An import dead-lettered as `IMPORT_MOSTLY_INVALID` has
no report, so it has no button.

1. The user clicks **Download error report**. The button reads **Preparing download…**,
   `aria-disabled` and `aria-busy`, until the answer, and the button's status region reads it out.
   A second click in the meantime sends nothing.
2. `GET /jobs/:id/error-report` — on **every** click. The link lasts 5 minutes, so none is kept for
   the next click.
3. `200 { url, expiresAt }` → `window.location.assign(url)`. S3 answers with the file
   (`import-errors.csv`) as a download, so the page stays where it is. The file is never
   `fetch()`ed ([`integration.md` §4](../relay/integration.md#4-downloads-and-images)). A link
   that isn't `https:` is not followed, except on a local stack (see Security & privacy).
4. `404 ERROR_REPORT_NOT_FOUND` → the button is replaced by "The error report has expired
   (they're kept 7 days)." (a status message, no toast). Reports are deleted after 7 days.

## States & transitions

The job's own statuses and moves are in [`domain.md` §2](../relay/domain.md#2-jobs). The buttons:

| From                | Event                                   | To                                                                                                        | Side effects                                                                                        |
| ------------------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Cancel              | Click                                   | Stopping… (busy)                                                                                          | `POST /jobs/:id/cancel`                                                                             |
| Stopping… (busy)    | `202` (any answer above)                | Per the answer table                                                                                      | Toast; `getJob(id)` takes the answer; `{Job,'LIST'}` and `{Pipeline,pipelineId}` refetch if mounted |
| Stopping… (busy)    | `409 JOB_ALREADY_FINISHED`              | Cancel, then gone once the refetch answers                                                                | Toast; one `GET /jobs/:id`                                                                          |
| Stopping… (busy)    | `404 JOB_NOT_FOUND`                     | Cancel; the refetch answers `404` too, so job details shows its not-found state                           | Toast; one `GET /jobs/:id`                                                                          |
| Stopping… (busy)    | `409 JOB_NOT_CANCELLABLE`               | Cancel                                                                                                    | Toast                                                                                               |
| Stopping… (busy)    | `429 TOO_MANY_REQUESTS`                 | Cancel, aria-disabled for `Retry-After`                                                                   | Toast with the wait                                                                                 |
| Stopping…           | The job turns final (socket or refetch) | Gone                                                                                                      | —                                                                                                   |
| Retry / Start over  | Click, no warning                       | Retrying… / Starting over… (busy)                                                                         | `POST /jobs/:id/retry[?from=start]`                                                                 |
| Retry / Start over  | Click, with a warning                   | Dialog open                                                                                               | —                                                                                                   |
| Dialog open         | Back, Escape, close                     | Retry / Start over                                                                                        | —                                                                                                   |
| Dialog open         | Retry anyway / Start over anyway        | Retrying… / Starting over… (busy)                                                                         | `POST /jobs/:id/retry[?from=start]`                                                                 |
| Retrying… (busy)    | `202`                                   | Gone                                                                                                      | Toast; `getJob(id)` takes the answer; lists and the pipeline refetch if mounted                     |
| Retrying… (busy)    | `409 JOB_NOT_DEAD_LETTERED`             | Retry, then gone once the refetch answers                                                                 | Toast; one `GET /jobs/:id`                                                                          |
| Retrying… (busy)    | `404 JOB_NOT_FOUND`                     | Retry; the refetch answers `404` too, so job details shows its not-found state and a list row keeps Retry | Toast; one `GET /jobs/:id`                                                                          |
| Retrying… (busy)    | `429 TOO_MANY_UNFINISHED_JOBS`          | Retry                                                                                                     | Toast with the server's message                                                                     |
| Retrying… (busy)    | `429 TOO_MANY_REQUESTS`                 | Retry and Start over, aria-disabled for `Retry-After`                                                     | Toast with the wait                                                                                 |
| Download            | Click                                   | Preparing download… (busy)                                                                                | `GET /jobs/:id/error-report`                                                                        |
| Preparing download… | `200`                                   | Download                                                                                                  | `window.location.assign(url)`                                                                       |
| Preparing download… | `404 ERROR_REPORT_NOT_FOUND`            | The expiry message                                                                                        | —                                                                                                   |
| Preparing download… | `429 TOO_MANY_REQUESTS`                 | Download, aria-disabled for `Retry-After`                                                                 | Toast with the wait                                                                                 |

Any other failure (a `5xx`, no answer at all) leaves the button as it was before the click, with
the toast below.

## Rules & invariants

- **Use the answer.** A `202` returns the job; it is shown at once and written into `getJob(id)`
  (the entity does that, [`realtime.md` → Tag contract](realtime.md#tag-contract)). Of the copies a
  button holds (the job it was given, the answer, a refetch) the newest by `updatedAt` wins, so an
  answer never undoes a newer socket event and a stale list row never undoes the answer.
- **Invalidate on success only.** A refused cancel or retry refetches no list; the feature itself
  refetches the one job when the refusal says the screen is stale: `409 JOB_ALREADY_FINISHED`,
  `409 JOB_NOT_DEAD_LETTERED`, `404 JOB_NOT_FOUND`. It subscribes to `getJob(id)` only then (a
  table of rows must not send one `GET /jobs/:id` each on mount: they share one rate limit) and
  forces the request even when the page already holds the job, unless a read of it is already out
  (the subscription's own first read, on a list row): that read is the refetch, and RTK would
  count a skipped one as a read that ended ([`realtime.md`](realtime.md) R6).
- **Caps are not timers.** `429 TOO_MANY_UNFINISHED_JOBS` shows the server's `error.message`
  (it names the type and its cap); the buttons stay enabled and nothing is sent again by itself. A
  place frees when a job of that type finishes.
- **A rate limit waits for the user.** `429 TOO_MANY_REQUESTS` shows "Too many requests — try again
  in {n} s." ("{n} min" from 2 minutes) and blocks (`aria-disabled`) the action that hit it until
  `Retry-After` has passed; nothing is sent again by itself
  ([`api.md` → Rate limits](../relay/api.md#rate-limits-and-429)).
- One click, one request: each action ignores clicks while its request runs, before the busy
  state has even rendered, and while a `429` wait runs.
- **Focus stays on the button.** Busy or waiting, a button is `aria-disabled`, never `disabled`:
  a disabled button drops keyboard focus to the page's body, and the retry dialog would then have
  nothing to give focus back to. A focused button's new name isn't reliably read out, so the busy
  label is also read from a status region mounted with the button.
- **Never:** offer Cancel on a `pipeline.finalize`, on a final job (`SUCCEEDED`, `DEAD_LETTERED`,
  `CANCELLED`) or on a job whose effect is committed.
- **Never:** offer Cancel on an `import.csv` that belongs to a pipeline (a page rule, above).
- **Never:** show job details' Retry for a pipeline's dead import before its pipeline has answered.
- **Never:** offer Retry on a job that isn't `DEAD_LETTERED`, or Start over on anything but a
  dead-lettered `import.csv`.
- **Never:** send a cancel or a retry twice from one double click.
- **Never:** send a retry the page warned about before the user confirms it.
- **Never:** reuse an error-report link, or `fetch()` the report itself.
- **Never:** retry a cap or a rate limit on a timer.
- **Never:** send `Idempotency-Key` on a cancel or a retry.

## Failure & edge cases

| Case                                                                            | Expected behavior                                                                                                                                                     | User sees                                                                           |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Double click on Cancel, Retry, Start over, a dialog's confirm, or Download      | The first click sends; the rest are ignored until the answer                                                                                                          | One busy button                                                                     |
| The job finished meanwhile (another tab, a script, a missed event); then Cancel | `409 JOB_ALREADY_FINISHED` → one `GET /jobs/:id`; the button goes when it answers                                                                                     | "This job has already finished."                                                    |
| The job was retried meanwhile; then Retry                                       | `409 JOB_NOT_DEAD_LETTERED` → one `GET /jobs/:id`; the buttons go when it answers                                                                                     | "Only failed jobs can be retried."                                                  |
| Cancel on a `pipeline.finalize` (hidden, so only through a stale screen)        | `409 JOB_NOT_CANCELLABLE`; nothing refetched                                                                                                                          | "This step can't be cancelled."                                                     |
| The job is gone, or isn't the account's                                         | `404 JOB_NOT_FOUND` → one `GET /jobs/:id`, which answers `404` too, so the job page shows its not-found state; a list row keeps its Retry, which gets the same answer | "This job doesn't exist, or isn't yours."                                           |
| Retrying when the type is at its cap                                            | `429 TOO_MANY_UNFINISHED_JOBS`; buttons stay enabled; no timer                                                                                                        | The server's message, e.g. "At most 3 import.csv jobs can be unfinished at once; …" |
| Any action over its rate limit                                                  | `aria-disabled` for `Retry-After`; nothing sent again by itself                                                                                                       | "Too many requests — try again in 30 s."                                            |
| A socket event lands before the answer, and is newer                            | The newer copy is kept, even when no copy existed yet ([`realtime.md`](realtime.md#an-event-before-the-answer))                                                       | The newer state                                                                     |
| The socket reconnects while the cancel or retry is out                          | An unfinished answer is written, then one `GET /jobs/:id` ([`realtime.md`](realtime.md#an-event-before-the-answer))                                                   | The job as it now is                                                                |
| The page unmounts while a request runs                                          | The request completes; the cache takes the answer; the toast still shows                                                                                              | The toast                                                                           |
| No answer at all (offline, DNS, CORS) to a cancel or retry                      | One toast from the error middleware; the button is as before                                                                                                          | "Can't reach Relay. Check your connection."                                         |
| No answer at all to the error-report link                                       | `useGetErrorReport` toasts it itself (the middleware covers mutations only); the button is as before                                                                  | "Can't reach Relay. Check your connection."                                         |
| The error-report link isn't `https:` (and the API isn't plain http on loopback) | Nothing navigates; the button is as before                                                                                                                            | "Something went wrong. Please try again."                                           |
| The button unmounts while the error-report link is on its way (the user leaves) | RTK drops the unused request; `useGetErrorReport` settles with `null`, so nothing navigates or throws                                                                 | Nothing                                                                             |
| The job runs again (another tab, a script) while the retry dialog is open       | The dialog closes; if the job dead-letters again later, it stays closed until Retry is clicked again                                                                  | The buttons, no dialog                                                              |
| A `5xx` or an unknown code                                                      | The button is as before                                                                                                                                               | "Something went wrong. Reference: {requestId}"                                      |
| The error report has expired (7 days)                                           | `404 ERROR_REPORT_NOT_FOUND`; the button is replaced                                                                                                                  | "The error report has expired (they're kept 7 days)."                               |
| A cancelled running AI batch, `CHARGE` or one-step `MOCK`                       | It can't stop midway: Stopping…, then Done                                                                                                                            | "This step can't stop midway, so it will finish first."                             |
| Retrying a batch of a pipeline that has already finished                        | The products update; the pipeline's status and summary don't ([`domain.md` §2](../relay/domain.md#retrying-a-failed-job))                                             | The success toast with the pipeline note                                            |

## Security & privacy

- The API checks ownership on every call; the dashboard adds nothing and shows the same copy for a
  missing job and another account's.
- The error-report link is a signed S3 link, valid 5 minutes. It is asked for on the click and
  used at once; it stays in the RTK Query cache only while its button is mounted and is never read
  from there again.
- The link is followed only when it is `https:`, or plain `http:` while the API base URL is itself
  plain `http:` on this machine (`localhost`, `127.0.0.1`, `[::1]`), where a local or e2e stack's
  S3 emulator signs `http://localhost:9000/…` links. Anything else (a `javascript:` or `data:`
  link would run in the dashboard's origin, next to the access token) is refused with the generic
  error, and nothing navigates.
- The report holds the rows the seller uploaded (as `import-errors.csv`). It goes to the user's
  own machine as a download; the dashboard never reads it.

## Implementation

- **Pages:** job details (`/jobs/[id]`), the pipeline page (its failed batches, its import stage
  and its summary step's Retry, `ui/summary-step-retry.tsx`) and failed jobs (`/failed`) use these
  buttons; their page docs link here. Job details applies the two page rules in
  `src/_pages/job-details`: `JobActions` (no Cancel for `isPipelineImport`) and
  `useImportRetryWarning` (the pipeline read, which picks the warning). Both pages render the
  warning with `ImportRetryWarning` from `@/features/retry-job`; failed jobs passes the
  conditional one for every pipeline import (`ui/reason-panel.tsx`).
- **Code:**
  - `src/features/cancel-job` — `CancelJobButton`; `useCancelJobAction` (its stale codes and
    outcome toasts); `cancelOutcome` and `hasSafePoint` choose the copy.
  - `src/features/retry-job` — `RetryJobButton` (with the optional `warning` dialog, `Modal` from
    `@/shared/ui`); `useRetryJobAction`; `ImportRetryWarning` and its two kinds, with their copy.
  - `src/features/download-error-report` — `DownloadErrorReportButton`; `useDownloadErrorReport`
    (the one-request guard from `useSingleFlight`, `@/shared/lib/hooks`).
  - From `@/entities/job`: `useJobAction`, which both action hooks build on: the one-request
    guard, the answer, the refetch after a stale refusal and the rate-limit wait. Also
    `useCancelJob`, `useRetryJob`, `useGetErrorReport` and `useJob`; `canCancel`, `isStopping`,
    `canRetry`, `canStartOver`, `canDownloadErrorReport` and `isPipelineImport`.
  - Every refusal of a cancel or a retry, the stale ones, caps and rate limits included, is toasted
    by the entity hooks with the shared copy
    ([`docs/PATTERNS.md`](../PATTERNS.md#errors-inline-for-queries-toasts-for-mutations)); the
    feature hooks add only the refetch, the wait and the success copy. The download's
    `404 ERROR_REPORT_NOT_FOUND` is the one refusal not toasted: it replaces the button.
- **API:** [`POST /jobs/:id/cancel`](../relay/api.md#post-jobsidcancel),
  [`POST /jobs/:id/retry`](../relay/api.md#post-jobsidretry--re-drive-one-dead-letter),
  [`GET /jobs/:id/error-report`](../relay/api.md#get-jobsiderror-report--the-imports-bad-rows),
  `GET /jobs/:id` after a stale refusal. None takes an `Idempotency-Key`; none is retried
  automatically.

## Open questions

- Neither Cancel nor Start over asks for confirmation unless a page passes a warning (Start over's
  is optional in JOB-09; Cancel's isn't asked for). Should a plain Cancel of a running import, or
  Start over, confirm first?
