---
routes:
  - /imports
page: import-history
status: partial
---

# Imports

## Purpose

Lists the account's CSV imports, newest first, so its owner can see at a glance what each one did:
how many rows it imported, how many were invalid, and where it stands. Each import leads to its
pipeline, or to its own job page when it ran alone.

## Access

Signed-in users only. Each account sees its own imports, whether they were started from the
dashboard or with the account's API keys. A signed-out visitor is sent to Sign in and comes back to
this page after signing in.

## User flows

### Browse the imports

- **Starts from:** Imports in the navigation, or a link to this page.
- **Goal:** see what the recent imports did.
- **Steps:** read the list, 20 imports at a time; press **Load more** at the bottom for the next 20
  older ones.
- **Result:** the older imports are added under the ones already shown, each with its status.
  **Load more** disappears once the oldest import is shown. Screen readers hear how many came
  ("Loaded 20 more.", or "Loaded {n} more. Nothing more to load." once the oldest came); when it
  disappears, focus moves to the last row's **View pipeline** or **View job**.
- **Next:** open an import's pipeline or job.
- **Blocked when:** —

### Open an import's pipeline or job

- **Starts from:** a row of the list.
- **Goal:** see one import in full.
- **Steps:** press **View pipeline** on an Import and enrich row, or **View job** on an Import only
  row.
- **Result:** the pipeline's page, or the import job's page, opens.
- **Next:** —
- **Blocked when:** —

### Retry a status that didn't load

- **Starts from:** a row reading "Couldn’t load its pipeline."
- **Goal:** see that import's pipeline status after all.
- **Steps:** press **Retry** in that row.
- **Result:** only that row's pipeline is asked for again; when it answers, the row shows its
  status. Focus stays in that cell. The rest of the page doesn't change.
- **Next:** —
- **Blocked when:** the pipeline doesn't exist or isn't the account's: the row says so and offers no
  **Retry**. **View pipeline** stays in the row either way.

### Start the first import

- **Starts from:** the "No imports yet" message, under an upload icon.
- **Goal:** import a first catalogue.
- **Steps:** press **Start an import**.
- **Result:** New import opens.
- **Next:** upload a CSV file.
- **Blocked when:** —

## What's on the page

