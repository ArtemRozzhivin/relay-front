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
  more** adds the next ones under them and disappears once the last one is shown. Screen readers
  hear how many came ("Loaded 20 more.", with "Nothing more to load." after the last ones); when it
  disappears, focus moves to the last row.
- **Next:** open a job or its pipeline, retry a job, or retry them all.
- **Blocked when:** a **Retry all** is running (the tabs can't be changed until it ends).

### Filter the list

- **Starts from:** the Type, Failed from and Failed before filters under the reason tabs.
- **Goal:** narrow the list to one type of job, or to the jobs that failed in a time window.
- **Steps:** pick a type (**Any type** removes it); pick a date and time in **Failed from**, **Failed
  before**, or both. Times are in the computer's own time zone.
- **Result:** the list starts again from the first failed job that matches. A date counts a moment
  (0.4 s) after the last key typed into it, or as soon as its input is left. The tab, the type and
  the dates are kept in the page's address, so a filtered list survives a reload and can be
  bookmarked or shared. **Retry all** uses the same filters.
- **Next:** browse, retry, or press **Clear filters** to remove the type and the dates (the tab
  stays).
- **Blocked when:** "Failed from" isn't before "Failed before": the message "“Failed from” must be
  before “Failed before”." shows under the dates, nothing is asked of Relay, and the list keeps
  the last dates that were in order until the dates are fixed. A date is half typed (a part of it
  cleared, or its year still being typed, below 1000): nothing is asked, the list keeps the last
  full dates, and **Retry all** can't be pressed; once that date is left half typed, "“Failed from”
  needs a full date and time." (or "“Failed before” …") shows under the dates. Only a date emptied
  whole removes it. A **Retry all** is running: the
  filters can't be changed until it ends.

### See how many failed for each reason

- **Starts from:** the number on each reason tab.
- **Goal:** know where the failures are.
- **Steps:** read the numbers; press **Refresh counts** to ask again.
- **Result:** each tab shows how many jobs failed for that reason under the chosen type and dates
  (the tab itself plays no part: every tab counts under the same filters). The numbers come in one
  request, asked for when the page opens, when the type or a date changes, on **Refresh counts**,
  when a job joins or leaves the failed jobs (retried from another tab or a script too), and after
  each batch of a **Retry all**. Coming back to the page shows the numbers it had while it asks
  for them again.
- **Next:** —
- **Blocked when:** Relay limits how often the numbers can be asked for: "Too many requests — try
  again in {N} s." shows and **Refresh counts** and **Retry all** can't be pressed until the wait
  is over, or until the numbers load after all. **Refresh counts** also can't be pressed while the
  numbers are on their way or a **Retry all** runs.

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
  leaves the list as the list reloads. Focus stays on the button while it reads **Retrying…**
  (closing the dialog gives it back), then moves to the nearest row left.
- **Next:** open the job to follow it.
- **Blocked when:** see the retry messages under States & messages.

### Retry every failed job that matches

- **Starts from:** **Retry all**, at the end of the filters' row, above the list.
- **Goal:** send every failed job of this tab that matches the filters back to work.
- **Steps:** press **Retry all**. It reads **Checking…** while Relay counts them afresh (the tabs
  take the fresh numbers too), keeping focus, then a dialog asks "Retry {n} failed jobs?" ("Retry
  1 failed job?"): "Each job resumes where it stopped. Jobs that fail from now on aren't included,
  and retried pipeline batches count against your limits, so some may have to wait for running
  jobs to finish." Nothing is retried until **Start retrying**; **Back** sends nothing.
- **Result:** focus goes back to the button, which reads **Retrying…** with "Retried {n} so far"
  beside it while it works through them, 500 at a time, then "Retried {n} failed jobs." The numbers
  are asked again after each batch, and the list reloads as the jobs leave it.
- **Next:** browse what's left, or open the retried jobs from the Jobs page.
- **Blocked when:** the list of the tab is empty, can't be loaded, or a date is half typed or the
  dates aren't in order (**Retry all** can't be pressed). While it runs, the tabs, the filters,
  **Clear filters** and **Refresh counts** can't be used. It may stop early; see States & messages.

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

The title "Failed jobs", with "Jobs that ran out of attempts, grouped by why they failed. Retry them
once the cause is fixed.", then one panel. Along its top, the three reason tabs with their numbers
(red once a reason has any), and at the right **Refresh counts**. Under the tabs, one row of
filters: Type, Failed from, Failed before, and **Clear filters** once one is set, with **Retry
all**, its progress and its result at the row's end. Then
the list of the chosen reason's failed jobs, the one that failed first at the top: each row shows
the job's type, why it failed, its attempts, when it failed, a link to its pipeline when it belongs
to one, and a small **Retry** (plus **Start over** for an import). **Load more** sits under the list
while more remain. The list never says how many jobs it holds; only the tabs count. On a narrow
screen the tabs wrap onto several lines and the filters stack.

The browser tab reads "Failed jobs · Relay".

## Fields, filters & statuses

| Name          | Type   | Required    | Rules / meaning                                                                                                                                                                                                                                                                                            |
| ------------- | ------ | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reason        | Filter | Always      | One of three tabs: **Can't be fixed by retrying** (the default), **Gave up after retries**, **Workers lost it**. Kept in the address                                                                                                                                                                       |
| Type          | Filter | Optional    | **Any type** (the default), Mock job, Charge, Import, Images, AI enrichment or Summary. Mock job and Charge only in a dashboard built with test jobs on (local runs and demos), never in production. One at a time. Kept in the address                                                                    |
| Failed from   | Filter | Optional    | A date and time in the computer's time zone, to the minute. Jobs that failed at that moment or later. Kept in the address with its time zone, so a shared link means the same moment everywhere                                                                                                            |
| Failed before | Filter | Optional    | A date and time in the computer's time zone. Jobs that failed before that moment (not at it). Must be after "Failed from". Kept in the address                                                                                                                                                             |
| Count         | Status | Conditional | The number on each tab: the jobs that failed for that reason under the chosen type and dates, in red above 0. A spinner in its place until the first numbers arrive. A refresh keeps the shown number until the new one arrives, and one that fails keeps it; a tab whose number never loaded shows a dash |
| Type          | Column | Always      | The job's type, as in the Type filter. A link to the job's page                                                                                                                                                                                                                                            |
| Reason        | Column | Always      | Why it failed in plain words (the tab's name), then Relay's own message, as it is. "Most of the first rows are invalid: this is probably the wrong file." for an import that was mostly bad rows. A reason this version of the dashboard doesn't know shows "Something went wrong. Reference: {reference}" |
| Attempts      | Column | Always      | "{n} of {max}". Never shows more than the maximum                                                                                                                                                                                                                                                          |
| Failed        | Column | Always      | How long ago it failed ("5 minutes ago"), moving on each minute. Hovering it, or focusing it with the keyboard, shows the date and time                                                                                                                                                                    |
| Pipeline      | Column | Conditional | **View pipeline**, a link to the pipeline the job belongs to. Empty for a job outside a pipeline                                                                                                                                                                                                           |
| Actions       | Column | Always      | **Retry**; also **Start over** for an import. Both go once the job is queued again                                                                                                                                                                                                                         |

## States & messages

| State               | When                                                                                                                                     | What the user sees                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading             | the page opens, or a tab or filter changes                                                                                               | placeholder rows in the shape of the list; screen readers hear "Loading failed jobs…". **Retry all** can't be pressed yet                                                                                                                                                                                                                                                                            |
| Loading counts      | the page opens, the type or a date changes, or **Refresh counts** is pressed                                                             | a spinner in the number's place beside each tab's name that has none for these filters yet; a tab that has one keeps it until the new one arrives, and **Refresh counts** can't be pressed meanwhile                                                                                                                                                                                                 |
| Loading more        | **Load more** is pressed                                                                                                                 | a spinner in the button, which can't be pressed again until the jobs arrive                                                                                                                                                                                                                                                                                                                          |
| Refreshing the list | a job changes or Retry all is running, so the list is asked again                                                                        | **Load more** shows a spinner; a press meanwhile loads more as soon as the list is in                                                                                                                                                                                                                                                                                                                |
| Empty               | nothing failed for any reason, and no filter is set                                                                                      | "No failed jobs" — "Jobs that fail for good show up here, grouped by why they failed."                                                                                                                                                                                                                                                                                                               |
| Empty               | nothing failed for the chosen reason, and no filter is set                                                                               | "No failed jobs for this reason" — "Jobs that fail for this reason show up here."                                                                                                                                                                                                                                                                                                                    |
| Empty               | a filter is set and nothing in the chosen tab matches                                                                                    | "No failed jobs match these filters" — "Try another type or time, or clear the filters." and **Clear filters**                                                                                                                                                                                                                                                                                       |
| Error               | the list can't be loaded                                                                                                                 | the error ("Something went wrong. Please try again.", "Can't reach Relay. Check your connection.", or "Too many requests — try again in {N} s." counting down), "Reference: {reference}" with a copy button when Relay answered, and **Retry**, which can't be pressed until a wait ends                                                                                                             |
| Error               | loading more jobs fails                                                                                                                  | the jobs already shown stay; the error, its reference and **Retry** show under them; after too many requests, **Load more** can't be pressed until the wait ends, then screen readers hear "You can try again now."                                                                                                                                                                                  |
| Error               | the counts can't be loaded                                                                                                               | "Couldn't load the counts." with the reason and "Reference: {reference}" when Relay answered; each tab keeps the number it last had, or shows a dash if it never had one                                                                                                                                                                                                                             |
| Rate limited        | the counts are asked for too often                                                                                                       | "Too many requests — try again in {N} s." ("… in {M} min." from 2 minutes), counting down; **Refresh counts** can't be pressed until then, or until the numbers load after all. Coming back to the page during a wait shows what is left of it                                                                                                                                                       |
| Rate limited        | the counts are asked for too often and Relay doesn't say how long to wait                                                                | "Couldn't load the counts. Too many requests — try again shortly." with "Reference: {reference}"; **Refresh counts** can be pressed at once                                                                                                                                                                                                                                                          |
| Invalid             | "Failed from" is not before "Failed before"                                                                                              | "“Failed from” must be before “Failed before”." under the dates, both marked invalid; **Retry all** can't be pressed                                                                                                                                                                                                                                                                                 |
| Invalid             | a date is half typed: a part of it cleared, or its year still being typed, below 1000                                                    | the list keeps the last full dates and **Retry all** can't be pressed; once the date is left so, "“Failed from” needs a full date and time." (or "“Failed before” …") under the dates, that date marked invalid. A date emptied whole is removed                                                                                                                                                     |
| Confirm             | **Retry** or **Start over** on an import that belongs to a pipeline                                                                      | the dialog with "If this import's pipeline failed, retrying saves the products but starts no batches. Start a new import instead." and **Back** / **Retry anyway** (**Start over anyway**)                                                                                                                                                                                                           |
| Success             | one job is queued again                                                                                                                  | "Queued to run again." or "Queued to start over from the first row."                                                                                                                                                                                                                                                                                                                                 |
| Error               | the job was already retried elsewhere                                                                                                    | "Only failed jobs can be retried."; the row's buttons go once the job is read again                                                                                                                                                                                                                                                                                                                  |
| Error               | the account already has the most unfinished jobs of that type                                                                            | Relay's own message, e.g. "At most 3 CSV import jobs can be unfinished at once; …"; the buttons stay                                                                                                                                                                                                                                                                                                 |
| Error               | one job is retried too often                                                                                                             | "Too many requests — try again in {N} s."; **Retry** and **Start over** can't be pressed until then                                                                                                                                                                                                                                                                                                  |
| Retry all: nothing  | **Retry all** finds nothing to retry                                                                                                     | "No failed jobs match these filters."                                                                                                                                                                                                                                                                                                                                                                |
| Retry all: running  | **Retry all** is working                                                                                                                 | **Retrying…** and "Retried {n} so far"; the tabs, filters, **Clear filters** and **Refresh counts** can't be used                                                                                                                                                                                                                                                                                    |
| Retry all: done     | every matching job was retried                                                                                                           | "Retried {n} failed jobs." ("Retried 1 failed job.")                                                                                                                                                                                                                                                                                                                                                 |
| Retry all: full     | the account's limits on running work are reached                                                                                         | "Retried {n} failed jobs. {m} more can be retried once running jobs finish." (only the second sentence when none was retried)                                                                                                                                                                                                                                                                        |
| Retry all: waiting  | Relay says to wait while it counts                                                                                                       | the numbers' wait beside **Refresh counts**, or, for the count of what Retry all would retry, "Too many requests — try again in {N} s." beside **Retry all**; either way **Retry all** can be pressed again once the wait is over. "… try again shortly." when Relay doesn't say how long, and it can be pressed at once. A failure of the numbers shows once, under the tabs, never also as a toast |
| Retry all: stopped  | Relay says to wait                                                                                                                       | "Stopped. Retried {n} so far." and "Too many requests — try again in {N} s."; **Resume** replaces **Retry all** and can be pressed once the wait is over. Nothing goes on by itself; when Relay doesn't say how long, "… try again shortly." and **Resume** can be pressed at once                                                                                                                   |
| Retry all: stopped  | Relay can't be reached, or answers with an error                                                                                         | "Stopped. Retried {n} so far." and the message ("Can't reach Relay. Check your connection." or "Something went wrong. Reference: {reference}"); **Resume** carries on                                                                                                                                                                                                                                |
| Ignored             | the address holds a value the dashboard doesn't know, a date Relay wouldn't take (no seconds, 30 February, 24:00), or dates out of order | the list shows as if that value weren't there; a filter that can't be read reads **Any type** or stays empty; dates out of order show the message above                                                                                                                                                                                                                                              |
| Ignored             | the address asks for Mock job or Charge where test jobs are off                                                                          | the same: the list shows every type, and the Type filter reads **Any type**                                                                                                                                                                                                                                                                                                                          |

The table is announced to screen readers as "Failed jobs", the tabs as "Reasons". A row's type
link adds when it failed for them ("Import, failed 5 minutes ago"), and its **Retry**, **Start
over** and **View pipeline** name its job ("Retry the Import job that failed 5 minutes ago"; "Retry the Mock job that failed …", with "job" once). After a filter change, what the tab's list now shows is read out to them
once it loads ("1 failed job shown.", "No failed jobs to show."). When **Clear filters** goes away
while it has the keyboard focus, focus moves to the nearest control still on the page. **Refresh
counts** keeps the focus while the numbers are on their way or a wait runs. When the counts are
asked for too often, screen readers hear the wait once as it starts, not each second, then "You can
try again now." as it ends. They hear **Retry all** start ("Checking…", "Retrying…") and how it
ended, not each batch; a wait that stops it is read out once, with the reason.

## Known limitations

- The numbers follow live changes at most once a second, more slowly with many pages of the list
  loaded, so after a burst of failures they can lag the list by a few seconds. **Refresh counts**
  asks at once.
- The list never shows a total, only whether there are more to load. It shows the oldest failures
  first; there is no other order, no text search, and one type at most.
- A row can't tell whether its import's pipeline failed or finished with errors, so every import
  that belongs to a pipeline asks before it's retried. The job's own page knows and warns only when
  the pipeline failed.
- Dates are picked to the minute. A shared address can hold seconds; they're kept and sent, but the
  inputs show the minute.
- **Retry all** sends back as many as the account's limits on unfinished work allow; the rest wait
  for running jobs to finish and are offered again with **Retry all**.
- **Retry all** leaves out the jobs that failed in the 8 seconds or so before it was pressed: Relay
  can record a failure a few seconds before it saves it, so it names the moment up to which every
  failure is saved, and **Retry all** stops there. Those jobs are in the tab's number but stay in
  the list for the next **Retry all**.
- A request that Relay never answers, without the connection failing, keeps **Retry all** busy
  (**Checking…** or **Retrying…**) until the browser gives up on it: the page sets no time limit
  of its own. During a run, the tabs, the filters and **Refresh counts** stay locked as long.
  Reloading the page unlocks it.
- A mistyped value in the address stays there, ignored, until that filter is changed or cleared.
  So does a Mock job or Charge filter where test jobs are off.
- Where test jobs are off, failed mock jobs and charges made earlier still show, with their type
  and their **Retry**, but the list can't be narrowed to them.

## For developers

- **Code:** `src/_pages/failed-jobs` composes `DeadLettersTable` and `DeadLettersTableSkeleton`
  (`src/widgets/dead-letters-table`, which renders `RetryJobButton` and the entity's
  `JobErrorMessage variant="compact"` per row) and `RedriveButton`
  (`src/features/redrive-dead-letters`) under Radix `Tabs` with a single `TabsContent` whose value
  follows the chosen reason. The filter bar (`ui/failed-jobs-filter-bar.tsx`) stays mounted across
  tabs, so a half-typed date survives a tab change; `ui/reason-panel.tsx` renders the panel's
  toolbar through its `toolbar` render prop, handing it **Retry all**, and keys `RedriveButton`
  and the list by `errorCode`, so they start afresh on each tab. The address is read by `useFailedJobsFilters` (`model/use-failed-jobs-filters.ts`,
  nuqs: `errorCode` with the default `TERMINAL_FAILURE`, `type` from `pickableJobTypes()`, `from`,
  `to`); the date inputs
  keep a draft in `useDateRangeDraft`; the counts and their 429 wait are `useReasonCounts`. The
  JOB-19 warning is built in `ui/reason-panel.tsx` with `ImportRetryWarning` from
  `@/features/retry-job` and passed to the table as `retryWarning`. Route file `app/(dashboard)/failed/page.tsx`.
- **Data:** `useDeadLetters` → the `getDeadLetters` infinite query, `GET /jobs/dead-letters` with
  `errorCode`, `type`, `deadLetteredFrom`, `deadLetteredTo`, `cursor` (the API's default `limit`,
  20); it provides `{Job,'DEAD_LETTERS'}`, not the job lists' `{Job,'LIST'}`. One
  `useDeadLetterCounts(filter)` (inside `useReasonCounts`) → the `getDeadLetterCounts` query,
  `GET /jobs/dead-letters/counts` with `type`, `deadLetteredFrom`, `deadLetteredTo` and never
  `errorCode` (`deadLetterCountsFilter` drops it; Relay refuses it); it provides
  `{Job,'DEAD_LETTERS'}` too and is read again on every mount. With no filter it is the same cache
  entry as the sidebar's badge and the overview's failed figure. Writes: `RedriveButton` →
  `retryDeadLetters`; `RetryJobButton` → `retryJob`. Both invalidate `{Job,'LIST'}` and
  `{Job,'DEAD_LETTERS'}` on success only.
- **Spec:** [`docs/specs/dead-letter-redrive.md`](../specs/dead-letter-redrive.md) (counts, Retry
  all, the loop, Resume) and [`docs/specs/job-actions.md`](../specs/job-actions.md) (Retry, Start
  over, the warning dialog).
- **Gotchas:**
  - The address holds the API's values: `/failed?errorCode=ATTEMPTS_EXHAUSTED&type=image.process&from=2026-12-01T00:00:00%2B02:00`.
    nuqs writes `+` as `%2B`; a raw `+` would read as a space, fail the instant check and be
    dropped. `errorCode` at its default is removed from the address. The instant check
    (`isIsoInstant`) is the API's `z.iso.datetime({ offset: true })`: seconds required, a real
    calendar date and time, so `2026-02-30T10:00:00Z` or `…T00:00Z` is dropped, not sent.
  - The Type filter and its parser take `pickableJobTypes()` (`src/entities/job`), as Jobs does:
    without `NEXT_PUBLIC_TEST_JOB_TYPES=true`, `?type=MOCK` is dropped like any unknown value, since
    the API refuses it unless its own `TEST_JOB_TYPES` is on.
  - The date inputs are `datetime-local`. A picked value becomes an ISO instant with the browser's
    own offset (`lib/instant.ts`). A pair out of order is never written to the address; one that
    comes in the address is shown with its error and not sent (the API would answer `400`).
  - A half-typed `datetime-local` reports `''` with `validity.badInput`, and a year being typed
    comes as `0002`, `0020`, `0202`: `useDateRangeDraft` keeps that input's text, writes nothing
    to the address, and only a `''` without `badInput` removes the date. Because such an input
    reads `''` to React, Clear filters (or an address change) remounts the two date inputs
    (`inputsKey`) to clear what they show. Only those: the Type filter stays, so the focus Clear
    filters leaves behind lands on it, not outside the filters.
  - A finished date reaches the address through `useDebouncedCallback` (`@/shared/lib/hooks`,
    400 ms), flushed when its input is left (`leave`) and dropped on Clear filters, or when the draft
    turns half typed or out of order: applied after that, it would reset the draft under the user's
    typing. A half-typed date shows its error only once its input is left so.
  - `RedriveButton` stays mounted when the list empties (`aria-disabled`, one button through
    every phase, so it keeps the focus), so its result and its `Resume`
    outlive the rows. `onRunningChange` locks the tabs, the filters and **Refresh counts** while the
    loop runs, so its filter can't change under it; each loop call's `{Job,'DEAD_LETTERS'}`
    invalidation refetches the counts. It gets `countsOnScreen`: its first read is the page's
    counts entry, whose failure the counts already show, so it shows none of its own; the page
    disables it while the counts' `Retry-After` wait runs instead.
  - The counts' `Retry-After` wait is `useReasonCounts`'s, on the shared `rateLimitWait` and
    `useRetryAfterWait`. The wait runs from when the `429` was received (`receivedAt`), so a `429`
    cached from an earlier visit shows only what is left of it, and the next success ends it. A
    `429` without a readable `Retry-After` has nothing to count down: it is the counts' `error`,
    shown by `CountsError` under the tabs.
  - Each tab's number sits in a `CountBadge` (failed above zero, muted at zero) that is there
    from the first render, with the spinner, then the number or a dash, inside it, at least three
    digits wide (`min-w-10`): a badge that came with the number widened the tabs, wrapped them and
    moved the panel below them.
  - The counts are re-asked on every mount until they have loaded once (RTK refetches an entry that
    was never fulfilled). Counts that loaded and then failed a refresh aren't: they keep their
    numbers, and their error shows again on return. `useDeadLetterCounts` reads `currentData`, so
    after a type or date change the old filter's numbers never pass for the new one's.
  - This page has no socket code: a job that leaves the dead letters reaches the list through the
    realtime provider's batched `{Job,'DEAD_LETTERS'}` invalidation (`src/app/providers`), which
    only an event for a job joining or leaving the dead letters schedules. The counts share that
    tag, so the same events refetch them; each cached counts entry adds a second to the batch
    window, as a loaded page of the list does (`selectLoadedDeadLetterPages`).
