# Dead-letter re-drive

## Summary

The failed-jobs view (`/failed`) sends dead letters back to work: one at a time (**Retry**, or
**Start over** for an import), or every one that matches the view's filters at once (**Retry
all**). Neither can be undone: a re-driven job loses its error, result and progress, and Retry all
can send thousands of jobs back in one go. Retry all is also a loop of calls against a route that
allows only 10 a minute, and it runs into the account's caps on unfinished jobs.

What the API does is in [`api.md` → `POST /jobs/retry`](../relay/api.md#post-jobsretry--re-drive-dead-letters-in-bulk)
and [`domain.md` → Retrying a failed job](../relay/domain.md#retrying-a-failed-job); this spec
says what the dashboard does about it. Retry and Start over on one job are specified in
[`job-actions.md`](job-actions.md).

Covers FAIL-03, FAIL-07..11 and FAIL-15..17, with FAIL-05/06 and JOB-08/10 through
`job-actions.md` ([`docs/requirements.md`](../requirements.md)); SPEC-05.

## Actors & permissions

- **Signed-in user** — re-drives their own dead letters only. The API scopes every filter to the
  account; roles make no difference.
- **Another tab, or the user's own script with an API key** — may re-drive the same jobs first,
  and spends the same 10-a-minute counter. The API re-drives a job only while it is still
  `DEAD_LETTERED`, so two overlapping runs never send one job back twice; this tab sees `remaining`
  shrink and its run ends sooner.
- **The workers** — run the re-driven jobs again. A job that fails again gets a new `finishedAt`,
  later than the run's fixed end, so the run that sent it back doesn't take it again.

## Preconditions

- Signed in ([`session.md`](session.md)); a `401` is the base query's to handle.
- On `/failed`, one reason tab is selected, so the filter always has its `errorCode`. The page
  holds `type`, `from` and `to` in the URL and has already checked `from < to`; it disables Retry
  all while a date input is half typed, so the filter never lacks a bound the inputs show.

## Flow

### 1. Counts per reason (on open)

1. When `/failed` opens, the page asks for every reason's count in one read:
   `GET /jobs/dead-letters/counts` with the page's `type`, `deadLetteredFrom` and `deadLetteredTo`,
   never `errorCode` (Relay refuses it) → `byErrorCode` and `total`. It is a GET on the
   300-a-minute baseline: opening the page spends nothing of the re-drive's 10 a minute.
2. The counts follow the type and the dates; the tab plays no part. A type or date change reads
   them again; picking a tab doesn't.
3. Every opening reads the counts again, showing those still cached meanwhile: the unfiltered
   ones stay cached under the sidebar's badge for as long as the app is open, so a copy that
   missed a change would otherwise never be read again. Counts that loaded and then failed a
   refresh keep their numbers. They provide `{Job,'DEAD_LETTERS'}`, so they refetch with the
   list: on socket events for jobs joining or leaving the dead letters, a re-drive done elsewhere
   included (batched, [`realtime.md`](realtime.md)), and after every successful re-drive, one
   job's or a loop call's. **Refresh counts** asks again.
4. A `429` on the counts, answered while the page is open, shows the wait copy and disables
   **Refresh counts** until `Retry-After` has passed, or until the counts load after all. A `429`
   cached from an earlier visit shows only what is left of its wait, counted from when it was
   answered (`receivedAt`).

### 2. Retry one job

Each row's **Retry** (and **Start over** on an import) is `RetryJobButton`:
[`job-actions.md` → Retry and Start over](job-actions.md#2-retry-and-start-over). A job that
leaves the dead letters disappears from the list through the socket ([`realtime.md`](realtime.md)).

### 3. Retry all

1. The user clicks **Retry all**. The filter is the tab's `errorCode` plus the page's `type`,
   `deadLetteredFrom` and `deadLetteredTo`, as the page holds them.
2. **A fresh counts read.** `GET /jobs/dead-letters/counts` with the filter less its `errorCode`,
   never the cached answer. Meanwhile the button reads **Checking…** and can't be pressed; it
   keeps focus, so the dialog gives focus back to it. The read shares the page's cache entry, so
   the tabs take its numbers too, and its failure is theirs: the counts show it (the alert under
   the tabs, or the wait beside **Refresh counts**), and Retry all shows nothing of its own and
   can be pressed again, or once that wait has passed. If the tab's reason counts 0, the button
   says "No failed jobs match these filters." and nothing more is sent.
3. **The end of the window is fixed.** `deadLetteredTo` becomes the earlier of the filter's own end
   and the read's `settledBefore`: Relay stamps `finishedAt` before the write commits, and
   `settledBefore` is Relay's own instant before which every such write has committed (about 8 s
   back by its clock). It stays that value for the window's count and for every call of the run,
   Resume included. If the window is then empty (its start isn't before that end), nothing more
   is sent and the button says "No failed jobs match these filters."
4. **The window's count:** a second `GET /jobs/dead-letters/counts` with that filter less its
   `errorCode`, still **Checking…**. Its `byErrorCode` for the tab's reason is the dialog's number:
   the exact size of the fixed set, which the tab's count isn't (it includes the last seconds).
   When the filter's own end is the fixed one, the first read already counted that window and its
   number serves. It is its own cache entry, so the tabs keep the first read's numbers, and the
   button shows its failure itself. 0 → "No failed jobs match these filters." and no dialog.
   Nothing is POSTed before **Start retrying**.
   Both reads hold their entry while they are out: dead letters changing meanwhile (jobs still
   failing, a row's **Retry**, a reconnect) refetch it rather than drop it, so the read still
   answers. A check that throws all the same (an answer missing a field) toasts the shared copy
   and offers **Retry all** again.
5. A count above 0 → a dialog titled "Retry {count} failed jobs?" ("Retry 1 failed job?"), with
   "Each job resumes where it stopped. Jobs that fail from now on aren't included, and retried
   pipeline batches count against your limits, so some may have to wait for running jobs to
   finish." and **Back** / **Start retrying**. **Back**, Escape or the close button send nothing.
6. **Start retrying** starts the loop: `POST /jobs/retry` with the same filter (the same fixed
   `deadLetteredTo`) and `limit: 500`, a JSON number. The button
   reads **Retrying…** and can't be pressed, with "Retried {n} so far" beside it. That count isn't
   read out as it moves: screen readers hear "Retrying…" when the run starts and its outcome
   (steps 8 and 9) when it ends.
7. The loop calls again while the last answer has `remaining > 0` **and** `redriven > 0`.
8. It ends:
   - `remaining: 0` → "Retried {n} failed jobs." ("Retried 1 failed job.")
   - `redriven: 0` with `remaining > 0` → the caps are full: "Retried {n} failed jobs.
     {remaining} more can be retried once running jobs finish." (only the second sentence when
     nothing was retried). No `429` comes with this, and the loop doesn't try again.
   - Either way **Retry all** is offered again; every successful call has already refetched the
     counts through `{Job,'DEAD_LETTERS'}`.
9. It stops early:
   - `429 TOO_MANY_REQUESTS` → "Stopped. Retried {n} so far." with "Too many requests — try again
     in {n} s." counting down (in minutes from 2 minutes). Screen readers hear both once, with the
     first number, and not the countdown. The button turns **Resume**, which can't be pressed until
     the wait is over. Nothing is sent until the user clicks **Resume**, which carries the loop on
     with the same filter and `deadLetteredTo`, adds to the same count and counts nothing again.
   - `429` without a `Retry-After` the browser can read (a proxy that drops it) → "Stopped.
     Retried {n} so far. Too many requests — try again shortly." and **Resume** at once.
   - No answer at all → "Stopped. Retried {n} so far." and the toast "Can't reach Relay. Check your
     connection." **Resume** at once.
   - Any other failure → "Stopped. Retried {n} so far." and the toast with the shared copy
     ("Something went wrong. Reference: {requestId}" for a `5xx`). **Resume** at once.

## States & transitions

| From                              | Event                                      | To                       | Side effects                                                                                                                                                                                      |
| --------------------------------- | ------------------------------------------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Retry all                         | Click                                      | Checking… (busy)         | A fresh counts read, without `errorCode`                                                                                                                                                          |
| Checking…                         | Counts: the reason has none                | Nothing to retry         | —                                                                                                                                                                                                 |
| Checking…                         | Counts: the window ending at them is empty | Nothing to retry         | —                                                                                                                                                                                                 |
| Checking…                         | Counts answered                            | Checking…                | The window's count: a counts read with `deadLetteredTo` fixed at the earlier of the filter's end and `settledBefore`; none when that is the filter's end                                          |
| Checking…                         | The window counts none of the reason       | Nothing to retry         | —                                                                                                                                                                                                 |
| Checking…                         | The window counts some                     | Dialog open              | —                                                                                                                                                                                                 |
| Checking…                         | `429 TOO_MANY_REQUESTS`                    | Retry all, disabled      | Wait copy for `Retry-After`, read out once; no toast. On the page's counts read, the counts show the wait instead                                                                                 |
| Checking…                         | `429` without a readable `Retry-After`     | Retry all                | "Too many requests — try again shortly."; no toast                                                                                                                                                |
| Checking…                         | Any other failure                          | Retry all                | Toast                                                                                                                                                                                             |
| Dialog open                       | Back, Escape, close; or the filter changes | Retry all                | —                                                                                                                                                                                                 |
| Dialog open                       | Start retrying                             | Retrying… (busy)         | Loop call                                                                                                                                                                                         |
| Retrying…                         | `remaining > 0`, `redriven > 0`            | Retrying…                | Next loop call; the dead-letter list, the counts and pipelines on screen refetch                                                                                                                  |
| Retrying…                         | `remaining: 0`                             | Done                     | —                                                                                                                                                                                                 |
| Retrying…                         | `redriven: 0`, `remaining > 0`             | Caps full                | —                                                                                                                                                                                                 |
| Retrying…                         | `429 TOO_MANY_REQUESTS`                    | Stopped, Resume disabled | Wait copy for `Retry-After`, read out once with "Stopped."; no toast                                                                                                                              |
| Retrying…                         | `429` without a readable `Retry-After`     | Stopped                  | "Stopped. Retried {n} so far. Too many requests — try again shortly."; no toast                                                                                                                   |
| Retrying…                         | No answer, or any other failure            | Stopped                  | Toast                                                                                                                                                                                             |
| Checking…                         | The button unmounts or is hidden           | Retry all                | A counts read's answer is dropped; nothing more is sent                                                                                                                                           |
| Retrying…                         | The button unmounts or is hidden           | Stopped                  | The call in flight completes on the server and is counted; nothing more is sent. Only a route kept hidden (`cacheComponents`, which `next.config.ts` leaves off) comes back, stopped, with Resume |
| Stopped (waiting)                 | `Retry-After` passes                       | Stopped, Resume enabled  | Nothing is sent                                                                                                                                                                                   |
| Stopped                           | Resume                                     | Retrying…                | Loop call with the same filter and `deadLetteredTo`                                                                                                                                               |
| Nothing, Done, Caps full, Stopped | The filter changes                         | Retry all                | The old run is dropped                                                                                                                                                                            |

## Rules & invariants

- **Every re-drive has a filter.** The tab's `errorCode` and the fixed `deadLetteredTo` are in
  every loop call; `RedriveFilter` requires `errorCode`. The API refuses a body without one (`400`,
  "At least one filter is required"), and an empty body would mean every dead letter the account
  has. The counts reads are the only requests without `errorCode`: Relay refuses it there.
- **The filter goes as the page holds it.** Only `deadLetteredTo` changes, once, when Retry all is
  clicked: to the earlier of the page's own end and the `settledBefore` of the counts read made on
  that click. The window's count and every loop call, Resume included, carry that same value, so
  the number in the dialog is the set being retried and jobs failing meanwhile don't join.
- **Nothing is POSTed before Start retrying.** Retry all's checks are counts reads on the
  300-a-minute baseline, so opening the dialog, and leaving it with Back, spends none of
  `POST /jobs/retry`'s 10 a minute.
- The loop goes on while `remaining > 0` and the last call's `redriven > 0`, nothing else.
- A bulk re-drive always resumes; there is no bulk Start over (Start over is per job, imports only,
  [`job-actions.md`](job-actions.md)).
- Capped types come back only as far as the account has room, and a retried pipeline batch counts
  against its cap ([`domain.md` §7](../relay/domain.md#7-per-account-limits)); what doesn't fit
  stays in `remaining`, hence the caps-full end.
- One click, one run: clicks while the counts are read or a loop is on its way send nothing,
  before the busy state has even rendered. The second click of a double click (`detail > 1`) is
  ignored even when the first one's answer has already come back.
- Retry all and Resume are one button whose label follows the phase. Whenever it can't be pressed
  (busy, waiting, or disabled by the page) it is `aria-disabled` and ignores presses, never
  `disabled`, so it keeps focus through every phase and when a run empties the list.
- **Invalidate on success only.** Each loop call that succeeds refetches the dead-letter list and
  any pipeline on screen (`{Job,'LIST'}`, `{Job,'DEAD_LETTERS'}`, `'Pipeline'`), the counts with
  the list; a failure refetches nothing
  ([`realtime.md` → Tag contract](realtime.md#tag-contract)). Re-driven jobs also leave the list
  through their `job.updated` events, batched.
- **Never:** resume after a `429` by itself, on a timer or when the wait ends. Only a click on
  **Resume**, once `Retry-After` has passed.
- **Never:** send a re-drive without a filter.
- **Never:** move `deadLetteredTo` during a run, Resume included.
- **Never:** run two loops at once from one button, or send another call once the button has
  unmounted.
- **Never:** fix the end from the browser's clock or from counts already cached: only from a
  counts read made on the click.

## Failure & edge cases

| Case                                                                                        | Expected behavior                                                                                                                                                                                                                                                                                                                                                                                      | User sees                                                                                                  |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Double click on Retry all, Resume or Start retrying                                         | The first click sends; the rest are ignored, even when its answer comes back between the two clicks                                                                                                                                                                                                                                                                                                    | One dialog, one run                                                                                        |
| The counts read says the tab's reason has none                                              | The window is not counted                                                                                                                                                                                                                                                                                                                                                                              | "No failed jobs match these filters."                                                                      |
| The filter's start is at `settledBefore` or later                                           | The window is empty, so it is not counted                                                                                                                                                                                                                                                                                                                                                              | "No failed jobs match these filters."                                                                      |
| The filter's end is later than `settledBefore`                                              | `deadLetteredTo` is `settledBefore`                                                                                                                                                                                                                                                                                                                                                                    | —                                                                                                          |
| The filter's end is `settledBefore` or earlier                                              | `deadLetteredTo` is the filter's end, unchanged                                                                                                                                                                                                                                                                                                                                                        | —                                                                                                          |
| A job failed in the 8 s or so before the click                                              | Counted on its tab, but not in this run, even once its write commits; it stays a dead letter for the next Retry all                                                                                                                                                                                                                                                                                    | It stays in the list; the dialog's number can be below the tab's                                           |
| A finish commits more than 1 s past Prisma's limits, under database pressure                | Accepted, Relay's trade-off (its D39): the job's `finishedAt` is before `settledBefore` but it commits after the window was counted, so the run can re-drive it beyond the number confirmed                                                                                                                                                                                                            | —                                                                                                          |
| The filter's own end is settled, and the counts read joined one already out                 | Accepted: the read may predate the click, so the dialog can count jobs re-driven since; it counts more than are retried, never fewer                                                                                                                                                                                                                                                                   | "Retried {n} failed jobs." below the dialog's number                                                       |
| The browser's clock is off                                                                  | No effect: the end comes from Relay's clock                                                                                                                                                                                                                                                                                                                                                            | —                                                                                                          |
| The page's counts are cached, even fresh                                                    | Read again on the click all the same: the end must be Relay's instant of that moment                                                                                                                                                                                                                                                                                                                   | Checking…                                                                                                  |
| A counts read or a loop call never answers                                                  | No client timeout is set: the button stays busy, and during a run the page locked, until the browser gives up on the request                                                                                                                                                                                                                                                                           | Checking… or Retrying…; a reload unlocks the page                                                          |
| The route is hidden mid-run and shown again                                                 | Only with `cacheComponents` on, which keeps left routes hidden under `<Activity>`; `next.config.ts` leaves it off, so today leaving unmounts the button ("The page is left mid-run"). The call in flight completes and is counted; the run stops there                                                                                                                                                 | "Stopped. Retried {n} so far." and Resume                                                                  |
| The page's counts read on the click is rate limited                                         | The counts show the wait beside **Refresh counts**, and the page keeps Retry all disabled until it passes; Retry all shows no wait of its own and toasts nothing                                                                                                                                                                                                                                       | "Too many requests — try again in 20 s." beside Refresh counts                                             |
| The window's count is rate limited                                                          | Retry all disabled for `Retry-After`; no toast; nothing more is sent                                                                                                                                                                                                                                                                                                                                   | "Too many requests — try again in 20 s." beside Retry all                                                  |
| The page's counts read on the click fails otherwise                                         | The counts show it; Retry all toasts nothing and can be pressed at once                                                                                                                                                                                                                                                                                                                                | The alert "Couldn't load the counts. …" under the tabs                                                     |
| The window's count fails otherwise                                                          | Nothing more is sent; Retry all at once                                                                                                                                                                                                                                                                                                                                                                | Toast "Can't reach Relay. Check your connection." or "Something went wrong. Reference: {requestId}"        |
| Dead letters change while Retry all counts (jobs still failing, a row's Retry, a reconnect) | The read holds its cache entry, so the invalidation refetches it instead of removing it; the read answers its counts                                                                                                                                                                                                                                                                                   | The dialog, with the count                                                                                 |
| Checking throws (an answer missing a field)                                                 | Caught: nothing more is sent                                                                                                                                                                                                                                                                                                                                                                           | Toast "Something went wrong. Please try again.", then Retry all                                            |
| A loop call is rate limited                                                                 | The loop stops; Resume disabled for `Retry-After`; nothing sent until Resume                                                                                                                                                                                                                                                                                                                           | "Stopped. Retried 500 so far." and "Too many requests — try again in 30 s."                                |
| A `429` comes without a `Retry-After` the browser can read                                  | No wait is known, so none is counted down; Retry all or Resume can be pressed at once; no toast                                                                                                                                                                                                                                                                                                        | "Too many requests — try again shortly." (after "Stopped. Retried 500 so far." mid-run)                    |
| The caps are full on the first call                                                         | The loop stops; no `429`                                                                                                                                                                                                                                                                                                                                                                               | "40 more can be retried once running jobs finish."                                                         |
| The caps fill up mid-run                                                                    | The loop stops                                                                                                                                                                                                                                                                                                                                                                                         | "Retried 500 failed jobs. 300 more can be retried once running jobs finish."                               |
| No answer to a loop call (offline, DNS, CORS)                                               | The loop stops with its count. Resume is safe: a call that did reach the API re-drove jobs that are no longer dead                                                                                                                                                                                                                                                                                     | Toast "Can't reach Relay. Check your connection." and "Stopped. Retried 500 so far."                       |
| A `5xx` on a loop call                                                                      | The loop stops with its count                                                                                                                                                                                                                                                                                                                                                                          | Toast "Something went wrong. Reference: {requestId}"                                                       |
| Another tab or a script re-drives the same jobs meanwhile                                   | They're no longer dead letters; `remaining` shrinks and the run ends sooner, with fewer retried than the dialog said                                                                                                                                                                                                                                                                                   | "Retried {n} failed jobs."                                                                                 |
| Re-driven jobs fail again during the run                                                    | Their new `finishedAt` is after the fixed end, so this run doesn't take them; they show on the list as new failures                                                                                                                                                                                                                                                                                    | —                                                                                                          |
| The filter changes while the dialog is open                                                 | The dialog closes; nothing is sent                                                                                                                                                                                                                                                                                                                                                                     | Retry all                                                                                                  |
| The filter changes while a loop runs                                                        | The loop carries on with its own filter; its result is dropped once it ends                                                                                                                                                                                                                                                                                                                            | Retrying…, then Retry all                                                                                  |
| The sidebar's Failed jobs link is followed mid-run                                          | Accepted: the page lock doesn't reach the sidebar, and the link opens `/failed` with no filters, on the first reason tab. A run on another reason tab unmounts with it: it stops after the call in flight, silently, and the page unlocks. A run on the first carries on with the filter it confirmed while the page shows the cleared filters, then its result is dropped, as when the filter changes | A run on another reason tab: the first tab and no word of the run. On the first: Retrying…, then Retry all |
| The page is left mid-run                                                                    | The call in flight completes on the server; nothing more is sent; the jobs re-driven so far stay re-driven                                                                                                                                                                                                                                                                                             | On return: the tabs count what is left, and Retry all counts the set afresh                                |
| Another tab or a script has spent the 10 a minute                                           | The counts reads go through (300 a minute) and the dialog opens; the first loop call answers `429`                                                                                                                                                                                                                                                                                                     | "Stopped. Retried 0 so far." and the wait copy; Resume once it passes                                      |
| A `429` on one reason tab's Retry all, then another picked                                  | The wait lives in that tab's button, which unmounts with its tab: the reason tab now shown offers Retry all at once, as does the first one when picked again, and a press meets another `429` with its own wait. Refresh counts keeps its own wait too; neither disables the other                                                                                                                     | The wait copy, until its reason tab is left                                                                |

## Security & privacy

- The API checks ownership on every call; the dashboard sends no account id.
- `POST /jobs/retry` allows 10 calls a minute per account, shared with every tab and API-key
  script. The dashboard spends:
  one per loop call, each re-driving up to 500 jobs: ⌈n / 500⌉ for n jobs when the caps don't get
  in the way, and one more, re-driving nothing, when they fill.

  Opening `/failed`, reloading it, changing a filter, **Refresh counts**, opening Retry all's
  dialog and the end of a run spend none: a Retry all of 1,200 jobs spends 3, however often the
  page or the dialog was opened.

- `GET /jobs/dead-letters/counts` is on the 300-a-minute baseline every GET shares: one read per
  opening, per type or date change, per **Refresh counts**, two per Retry all click (one when the
  filter's own end is already settled, or when the first finds nothing to retry), and per batch
  of dead-letter changes (at most one a second, slower with more of the list loaded). Those
  changes include any job queued afresh that no cache holds, a new one as well as a re-driven
  one, but only while some dead letter is counted. Unfiltered, it is one read shared with the
  sidebar's badge and the overview's failed figure.

- Nothing about the run is stored or logged; it lives in the button's state and is gone on unmount.

## Implementation

- **Pages:** failed jobs (`/failed`), [`docs/pages/failed-jobs.md`](../pages/failed-jobs.md).
- **Code:**
  - `src/features/redrive-dead-letters` — `RedriveButton` (`filter`, `disabled`, rendered as
    `aria-disabled`, `countsOnScreen`, set when the counts for the filter are on screen, so the
    first read's failure is left to them, `onRunningChange`, true when a loop starts and false
    when it stops, ends or unmounts);
    `useRedriveDeadLetters` (the run: the counts read, the window's count, dialog, loop, stop,
    Resume; the one-run guard and the unmount flag from `useSingleFlight`, on which a loop ends
    stopped and a check idle, as does a check that throws; the `Retry-After` wait through
    `useRetryAfterCountdown`); `fixRedriveWindow` (the fixed end, the earlier of the filter's own
    and `settledBefore`, and the empty window).
  - From `@/entities/job`: `useRetryDeadLetters` (the mutation; it toasts every failure except
    `TOO_MANY_REQUESTS`, which the button shows itself, and a network failure, which
    `fetchErrorToastMiddleware` toasts); `useDeadLetterCounts` (the page's counts, a query that
    provides `{Job,'DEAD_LETTERS'}`, read again on mount with `refetchOnMount`);
    `useFetchDeadLetterCounts` (Retry all's reads: `forceRefetch`, subscribed until it answers,
    since RTK removes an unsubscribed entry that an invalidation reaches and the read would then
    answer nothing; or the page's own read when one is out, joined through
    `getRunningQueryThunk`: RTK counts a skipped `initiate` as a request that ended
    ([`realtime.md` R6](realtime.md#cache-rules-r1r11)). An answer without data is a failure. It
    toasts every failure but its handled codes, a network failure included, unless the call says
    the failure is shown elsewhere).
  - `src/features/retry-job` — `RetryJobButton` for one job.
  - `src/_pages/failed-jobs` — the tabs, the counts and Refresh counts, the filters in the URL,
    the list, and `RedriveButton` with the tab's `errorCode` and the URL's `type`, `from`, `to`,
    `countsOnScreen`, and disabled while the counts' `Retry-After` wait runs.
- **API:** [`GET /jobs/dead-letters/counts`](../relay/api.md#get-jobsdead-letterscounts--how-many-failed-by-reason)
  for the counts, `settledBefore` and the window's count;
  [`POST /jobs/retry`](../relay/api.md#post-jobsretry--re-drive-dead-letters-in-bulk) for the loop
  alone, with no `Idempotency-Key`. Neither is retried automatically.
  [`GET /jobs/dead-letters`](../relay/api.md#get-jobsdead-letters--the-failed-jobs) for the list.

## Decisions

- `deadLetteredTo` is fixed when Retry all is clicked, before the window is counted, so the
  dialog's number is the set retried; fixing it at the confirm would let jobs that fail while the
  dialog is open join, beyond the number the user confirmed (lead, 2026-12-07).
- The fixed end is the `settledBefore` of a counts read made on the click, or the filter's own end
  when earlier (2026-12-22). A job is stamped dead before its write commits, by up to about 7 s
  (the finish transaction's 2 s wait and 5 s run); with now as the end, such a job could be
  invisible to the dialog's count and then join the loop. The dashboard used to guess the end as
  10 s before the browser's clock (2026-12-07), so a clock running ahead let failures during the
  run join it. Relay now names the instant itself, by its own clock (relay-api #42, its D39). The
  cost: one GET more per click, and jobs that failed in the last 8 s or so are counted on their
  tab but wait for the next Retry all.
- The counts are one `GET /jobs/dead-letters/counts`, not a dry run per reason (2026-12-22). Three
  dry runs per opening spent the re-drive's 10 a minute, so a few reloads left Retry all refused
  (relay-api #41). The counts now follow the type and the dates and refetch on the dead letters'
  tag, as the list does.
- The dialog's number is a counts read with the fixed end, not a dry run of `POST /jobs/retry`
  (lead, 2026-12-22). Both give the exact size of the fixed set, but the dry run spent one of the
  re-drive's 10 a minute on every opening of the dialog, Back included, leaving fewer for the loop
  and for scripts. The cost: a second GET per click when the fixed end is earlier than the
  filter's.
- One failure, one message (2026-12-22). Retry all's first read is the page's counts entry, so
  its failure showed twice: a toast and the counts' alert, or two countdowns for one `429`. The
  counts keep the message, since their alert and wait last until their next success; Retry all
  shows nothing for that read and the page disables it during the wait. The window's count is
  Retry all's alone, so it still reports its own failures.
- Retry all and Resume are one element (2026-12-12). They used to be two keyed buttons, so a
  phase change never reused the element under the pointer, but the swap dropped focus to the body
  on every stop and every Resume. The double-click guard (`detail > 1`) still covers a second
  click. The cost: a single press that begins on **Retrying…** and ends just after a failed call
  stopped the run resumes it (never during a `429` wait).
- While a loop runs, `/failed` disables its reason tabs, the type and date filters, Clear filters and
  Refresh counts. Retry all stays mounted, disabled when the tab's list is empty or failed or the
  date range is inverted, so a loop never unmounts.