The title "Imports", with "Every CSV you’ve imported, newest first, with how each run went.", and
**New import** on the right. Below comes the list, in a panel: each row shows when the import was
created (in bold, the row's subject), the kind of import, its status, the rows it imported and the
invalid rows, the file in grey, and a link to open it. A running import's status is the only amber
on the page. **Load more** sits at the foot of the panel while older imports remain. The page never says how many imports
there are in total.

Nothing loads by itself except live news: when an import changes status or a new one starts, the
list reloads within a few seconds, as on Jobs, and a running pipeline's status is asked for again
while its jobs report progress. Older imports load only on **Load more**.

The browser tab reads "Imports · Relay".

## Fields, filters & statuses

| Name         | Type   | Required    | Rules / meaning                                                                                                                                                                                                       |
| ------------ | ------ | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Created      | Column | Always      | How long ago the import was started ("3 minutes ago"), moving on each minute. Hovering it, or focusing it with the keyboard, shows the date and time                                                                  |
| Kind         | Column | Always      | **Import and enrich**: the import started a pipeline, which goes on to AI enrichment and images. **Import only**: the import ran alone                                                                                |
| Status       | Column | Always      | Import and enrich: the pipeline's status, **Running**, **Completed**, **Completed with errors** or **Failed**. Import only: the import's own status, Waiting, Retrying, Running, Stopping…, Done, Failed or Cancelled |
| Imported     | Column | Conditional | The rows the import saved, once it finished successfully. Empty while it waits or runs, and for an import that failed or was cancelled                                                                                |
| Invalid rows | Column | Conditional | The rows the import rejected, under the same condition. Which rows and why: on the import's job page                                                                                                                  |
| File         | Column | Conditional | The name Relay stored the uploaded file under, e.g. `3f2a9c4e-….csv`. Relay doesn't keep the name the file had on the computer                                                                                        |
| Details      | Column | Always      | **View pipeline** (Import and enrich) or **View job** (Import only)                                                                                                                                                   |

## States & messages

| State          | When                                                            | What the user sees                                                                                                                                                                                                                                                                                                                                                        |
| -------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading        | the page opens                                                  | placeholder rows in the shape of the list; screen readers hear "Loading imports…"                                                                                                                                                                                                                                                                                         |
| Loading status | a row's pipeline is being looked up, also after its **Retry**   | a placeholder in that row's Status; screen readers read "Loading its pipeline…"                                                                                                                                                                                                                                                                                           |
| Loading more   | **Load more** is pressed                                        | a spinner in the button, which can't be pressed again until the imports arrive                                                                                                                                                                                                                                                                                            |
| Refreshing     | an import changes, so the list is asked again                   | **Load more** shows a spinner; a press meanwhile loads the next imports as soon as the list is in                                                                                                                                                                                                                                                                         |
| Empty          | the account has no imports                                      | "No imports yet" — "Imports you start show up here, newest first, with how many rows each one imported." and the **Start an import** button                                                                                                                                                                                                                               |
| Error          | the list can't be loaded                                        | "Something went wrong. Please try again.", then "Reference: {reference}" with a copy button, and **Retry**. Also "Can't reach Relay. Check your connection.", or "Too many requests — try again in {N} s." ("… in {M} min." for 2 minutes or more) counting down, with **Retry** that can't be pressed until the wait ends; then "Too many requests — try again shortly." |
| Error          | loading older imports fails                                     | the imports already shown stay; the error, its reference and **Retry** show under them, and **Load more** asks for the same imports again, or, after too many requests, can't be pressed until the wait ends; then screen readers hear "You can try again now."                                                                                                           |
| Row error      | one row's pipeline can't be looked up                           | in that row only: "Couldn’t load its pipeline.", the error (as above), "Reference: {reference}" with a copy button when there is one, and **Retry**. Every other row keeps its status, and the list stays                                                                                                                                                                 |
| Row error      | the row's pipeline doesn't exist, or belongs to another account | "Couldn’t load its pipeline." and "This pipeline doesn't exist, or isn't yours.", with no **Retry**                                                                                                                                                                                                                                                                       |

**Retry** under the list loads the list again; **Retry** in a row asks for that row's pipeline only.
The table is announced to screen readers as "Imports". A row's **View job** or **View pipeline**
names its import for them ("View pipeline for products.csv, started 3 minutes ago").

## Known limitations

- The page reads the imports and then asks for each Import and enrich pipeline on its own: Relay's
  list of pipelines doesn't line up with the imports page by page. A page of 20 imports therefore costs up to 21 requests: one for the
  imports and one per pipeline. Each **Load more** costs up to 21 more, and only for the new
  imports: pipelines already shown are never asked for again. These requests come out of the
  account's 300 a minute, shared by every open tab; that is why older imports load only on **Load
  more**, never by themselves. Past the limit, "Too many requests" counts the wait down in the list or
  in the rows, and their **Retry** works again once it ends.
- When the live connection comes back after a drop, the list reloads and every pipeline shown is
  asked for again: up to one request per loaded page of imports plus one per Import and enrich row.
- While a pipeline runs, its status is asked for again after each piece of job news, about once a
  second.
- No total, no filter, no search, and no other order than newest first.
- Relay doesn't keep the uploaded file's own name: the File column shows the name Relay stored it
  under, the same for every kind of import.
- Imported and invalid rows come from the import itself. The AI enrichment and image results of an
  Import and enrich run are on its pipeline page.

## For developers

- **Code:** `src/_pages/import-history`. `ImportHistoryPage` (`ui/import-history.tsx`) lists the
  imports; each `ImportRow` (`ui/import-row.tsx`) with a `pipelineId` mounts
  `ImportPipelineStatus` (`ui/import-pipeline-status.tsx`), the M1 workaround, marked
  `TODO(M1)`: `GET /pipelines` exists now, but its pages don't line up with the imports', so each
  row still reads its own pipeline. The file name and counts come from `lib/import-row-view.ts`; copy
  and the page size from `config/`. Route file `app/(dashboard)/imports/page.tsx`. The navigation
  entry "Imports" sits in the Catalogue group, before New import, in
  `src/widgets/app-shell/config/nav-items.ts`; `activeNavHref`'s
  longest-match rule keeps `/imports/new` on New import alone.
- **Data:** `useJobs({ type: 'import.csv' }, { limit: 20 })` (`@/entities/job`) → the `getJobs`
  infinite query, `GET /jobs?type=import.csv&limit=20`, providing `{Job,'LIST'}`. It is its own cache
  entry, apart from the `limit=5` lookup of `find-current-pipeline`. Per Import and enrich row,
  `useGetPipeline(pipelineId)` (`@/entities/pipeline`) → `GET /pipelines/:id`, providing
  `{Pipeline,id}` and cached by id, so a re-render or **Load more** never asks again for a pipeline
  already loaded. Nothing is written. No polling and no prefetch; the store sets up no refetch on
  focus or reconnect.
- **Live updates:** the page has no socket code. The realtime provider's R5 refetches
  `{Job,'LIST'}` (every loaded page) when a job changes status, R8 refetches each cached unfinished
  pipeline on any job event, and every connect invalidates `Job`, `Pipeline` and `Product`
  ([`docs/specs/realtime.md`](../specs/realtime.md)). A row's first pipeline read that job events
  or a reconnect overtook is read again while the pipeline is unfinished, up to 3 times
  (`rereadWhileOvertaken` in `src/entities/pipeline/api/pipeline.ts`); a final pipeline never is.
- **Spec:** none; the page only reads.
- **Gotchas:**
  - The pipeline GETs happen only for mounted rows, so the N+1 stays bounded by the loaded rows.
    Don't prefetch the next page or its pipelines.
  - A row shows its lookup error before any cached pipeline: a failed refetch keeps the last
    pipeline in the cache.
  - Row errors are `ErrorState size="compact"`, which carries no `role="alert"`: a rate limit can
    fail up to 20 rows at once. Its countdown is `aria-live="off"`, so a wait isn't read out on
    each tick.
  - `PIPELINE_NOT_FOUND` hides the row's **Retry**; the link to the pipeline stays.
