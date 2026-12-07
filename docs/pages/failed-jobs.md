---
routes:
  - /failed
page: failed-jobs
status: real
---

# Failed jobs

## Purpose

Lists every job of the account that failed for good, grouped by why it failed, so its owner can
see what went wrong, send one job back to work, or send every failed job that matches the filters
back at once.

## Access

Signed-in users only. Each account sees and retries its own failed jobs, however they were started:
imports and their pipeline steps, and jobs sent with the account's API keys. A signed-out visitor
is sent to Sign in and comes back to this page, filters included, after signing in.

## User flows

### Browse the failed jobs by reason

- **Starts from:** Failed jobs in the navigation, or a link to this page.
- **Goal:** see what failed and why.
- **Steps:** pick one of the three reason tabs (**Can't be fixed by retrying**, **Gave up after
  retries**, **Workers lost it**); read the list; press **Load more** at the bottom for more.
- **Result:** the list shows that reason's failed jobs, the one that failed first at the top. **Load
  more** adds the next ones under them and disappears once the last one is shown.
- **Next:** open a job or its pipeline, retry a job, or retry them all.
- **Blocked when:** a **Retry all** is running (the tabs can't be changed until it ends).

### Filter the list

- **Starts from:** the Type, Failed from and Failed before filters above the tabs.
- **Goal:** narrow the list to one type of job, or to the jobs that failed in a time window.
- **Steps:** pick a type (**Any type** removes it); pick a date and time in **Failed from**, **Failed
  before**, or both. Times are in the computer's own time zone.
- **Result:** the list starts again from the first failed job that matches. The tab, the type and
  the dates are kept in the page's address, so a filtered list survives a reload and can be
  bookmarked or shared. **Retry all** uses the same filters.
- **Next:** browse, retry, or press **Clear filters** to remove the type and the dates (the tab
  stays).
- **Blocked when:** "Failed from" isn't before "Failed before": the message "“Failed from” must be
  before “Failed before”." shows under the dates, nothing is asked of Relay, and the list keeps
  the last dates that were in order until the dates are fixed. A **Retry all** is running: the
  filters can't be changed until it ends.

### See how many failed for each reason

- **Starts from:** the number on each reason tab.
- **Goal:** know where the failures are.
- **Steps:** read the numbers; press **Refresh counts** to ask again.
- **Result:** each tab shows how many jobs failed for that reason, across all types and dates
  ("Counts by reason; other filters not applied."). The numbers are asked for when the page opens,
  kept for a minute after leaving it (coming back from a job's page within a minute reuses them),
  and asked again only on **Refresh counts**, and for one tab when a **Retry all** on it ends.
- **Next:** —
- **Blocked when:** Relay limits how often the numbers can be asked for: "Too many requests — try
  again in {N} s." shows and **Refresh counts** can't be pressed until the wait is over. **Refresh
  counts** also can't be pressed while the numbers are on their way or a **Retry all** runs.

### Retry one job

- **Starts from:** **Retry** (or **Start over**, for an import) on a row.
- **Goal:** send that job back to work.
- **Steps:** press **Retry** to carry on where the job stopped, or **Start over** to run an import
  again from its first row. For an import that belongs to a pipeline, a dialog asks first ("Retry
  this job?" or "Start this import over?"): "If this import's pipeline failed, retrying saves the
  products but starts no batches. Start a new import instead.", where **Start a new import** opens
  New import; **Back** sends nothing, **Retry anyway** or **Start over anyway** goes ahead.
- **Result:** "Queued to run again." or "Queued to start over from the first row." (for an AI or
  image batch of a pipeline, also "If its pipeline has already finished, the products update but
  the pipeline's status and summary stay as they are."). The row's buttons go at once, and the job
  leaves the list as the list reloads.
- **Next:** open the job to follow it.
- **Blocked when:** see the retry messages under States & messages.

### Retry every failed job that matches

- **Starts from:** **Retry all**, above the list of the chosen tab.
- **Goal:** send every failed job of this tab that matches the filters back to work.
- **Steps:** press **Retry all**. It reads **Checking…** while Relay counts them, then a dialog asks
  "Retry {n} failed jobs?" ("Retry 1 failed job?"): "Each job resumes where it stopped. Jobs that
  fail from now on aren't included, and retried pipeline batches count against your limits, so
  some may have to wait for running jobs to finish." Press **Start retrying**, or **Back** to send
  nothing.
- **Result:** the button reads **Retrying…** with "Retried {n} so far" under it while it works
  through them, 500 at a time, then "Retried {n} failed jobs." That tab's number is asked again,
  and the list reloads as the jobs leave it.
- **Next:** browse what's left, or open the retried jobs from the Jobs page.
- **Blocked when:** the list of the tab is empty, can't be loaded, or the dates aren't in order
  (**Retry all** can't be pressed). While it runs, the tabs, the filters, **Clear filters** and
  **Refresh counts** can't be used. It may stop early; see States & messages.

### Open a job or its pipeline

- **Starts from:** a row of the list.
- **Goal:** see one failed job in full, or the pipeline it belongs to.
- **Steps:** click the job's type to open the job, or **View pipeline** to open its pipeline.
- **Result:** the job's page, or its pipeline's page, opens. The job's page knows whether an
  import's pipeline failed, so its warning about retrying shows only when retrying really would
  start no batches.
- **Next:** —
- **Blocked when:** —

## What's on the page

The title "Failed jobs", then the filters: Type, Failed from, Failed before, and **Clear filters**
once one is set. Under them, the three reason tabs with their numbers, and beside them "Counts by
reason; other filters not applied." with **Refresh counts**. The chosen tab holds **Retry all** with
its progress and result, and the list of that reason's failed jobs, the one that failed first at
the top: each row shows the job's type, why it failed, its attempts, when it failed, a link to its
pipeline when it belongs to one, and **Retry** (plus **Start over** for an import). **Load more**
sits under the list while more remain. The list never says how many jobs it holds; only the tabs
count.

## Fields, filters & statuses

| Name          | Type   | Required    | Rules / meaning                                                                                                                                                                                                                                                                                            |
| ------------- | ------ | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reason        | Filter | Always      | One of three tabs: **Can't be fixed by retrying** (the default), **Gave up after retries**, **Workers lost it**. Kept in the address                                                                                                                                                                       |
| Type          | Filter | Optional    | **Any type** (the default), Mock job, Charge, Import, Images, AI enrichment or Summary. One at a time. Kept in the address                                                                                                                                                                                 |
| Failed from   | Filter | Optional    | A date and time in the computer's time zone, to the minute. Jobs that failed at that moment or later. Kept in the address with its time zone, so a shared link means the same moment everywhere                                                                                                            |
| Failed before | Filter | Optional    | A date and time in the computer's time zone. Jobs that failed before that moment (not at it). Must be after "Failed from". Kept in the address                                                                                                                                                             |
| Count         | Status | Conditional | The number on each tab: the jobs that failed for that reason, whatever their type or date. A spinner while it's on its way; none when it couldn't be loaded                                                                                                                                                |
| Type          | Column | Always      | The job's type, as in the Type filter. A link to the job's page                                                                                                                                                                                                                                            |
| Reason        | Column | Always      | Why it failed in plain words (the tab's name), then Relay's own message, as it is. "Most of the first rows are invalid: this is probably the wrong file." for an import that was mostly bad rows. A reason this version of the dashboard doesn't know shows "Something went wrong. Reference: {reference}" |
| Attempts      | Column | Always      | "{n} of {max}". Never shows more than the maximum                                                                                                                                                                                                                                                          |
| Failed        | Column | Always      | How long ago it failed ("5 minutes ago"). Hovering it, or focusing it with the keyboard, shows the date and time                                                                                                                                                                                           |
| Pipeline      | Column | Conditional | **View pipeline**, a link to the pipeline the job belongs to. Empty for a job outside a pipeline                                                                                                                                                                                                           |
| Actions       | Column | Always      | **Retry**; also **Start over** for an import. Both go once the job is queued again                                                                                                                                                                                                                         |

## States & messages

| State              | When                                                                        | What the user sees                                                                                                                                                                                                               |
| ------------------ | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading            | the page opens, or a tab or filter changes                                  | placeholder rows in the shape of the list; screen readers hear "Loading failed jobs…". **Retry all** can't be pressed yet                                                                                                        |
| Loading counts     | the page opens, or **Refresh counts** is pressed                            | a spinner beside each tab's name                                                                                                                                                                                                 |
| Loading more       | **Load more** is pressed                                                    | a spinner in the button, which can't be pressed again until the jobs arrive                                                                                                                                                      |
| Empty              | nothing failed for any reason, and no filter is set                         | "No failed jobs" — "Jobs that fail for good show up here, grouped by why they failed."                                                                                                                                           |
| Empty              | nothing failed for the chosen reason, and no filter is set                  | "No failed jobs for this reason" — "Jobs that fail for this reason show up here."                                                                                                                                                |
| Empty              | a filter is set and nothing in the chosen tab matches                       | "No failed jobs match these filters" — "Try another type or time, or clear the filters." and **Clear filters**                                                                                                                   |
| Error              | the list can't be loaded                                                    | the error ("Something went wrong. Please try again.", "Can't reach Relay. Check your connection.", or "Too many requests — try again in {N} s."), "Reference: {reference}" with a copy button when Relay answered, and **Retry** |
| Error              | loading more jobs fails                                                     | the jobs already shown stay; the error, its reference and **Retry** show under them                                                                                                                                              |
| Error              | a count can't be loaded                                                     | "Couldn't load the counts." with the reason and "Reference: {reference}" when Relay answered; that tab shows no number                                                                                                           |
| Rate limited       | the counts are asked for too often                                          | "Too many requests — try again in {N} s." ("… in {M} min." from 2 minutes), counting down; **Refresh counts** can't be pressed until then                                                                                        |
| Invalid            | "Failed from" is not before "Failed before"                                 | "“Failed from” must be before “Failed before”." under the dates, both marked invalid; **Retry all** can't be pressed                                                                                                             |
| Confirm            | **Retry** or **Start over** on an import that belongs to a pipeline         | the dialog with "If this import's pipeline failed, retrying saves the products but starts no batches. Start a new import instead." and **Back** / **Retry anyway** (**Start over anyway**)                                       |
| Success            | one job is queued again                                                     | "Queued to run again." or "Queued to start over from the first row."                                                                                                                                                             |
| Error              | the job was already retried elsewhere                                       | "Only failed jobs can be retried."; the row's buttons go once the job is read again                                                                                                                                              |
| Error              | the account already has the most unfinished jobs of that type               | Relay's own message, e.g. "At most 3 import.csv jobs can be unfinished at once; …"; the buttons stay                                                                                                                             |
| Error              | one job is retried too often                                                | "Too many requests — try again in {N} s."; **Retry** and **Start over** can't be pressed until then                                                                                                                              |
| Retry all: nothing | **Retry all** finds nothing to retry                                        | "No failed jobs match these filters."                                                                                                                                                                                            |
| Retry all: running | **Retry all** is working                                                    | **Retrying…** and "Retried {n} so far"; the tabs, filters, **Clear filters** and **Refresh counts** can't be used                                                                                                                |
| Retry all: done    | every matching job was retried                                              | "Retried {n} failed jobs." ("Retried 1 failed job.")                                                                                                                                                                             |
| Retry all: full    | the account's limits on running work are reached                            | "Retried {n} failed jobs. {m} more can be retried once running jobs finish." (only the second sentence when none was retried)                                                                                                    |
| Retry all: stopped | Relay says to wait                                                          | "Stopped. Retried {n} so far." and "Too many requests — try again in {N} s."; **Resume** replaces **Retry all** and can be pressed once the wait is over. Nothing goes on by itself                                              |
| Retry all: stopped | Relay can't be reached, or answers with an error                            | "Stopped. Retried {n} so far." and the message ("Can't reach Relay. Check your connection." or "Something went wrong. Reference: {reference}"); **Resume** carries on                                                            |
| Ignored            | the address holds a value the dashboard doesn't know, or dates out of order | the list shows as if that value weren't there; a filter that can't be read reads **Any type** or stays empty; dates out of order show the message above                                                                          |

The table is announced to screen readers as "Failed jobs", the tabs as "Reasons".

## Known limitations

- The tab numbers count every type and every date: Relay can only count what a **Retry all** would
  send back, and counting each filter change would spend the ten such requests Relay allows a
  minute. Opening the page spends three of them.
- The numbers don't follow live changes or single retries; they can be up to a minute old after
  coming back to the page. **Refresh counts** asks again.
- The list never shows a total, only whether there are more to load. It shows the oldest failures
  first; there is no other order, no text search, and one type at most.
- A row can't tell whether its import's pipeline failed or finished with errors, so every import
  that belongs to a pipeline asks before it's retried. The job's own page knows and warns only when
  the pipeline failed.
- Dates are picked to the minute. A shared address can hold seconds; they're kept and sent, but the
  inputs show the minute.
- **Retry all** sends back as many as the account's limits on unfinished work allow; the rest wait
  for running jobs to finish and are offered again with **Retry all**.
- A mistyped value in the address stays there, ignored, until that filter is changed or cleared.

## For developers

- **Code:** `src/_pages/failed-jobs` composes `DeadLettersTable` and `DeadLettersTableSkeleton`
  (`src/widgets/dead-letters-table`, which renders `RetryJobButton` per row) and `RedriveButton`
  (`src/features/redrive-dead-letters`) per reason tab (Radix `Tabs`; only the chosen tab's panel
  mounts). The address is read by `useFailedJobsFilters` (`model/use-failed-jobs-filters.ts`,
  nuqs: `errorCode` with the default `TERMINAL_FAILURE`, `type`, `from`, `to`); the date inputs
  keep a draft in `useDateRangeDraft`; the counts and their 429 wait are `useReasonCounts`. The
  JOB-19 warning is `importRetryWarning` (`ui/import-retry-warning.tsx`), passed to the table as
  `retryWarning`. Route file `app/(dashboard)/failed/page.tsx`.
- **Data:** `useDeadLetters` → the `getDeadLetters` infinite query, `GET /jobs/dead-letters` with
  `errorCode`, `type`, `deadLetteredFrom`, `deadLetteredTo`, `cursor` (the API's default `limit`,
  20); it provides `{Job,'LIST'}`. Three `useCountDeadLetters({ errorCode })` → `countDeadLetters`,
  a query that POSTs `/jobs/retry { errorCode, dryRun: true }`, provides no tag and is kept 60 s
  (`keepUnusedDataFor`). Writes: `RedriveButton` → `retryDeadLetters`; `RetryJobButton` →
  `retryJob`. Both invalidate `{Job,'LIST'}` on success only.
- **Spec:** [`docs/specs/dead-letter-redrive.md`](../specs/dead-letter-redrive.md) (counts, Retry
  all, the loop, Resume) and [`docs/specs/job-actions.md`](../specs/job-actions.md) (Retry, Start
  over, the warning dialog).
- **Gotchas:**
  - The address holds the API's values: `/failed?errorCode=ATTEMPTS_EXHAUSTED&type=image.process&from=2026-12-01T00:00:00%2B02:00`.
    nuqs writes `+` as `%2B`; a raw `+` would read as a space, fail the instant check and be
    dropped. `errorCode` at its default is removed from the address.
  - The date inputs are `datetime-local`. A picked value becomes an ISO instant with the browser's
    own offset (`lib/instant.ts`). A pair out of order is never written to the address; one that
    comes in the address is shown with its error and not sent (the API would answer `400`).
  - `RedriveButton` stays mounted when the list empties (disabled), so its result and its `Resume`
    outlive the rows. `onRunningChange` locks the tabs, the filters and **Refresh counts** while the
    loop runs, so its filter can't change under it. `onFinished` refetches that tab's count only.
  - A `429` on a count starts the **Refresh counts** wait once per answer (`useReasonCounts` keys it
    on the settled request), so the countdown doesn't restart on every render.
  - This page has no socket code: a job that leaves the dead letters reaches the list through the
    realtime provider's batched `{Job,'LIST'}` invalidation (`src/app/providers`). The counts provide
    no tag, so events never refetch them.
  - The page reads nuqs without a `<Suspense>` boundary because it renders below `SessionGate`,
    which never renders on the server ([`docs/STRUCTURE.md`](../STRUCTURE.md#nextjs-integration)).
