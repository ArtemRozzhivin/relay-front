---
routes:
  - /pipelines
page: pipelines
status: real
---

# Pipelines

## Purpose

Lists every Import and enrich run of the account, newest first, so its owner can see which are
still running, which finished, and how far each one got with AI enrichment and images, then open
any of them.

## Access

Signed-in users only. Each account sees its own pipelines, whether they were started from the
dashboard or with the account's API keys. A signed-out visitor is sent to Sign in and comes back to
this page, filter included, after signing in.

## User flows

### Browse the pipelines

- **Starts from:** Pipelines in the navigation, right after Overview, or a link to this page.
- **Goal:** see the recent runs and where each one stands.
- **Steps:** read the list; press **Load more** at the bottom for older pipelines.
- **Result:** the older pipelines are added under the ones already shown. **Load more** disappears
  once the oldest pipeline is shown. Screen readers hear how many came ("Loaded 20 more.", with
  "Nothing more to load." after the last ones); when it disappears, focus moves to the last row's
  **View pipeline**.
- **Next:** open a pipeline.
- **Blocked when:** —

### Filter by status

- **Starts from:** the Status filter above the list.
- **Goal:** find the running pipelines, or the ones that finished in a given way.
- **Steps:** pick Running, Completed, Completed with errors or Failed. **Any status** removes the
  filter.
- **Result:** the list starts again from the newest pipeline with that status. The filter is kept in
  the page's address, so a filtered list survives a reload and can be bookmarked or shared.
- **Next:** open a pipeline, pick another status, or clear the filter.
- **Blocked when:** one status at a time; there is no date or text filter.

### Clear the filter when nothing matches

- **Starts from:** the "No pipelines match this filter" message.
- **Goal:** get back to the whole list.
- **Steps:** press **Clear filters**.
- **Result:** the status is removed from the page and its address, and every pipeline shows again.
  Focus moves to the Status filter.
- **Next:** browse or filter again.
- **Blocked when:** —

### Open a pipeline

- **Starts from:** a row of the list.
- **Goal:** see one run in full: its stages, its summary and its failed batches.
- **Steps:** press **View pipeline** in the row.
- **Result:** the pipeline's page opens.
- **Next:** —
- **Blocked when:** —

### Start an import

- **Starts from:** **New import** at the top of the page, or **Start an import** in the "No
  pipelines yet" message.
- **Goal:** start a new run.
- **Steps:** press the button.
- **Result:** New import opens. A run started there with **Import and enrich** shows up at the top
  of this list.
- **Next:** upload a CSV file.
- **Blocked when:** —

## What's on the page

The title "Pipelines", a note under it, "Every Import and enrich run, newest first, with how far
each one got.", and **New import** beside the title. Then the Status filter, and the list of
pipelines, newest first: each row shows when the pipeline was created, its status, its stages on
a small relay track, the products its import saved and the rows it rejected, and **View
pipeline**. The track is the pipeline's shape: Import, which splits into AI enrichment and Images,
which meet again at the Summary. Each stage is told apart by its shape as well as its colour: an
amber dot while it moves, which pulses twice when it starts and again whenever its status changes
(never when the computer asks for reduced motion); a green dot with the work done; a red cross when
it failed; a dot split down the middle, half green and half red, when some of its batches failed; a
grey square for a cancelled import; an empty ring while it waits; and a dashed ring when it had
nothing to do or never started. **Load more** sits
under the list while older pipelines remain. The list never says how many pipelines there are in
total.

While the page is open, the list follows its pipelines live: when a job of a pipeline moves (a
batch starts, makes progress, finishes or fails), the list reloads by itself within a few seconds;
the more pages are loaded, the longer it waits between reloads. A pipeline started meanwhile, here
or anywhere else, appears at the top.

The browser tab reads "Pipelines · Relay".

## Fields, filters & statuses

| Name         | Type   | Required    | Rules / meaning                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------ | ------ | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status       | Filter | Optional    | **Any status** (the default), Running, Completed, Completed with errors or Failed. One at a time. Kept in the address                                                                                                                                                                                                                                                                                                                                                                                                      |
| Created      | Column | Always      | How long ago the pipeline was started ("3 minutes ago"), moving on each minute. Hovering it, or focusing it with the keyboard, shows the date and time                                                                                                                                                                                                                                                                                                                                                                     |
| Status       | Column | Always      | **Running**, **Completed**, **Completed with errors** or **Failed**, as on the pipeline's page. "Summary step failed" under Running when the last step, which writes the summary, failed                                                                                                                                                                                                                                                                                                                                   |
| Stages       | Column | Always      | The four stages on a mini relay track, with no words. Hovering it, or focusing it with the keyboard, lists each stage's state, as on the pipeline's page, and for AI enrichment and Images their batches: "AI enrichment Running, 2 of 6 batches done" (", {n} failed" when some failed; "{done} batches done so far" while images are still being made). Once the pipeline has finished, the Summary, the step that writes the status, reads Done and says what it wrote: "Summary Done, recorded the pipeline as failed" |
| Imported     | Column | Conditional | The products the import saved, once the pipeline has finished. Empty while it runs, and for a Failed pipeline, whose import saved nothing                                                                                                                                                                                                                                                                                                                                                                                  |
| Invalid rows | Column | Conditional | The rows the import rejected, under the same condition. Which rows and why: on the pipeline's page                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Details      | Column | Always      | **View pipeline**, a link to the pipeline's page                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

## States & messages

