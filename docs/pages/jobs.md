---
routes:
  - /jobs
page: jobs
status: real
---

# Jobs

## Purpose

Lists every job of the account, newest first, so its owner can see what is waiting, running,
finished, failed or cancelled, narrow the list to one status and one type, and open any job or its
pipeline.

## Access

Signed-in users only. Each account sees its own jobs, however they were started: imports and their
pipeline steps, and jobs sent with the account's API keys. A signed-out visitor is sent to Sign in
and comes back to this page, filters included, after signing in.

## User flows

### Browse the jobs

- **Starts from:** Jobs in the navigation, or a link to this page.
- **Goal:** see what Relay is doing, or did, for the account.
- **Steps:** read the list; press **Load more** at the bottom for older jobs.
- **Result:** the older jobs are added under the ones already shown. **Load more** disappears once
  the oldest job is shown. Screen readers hear how many came ("Loaded 20 more.", with "Nothing more
  to load." after the last ones); when it disappears, focus moves to the last row.
- **Next:** open a job, or its pipeline.
- **Blocked when:** —

### Filter the list

- **Starts from:** the Status and Type filters above the list.
- **Goal:** find jobs of one status, one type, or both.
- **Steps:** pick a status, a type, or both. **Any status** or **Any type** removes that filter.
- **Result:** the list starts again from the newest job that matches. The filters are kept in the
  page's address, so a filtered list survives a reload and can be bookmarked or shared.
- **Next:** open a job, change the filters, or clear them.
- **Blocked when:** one status and one type at most; there is no date, pipeline or text filter.

### Clear the filters when nothing matches

- **Starts from:** the "No jobs match these filters" message.
- **Goal:** get back to the whole list.
- **Steps:** press **Clear filters**.
- **Result:** both filters are removed from the page and its address, and every job shows again.
  Focus moves to the Type filter.
- **Next:** browse or filter again.
- **Blocked when:** —

### Start the first import

- **Starts from:** the "No jobs yet" message, shown when the account has no jobs.
- **Goal:** give Relay its first work.
- **Steps:** press **Start an import**.
- **Result:** New import opens.
- **Next:** once the import starts, its jobs appear here.
- **Blocked when:** —

### Open a job or its pipeline

- **Starts from:** a row of the list.
- **Goal:** see one job in full, or the pipeline it belongs to.
- **Steps:** click the job's type, or anywhere else on its row, to open the job. Click **View
  pipeline** to open its pipeline instead.
- **Result:** the job's page, or its pipeline's page, opens. A Ctrl-, Cmd- or Shift-click, or a
  middle click, anywhere on the row opens the job in a new tab and leaves the list as it was.
- **Next:** —
- **Blocked when:** selecting text in a row doesn't open the job.

## What's on the page

The title "Jobs", with "Every job Relay has run for your store, newest first." Then one panel:
the Status and Type filters at its top, and under them the list of jobs, newest first: each row
shows the job's type, its status, its progress, its attempts, when it was created, and a link to
its pipeline when it belongs to one. The type reads strongest; attempts and the time read quieter.
Only work in flight shows a progress bar, in amber, so the jobs still moving stand out from the
finished ones. **Load more** sits at the foot of the panel while older jobs remain. The list never
says how many jobs there are in total.

While the page is open, rows follow their jobs live: progress, attempts and messages change in
place. When a job changes status, or a new job starts, the list reloads by itself within a few
seconds; the more pages are loaded, the longer it waits between reloads.

The browser tab reads "Jobs · Relay".

## Fields, filters & statuses

| Name     | Type   | Required    | Rules / meaning                                                                                                                                                                                                                                                                                                                                |
| -------- | ------ | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status   | Filter | Optional    | **Any status** (the default), Waiting, Running, Done, Failed or Cancelled. One at a time. Waiting also holds jobs being retried, and Running jobs being stopped: "Retrying" and "Stopping…" can't be picked. Kept in the address                                                                                                               |
| Type     | Filter | Optional    | **Any type** (the default), Mock job, Charge, Import, Images, AI enrichment or Summary. Mock job and Charge only in a dashboard built with test jobs on (local runs and demos), never in production. One at a time. Kept in the address                                                                                                        |
| Type     | Column | Always      | The job's type, as in the Type filter. A link to the job's page                                                                                                                                                                                                                                                                                |
| Status   | Column | Always      | Waiting · Retrying, with "Attempt {n} failed: {reason}" · Running, with "Attempt {n} of {max}" once an attempt has failed · Stopping…, when a stop was asked and the job hasn't stopped yet · Done · Failed · Cancelled                                                                                                                        |
| Progress | Column | Conditional | "{done} of {total}", with a bar while the job is waiting or running; a finished job keeps the figures without the bar. "{n} rows read" or "{n} processed" when the job reports no total; "Stopped at …" for a failed or cancelled job. The job's own progress message, when it has one, shows under it. Empty when the job reports no progress |
| Attempts | Column | Always      | "{n} of {max}". Never shows more than the maximum                                                                                                                                                                                                                                                                                              |
| Created  | Column | Always      | How long ago the job was created ("3 minutes ago"), moving on each minute. Hovering it, or focusing it with the keyboard, shows the date and time                                                                                                                                                                                              |
| Pipeline | Column | Conditional | **View pipeline**, a link to the pipeline the job belongs to. Empty for a job outside a pipeline                                                                                                                                                                                                                                               |

## States & messages

| State        | When                                                                   | What the user sees                                                                                                                                                                                                                                                  |
| ------------ | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading      | the page opens, or a filter changes                                    | placeholder rows in the shape of the list; screen readers hear "Loading jobs…"                                                                                                                                                                                      |
| Loading more | **Load more** is pressed                                               | a spinner in the button, which can't be pressed again until the jobs arrive                                                                                                                                                                                         |
| Refreshing   | a job changes, so the list is asked again                              | **Load more** shows a spinner; a press meanwhile loads the older jobs as soon as the list is in                                                                                                                                                                     |
| Empty        | the account has no jobs, and no filter is set                          | "No jobs yet" — "Start an import and its jobs show up here as they run." and the **Start an import** button                                                                                                                                                         |
| Empty        | a filter is set and no job matches it                                  | "No jobs match these filters" — "Try another status or type, or clear the filters." and the **Clear filters** button                                                                                                                                                |
| Error        | Relay answers with an unexpected error                                 | "Something went wrong. Please try again.", then "Reference: {reference}" with a copy button, and **Retry**                                                                                                                                                          |
| Error        | too many requests                                                      | "Too many requests — try again in {N} s." ("… in {M} min." for 2 minutes or more), counting down, the reference, and **Retry**, which can't be pressed until the wait ends; then, or when no wait is given, "Too many requests — try again shortly." with **Retry** |
| Error        | Relay is unavailable                                                   | "Can't reach Relay. Check your connection.", the reference, and **Retry**                                                                                                                                                                                           |
| Error        | Relay doesn't answer at all                                            | "Can't reach Relay. Check your connection." and **Retry**, with no reference                                                                                                                                                                                        |
| Error        | loading older jobs fails                                               | the jobs already shown stay; the error, its reference and **Retry** show under them, and **Load more** asks for the same jobs again, or, after too many requests, can't be pressed until the wait ends; then screen readers hear "You can try again now."           |
| Ignored      | the address holds a filter value the dashboard doesn't know (mistyped) | the list shows as if that filter weren't there, and its filter reads **Any status** or **Any type**                                                                                                                                                                 |
| Ignored      | the address asks for Mock job or Charge where test jobs are off        | the same: the list shows every type, and the Type filter reads **Any type**                                                                                                                                                                                         |

**Retry** loads the list again. The table is announced to screen readers as "Jobs". Each job's
type link adds its status and when it was created for them ("Import, Running, created 3 minutes
ago"), and each **View pipeline** names its row ("View pipeline for the Import job created 3
minutes ago"). After a filter change, what the list now shows is read out to them once it loads ("2 jobs
shown, more to load.", "No jobs to show.").

## Known limitations

- One status and one type at most: the list can't show, for example, Failed and Cancelled together.
- No filter by date, by pipeline, or by text; no other order than newest first.
- No total: the page never says how many jobs there are, only whether there are more to load.
- "Retrying" and "Stopping…" can't be filtered on: they are Waiting and Running jobs to Relay.
- Relay sends the account's jobs at most 300 times a minute, every open tab together, and each
  page of the list counts once; past that, the "Too many requests" message counts the wait down, and
  **Retry** works again once it ends.
- A mistyped filter in the address stays in the address, ignored, until that filter is changed or
  the filters are cleared. So does a Mock job or Charge filter where test jobs are off.
- Where test jobs are off, mock jobs and charges made earlier still show in the list, with their
  type, but the list can't be narrowed to them.

## For developers

- **Code:** `src/_pages/jobs` composes `JobsTable` (`src/widgets/jobs-table`) with the page's own
  `JobsFilterBar` and the two empty states (`ui/jobs-empty-state.tsx`). The filters come from
  `useJobsFilters` (`model/use-jobs-filters.ts`): nuqs `useQueryStates` with
  `parseAsStringLiteral(JOB_STATUSES)` and `parseAsStringLiteral(pickableJobTypes())`. Route file
  `app/(dashboard)/jobs/page.tsx`.
- **Data:** `useJobs` (`src/entities/job`) → the `getJobs` infinite query, `GET /jobs` with
  `status`, `type` and `cursor` (the API's default `limit`, 20). It provides `{Job,'LIST'}`. Each
  filter pair is its own cache entry, so a change starts from the first page. Nothing is written.
- **Live rows (JOBS-04).** This page has no socket code: the realtime connection
  (`src/app/providers/realtime/realtime-connection.ts`) runs `applyJobEvent`, which patches a row
  in place when its status is unchanged and otherwise (a new status, or a job no loaded list holds)
  schedules `{Job,'LIST'}` through the invalidation batcher. That tag's window is one second per
  loaded page of every cached job list (each `getJobs` entry, added up; the dead letters have a
  tag and a window of their own), and
  at least one second (`src/app/providers/realtime/invalidation-window.ts`,
  `src/shared/config/realtime.ts`): the first event starts it, later ones don't push it back.
  Rules: [`docs/specs/realtime.md`](../specs/realtime.md).
- **Spec:** none; the page has no multi-step or irreversible flow.
- **Gotchas:**
  - The address holds the API's values, not the UI names: `/jobs?status=DEAD_LETTERED&type=import.csv`.
    `?status=FAILED` is unknown and dropped. An unknown value parses to `null` and is never sent, as
    the strict query would answer `400 VALIDATION_FAILED`. Clearing sets both keys to `null`, which
    removes unknown values too.
  - Which empty state shows depends on the parsed filters, so `?status=bogus` with no jobs shows "No
    jobs yet", not the no-match state.
  - "Any" is the Select value `any`: Radix Select refuses an empty item value.
  - Rows use `JobProgressBar bar="while-moving"`: a final job's row keeps its figures and drops the
    bar. The pipeline stages keep the default (`always`), where a finished bar shows how far a
    stage got.
  - URL writes use nuqs's defaults: `history: 'replace'`, shallow.
  - The Type filter and its parser take `pickableJobTypes()` (`src/entities/job`), not
    `JOB_TYPES`: without `NEXT_PUBLIC_TEST_JOB_TYPES=true` it leaves out `MOCK` and `CHARGE`, so
    `?type=MOCK` parses to `null` like any unknown value and never reaches the API, which would
    answer `400 VALIDATION_FAILED` without its own `TEST_JOB_TYPES`. Labels still cover every type.