| State        | When                                                             | What the user sees                                                                                                                                                                                                                                                  |
| ------------ | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading      | the page opens, or the filter changes                            | placeholder rows in the shape of the list; screen readers hear "Loading pipelines…"                                                                                                                                                                                 |
| Loading more | **Load more** is pressed                                         | a spinner in the button, which can't be pressed again until the pipelines arrive                                                                                                                                                                                    |
| Refreshing   | a pipeline's job moves, so the list is asked again               | **Load more** shows a spinner; a press meanwhile loads the older pipelines as soon as the list is in                                                                                                                                                                |
| Empty        | the account has no pipelines, and no filter is set               | "No pipelines yet" — "Start an Import and enrich, and each run shows up here as it goes." and the **Start an import** button                                                                                                                                        |
| Empty        | a status is picked and no pipeline has it                        | "No pipelines match this filter" — "Try another status, or clear the filters." and the **Clear filters** button                                                                                                                                                     |
| Error        | Relay answers with an unexpected error                           | "Something went wrong. Please try again.", then "Reference: {reference}" with a copy button, and **Retry**                                                                                                                                                          |
| Error        | too many requests                                                | "Too many requests — try again in {N} s." ("… in {M} min." for 2 minutes or more), counting down, the reference, and **Retry**, which can't be pressed until the wait ends; then, or when no wait is given, "Too many requests — try again shortly." with **Retry** |
| Error        | Relay is unavailable                                             | "Can't reach Relay. Check your connection.", the reference, and **Retry**                                                                                                                                                                                           |
| Error        | Relay doesn't answer at all                                      | "Can't reach Relay. Check your connection." and **Retry**, with no reference                                                                                                                                                                                        |
| Error        | loading older pipelines fails                                    | the pipelines already shown stay; the error, its reference and **Retry** show under them, and **Load more** asks for the same pipelines again, or, after too many requests, can't be pressed until the wait ends; then screen readers hear "You can try again now." |
| Ignored      | the address holds a status the dashboard doesn't know (mistyped) | the list shows as if no filter were set, and the filter reads **Any status**                                                                                                                                                                                        |

**Retry** loads the list again. The table is announced to screen readers as "Pipelines", and each
**View pipeline** names its row for them ("View pipeline for the pipeline started 3 minutes ago").
Each row's track is an image named with every stage's state ("Import: Done. AI enrichment: Running,
2 of 6 batches done. Images: Done, 3 of 3 batches done. Summary: Waiting."). After a filter change, what the list
now shows is read out to them once it loads ("2 pipelines shown, more to load.", "No pipelines to
show.").

## Known limitations

- One status at a time; no filter by date, file or text, and no other order than newest first.
- No total: the page never says how many pipelines there are, only whether there are more to load.
- A row's track counts the stages' batches, not their products: how many products were enriched or
  imaged, and the AI cost, are on the pipeline's page.
- The list follows its pipelines by reloading the loaded pages, each counting as one request
  against the account's 300 a minute, shared by every open tab; that is why a busy run moves the
  rows every few seconds rather than at once. Past the limit, "Too many requests" counts the wait
  down, and **Retry** works again once it ends.
- A mistyped status in the address stays there, ignored, until the filter is changed or cleared.

## For developers

- **Code:** `src/_pages/pipelines` — `PipelinesPage` (`ui/pipelines.tsx`) composes the page's own
  `PipelinesFilterBar`, `PipelinesTable` and the two empty states (`ui/pipelines-empty-state.tsx`).
  Each `PipelineRow` draws `RelayTrack size="mini"` from `src/widgets/pipeline-stages`, built on the
  pipeline page's stage derivation. The filter comes from
  `usePipelinesFilters` (`model/`): nuqs `useQueryState('status', parseAsStringLiteral(PIPELINE_STATUSES))`.
  Route file `app/(dashboard)/pipelines/page.tsx`. The navigation entry sits right after Overview in
  `src/widgets/app-shell/config/nav-items.ts`; `activeNavHref`'s longest-match rule makes it the
  current entry on `/pipelines/[id]` too.
- **Data:** `useGetPipelines` (`src/entities/pipeline`) → the `getPipelines` infinite query,
  `GET /pipelines` with `status` and `cursor` (the API's default `limit`, 20). It provides
  `{Pipeline,'LIST'}` only, never a tag per row. Each status is its own cache entry, so a change
  starts from the first page. `startPipeline` invalidates `{Pipeline,'LIST'}` with the job list.
  Nothing is written from this page.
- **Live updates:** the page has no socket code. The realtime provider's R11 schedules
  `{Pipeline,'LIST'}` through the invalidation batcher on every `job.updated` whose `pipelineId` is
  a string (`refreshPipelineListOnJobEvent`); an event without one moves no row. The tag's window
  is one second per loaded page of every cached pipelines list (`selectLoadedPipelineListPages`),
  and at least one second. Every connect invalidates `Pipeline`, which covers the list
  ([`docs/specs/realtime.md`](../specs/realtime.md)).
- **Spec:** [`docs/specs/pipeline.md`](../specs/pipeline.md) § On the relay track (the Stages
  column); the page only reads.
- **Gotchas:**
  - The address holds the API's values: `/pipelines?status=COMPLETED_WITH_ERRORS`. An unknown value
    parses to `null` and is never sent, as the strict query would answer `400 VALIDATION_FAILED`.
  - Which empty state shows depends on the parsed filter, so `?status=bogus` with no pipelines shows
    "No pipelines yet", not the no-match state.
  - Imports and the current-pipeline lookup (overview, New import, Products) still read pipelines
    one by one through `GET /pipelines/:id`; they don't use this list.
