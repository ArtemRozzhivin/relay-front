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

1. When `/failed` opens, the page asks for each reason's count with a dry run:
   `POST /jobs/retry { errorCode, dryRun: true }` → `remaining`. That is three calls of the ten a
   minute.
2. The counts are labelled "by reason; other filters not applied": they ignore the type and dates.
3. A count that loaded is kept for 60 seconds after the page closes, so coming back from a job's
   details within a minute shows it again without a call, however old it is. A count that never
   loaded (its first call failed) is asked again every time the page opens. One that loaded and
   then failed a refresh is not: it keeps its number. They are never refetched on socket events.
   **Refresh counts** asks again, and a finished Retry all asks again for its own tab.
4. A `429` on a count, answered while the page is open, shows the wait copy and disables
   **Refresh counts** until `Retry-After` has passed, or until that count loads after all. A `429`
   cached from an earlier visit shows only what is left of its wait, counted from when it was
   answered (`receivedAt`).

### 2. Retry one job

Each row's **Retry** (and **Start over** on an import) is `RetryJobButton`:
[`job-actions.md` → Retry and Start over](job-actions.md#2-retry-and-start-over). A job that
leaves the dead letters disappears from the list through the socket ([`realtime.md`](realtime.md)).

### 3. Retry all

1. The user clicks **Retry all**. The filter is the tab's `errorCode` plus the page's `type`,
   `deadLetteredFrom` and `deadLetteredTo`, as the page holds them.
2. **The end of the window is fixed.** `deadLetteredTo` becomes the earlier of the filter's own end
   and 10 seconds before now (`COMMIT_LAG_MARGIN_MS`): Relay stamps `finishedAt` before the write
   commits, so a job stamped just before now may not be visible to the dry run yet. It stays that
   value for the dry run and for every call of the run, Resume included. If the window is then
   empty (its start isn't before that end), nothing is sent and the button says "No failed jobs
   match these filters."
3. **Dry run:** `POST /jobs/retry` with that filter and `dryRun: true`. Meanwhile the button reads
   **Checking…** and can't be pressed; it keeps focus, so the dialog gives focus back to it.
4. `remaining: 0` → "No failed jobs match these filters." and no dialog.
5. `remaining > 0` → a dialog titled "Retry {remaining} failed jobs?" ("Retry 1 failed job?"), with
   "Each job resumes where it stopped. Jobs that fail from now on aren't included, and retried
   pipeline batches count against your limits, so some may have to wait for running jobs to
   finish." and **Back** / **Start retrying**. **Back**, Escape or the close button send nothing.
6. **Start retrying** starts the loop: `POST /jobs/retry` with the same filter (the same fixed
   `deadLetteredTo`), `limit: 500` and `dryRun: false`, a JSON number and boolean. The button
   reads **Retrying…** and can't be pressed, with "Retried {n} so far" under it. That count isn't
   read out as it moves: screen readers hear "Retrying…" when the run starts and its outcome
   (steps 8 and 9) when it ends.
7. The loop calls again while the last answer has `remaining > 0` **and** `redriven > 0`.
8. It ends:
   - `remaining: 0` → "Retried {n} failed jobs." ("Retried 1 failed job.")
   - `redriven: 0` with `remaining > 0` → the caps are full: "Retried {n} failed jobs.
     {remaining} more can be retried once running jobs finish." (only the second sentence when
     nothing was retried). No `429` comes with this, and the loop doesn't try again.
   - Either way the page is told the tab, the total and what is left (`onFinished`), and refreshes
     that tab's count. **Retry all** is offered again.
9. It stops early:
   - `429 TOO_MANY_REQUESTS` → "Stopped. Retried {n} so far." with "Too many requests — try again
     in {n} s." counting down (in minutes from 2 minutes). Screen readers hear both once, with the
     first number, and not the countdown. The button turns **Resume**, which can't be pressed until
     the wait is over. Nothing is sent until the user clicks **Resume**, which carries the loop on
     with the same filter and `deadLetteredTo`, adds to the same count and asks for no new dry run.
   - `429` without a `Retry-After` the browser can read (a proxy that drops it) → "Stopped.
     Retried {n} so far. Too many requests — try again shortly." and **Resume** at once.
   - No answer at all → "Stopped. Retried {n} so far." and the toast "Can't reach Relay. Check your
     connection." **Resume** at once.
   - Any other failure → "Stopped. Retried {n} so far." and the toast with the shared copy
     ("Something went wrong. Reference: {requestId}" for a `5xx`). **Resume** at once.

## States & transitions

| From                              | Event                                      | To                       | Side effects                                                                                                                                                                                      |
| --------------------------------- | ------------------------------------------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Retry all                         | Click, the window is empty                 | Nothing to retry         | —                                                                                                                                                                                                 |
| Retry all                         | Click                                      | Checking… (busy)         | Dry run with the fixed `deadLetteredTo`                                                                                                                                                           |
| Checking…                         | `remaining: 0`                             | Nothing to retry         | —                                                                                                                                                                                                 |
| Checking…                         | `remaining > 0`                            | Dialog open              | —                                                                                                                                                                                                 |
| Checking…                         | `429 TOO_MANY_REQUESTS`                    | Retry all, disabled      | Wait copy for `Retry-After`, read out once; no toast                                                                                                                                              |
| Checking…                         | `429` without a readable `Retry-After`     | Retry all                | "Too many requests — try again shortly."; no toast                                                                                                                                                |
| Checking…                         | Any other failure                          | Retry all                | Toast                                                                                                                                                                                             |
| Dialog open                       | Back, Escape, close; or the filter changes | Retry all                | —                                                                                                                                                                                                 |
| Dialog open                       | Start retrying                             | Retrying… (busy)         | Loop call                                                                                                                                                                                         |
| Retrying…                         | `remaining > 0`, `redriven > 0`            | Retrying…                | Next loop call; the dead-letter list and pipelines on screen refetch                                                                                                                              |
| Retrying…                         | `remaining: 0`                             | Done                     | `onFinished`; the page refreshes the tab's count                                                                                                                                                  |
| Retrying…                         | `redriven: 0`, `remaining > 0`             | Caps full                | `onFinished`; the page refreshes the tab's count                                                                                                                                                  |
| Retrying…                         | `429 TOO_MANY_REQUESTS`                    | Stopped, Resume disabled | Wait copy for `Retry-After`, read out once with "Stopped."; no toast                                                                                                                              |
| Retrying…                         | `429` without a readable `Retry-After`     | Stopped                  | "Stopped. Retried {n} so far. Too many requests — try again shortly."; no toast                                                                                                                   |
| Retrying…                         | No answer, or any other failure            | Stopped                  | Toast                                                                                                                                                                                             |
| Checking…                         | The button unmounts or is hidden           | Retry all                | The dry run's answer is dropped                                                                                                                                                                   |
| Retrying…                         | The button unmounts or is hidden           | Stopped                  | The call in flight completes on the server and is counted; nothing more is sent. Only a route kept hidden (`cacheComponents`, which `next.config.ts` leaves off) comes back, stopped, with Resume |
| Stopped (waiting)                 | `Retry-After` passes                       | Stopped, Resume enabled  | Nothing is sent                                                                                                                                                                                   |
| Stopped                           | Resume                                     | Retrying…                | Loop call with the same filter and `deadLetteredTo`                                                                                                                                               |
| Nothing, Done, Caps full, Stopped | The filter changes                         | Retry all                | The old run is dropped                                                                                                                                                                            |

## Rules & invariants

- **Every request has a filter.** The tab's `errorCode` and the fixed `deadLetteredTo` are in the
  dry run and in every loop call; `RedriveFilter` requires `errorCode`. The API refuses a body
  without one (`400`, "At least one filter is required"), and an empty body would mean every dead
  letter the account has.
- **The filter goes as the page holds it.** Only `deadLetteredTo` changes, once, when Retry all is
  clicked: to the earlier of the page's own end and 10 seconds before that moment. The dry run and
  every loop call, Resume included, carry that same value, so the number in the dialog is the set
  being retried and jobs failing meanwhile don't join.
- The loop goes on while `remaining > 0` and the last call's `redriven > 0`, nothing else.
- A bulk re-drive always resumes; there is no bulk Start over (Start over is per job, imports only,
  [`job-actions.md`](job-actions.md)).
- Capped types come back only as far as the account has room, and a retried pipeline batch counts
  against its cap ([`domain.md` §7](../relay/domain.md#7-per-account-limits)); what doesn't fit
  stays in `remaining`, hence the caps-full end.
- One click, one run: clicks while a dry run or a loop is on its way send nothing, before the
  busy state has even rendered. The second click of a double click (`detail > 1`) is ignored
  even when the first one's answer has already come back.
- Retry all and Resume are one button whose label follows the phase. Whenever it can't be pressed
  (busy, waiting, or disabled by the page) it is `aria-disabled` and ignores presses, never
  `disabled`, so it keeps focus through every phase and when a run empties the list.
- **Invalidate on success only.** Each loop call that succeeds refetches the dead-letter list and
  any pipeline on screen (`{Job,'LIST'}`, `{Job,'DEAD_LETTERS'}`, `'Pipeline'`); a dry run or a
  failure refetches nothing
  ([`realtime.md` → Tag contract](realtime.md#tag-contract)). Re-driven jobs also leave the list
  through their `job.updated` events, batched.
- **Never:** resume after a `429` by itself, on a timer or when the wait ends. Only a click on
  **Resume**, once `Retry-After` has passed.
- **Never:** send a re-drive or a dry run without a filter.
- **Never:** move `deadLetteredTo` during a run, Resume included.
- **Never:** run two loops at once from one button, or send another call once the button has
  unmounted.
- **Never:** refetch the counts on socket events.

## Failure & edge cases

| Case                                                       | Expected behavior                                                                                                                                                                                                                                                                                                                                                                                      | User sees                                                                                                  |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Double click on Retry all, Resume or Start retrying        | The first click sends; the rest are ignored, even when its answer comes back between the two clicks                                                                                                                                                                                                                                                                                                    | One dialog, one run                                                                                        |
| The filter's start is 10 s before now or later             | Nothing is sent: the window is empty                                                                                                                                                                                                                                                                                                                                                                   | "No failed jobs match these filters."                                                                      |
| The filter's end is later than 10 s before now             | `deadLetteredTo` is 10 s before now                                                                                                                                                                                                                                                                                                                                                                    | —                                                                                                          |
| The filter's end is 10 s before now or earlier             | `deadLetteredTo` is the filter's end, unchanged                                                                                                                                                                                                                                                                                                                                                        | —                                                                                                          |
| A job failed in the 10 s before the click                  | Not in this run, even once its write commits; it stays a dead letter for the next Retry all                                                                                                                                                                                                                                                                                                            | It stays in the list                                                                                       |
| The browser's clock is more than 10 s ahead of Relay's     | The fixed end lies in Relay's future: jobs that fail during the run, re-driven ones included, can join it, beyond the dialog's number. The browser can't correct its clock                                                                                                                                                                                                                             | More retried than the dialog said                                                                          |
| The browser's clock is behind Relay's                      | The fixed end is earlier than meant: the jobs that failed in the last moments wait for the next Retry all                                                                                                                                                                                                                                                                                              | Fewer retried than the list shows                                                                          |
| A dry run or loop call never answers, and never fails      | No client timeout is set: the button stays busy, and during a run the page locked, until the browser gives up on the request                                                                                                                                                                                                                                                                           | Checking… or Retrying…; a reload unlocks the page                                                          |
| The route is hidden mid-run and shown again                | Only with `cacheComponents` on, which keeps left routes hidden under `<Activity>`; `next.config.ts` leaves it off, so today leaving unmounts the button ("The page is left mid-run"). The call in flight completes and is counted; the run stops there                                                                                                                                                 | "Stopped. Retried {n} so far." and Resume                                                                  |
| The dry run is rate limited                                | Retry all disabled for `Retry-After`; no toast                                                                                                                                                                                                                                                                                                                                                         | "Too many requests — try again in 20 s."                                                                   |
| A loop call is rate limited                                | The loop stops; Resume disabled for `Retry-After`; nothing sent until Resume                                                                                                                                                                                                                                                                                                                           | "Stopped. Retried 500 so far." and "Too many requests — try again in 30 s."                                |
| A `429` comes without a `Retry-After` the browser can read | No wait is known, so none is counted down; Retry all or Resume can be pressed at once; no toast                                                                                                                                                                                                                                                                                                        | "Too many requests — try again shortly." (after "Stopped. Retried 500 so far." mid-run)                    |
| The caps are full on the first call                        | The loop stops; no `429`                                                                                                                                                                                                                                                                                                                                                                               | "40 more can be retried once running jobs finish."                                                         |
| The caps fill up mid-run                                   | The loop stops                                                                                                                                                                                                                                                                                                                                                                                         | "Retried 500 failed jobs. 300 more can be retried once running jobs finish."                               |
| No answer to a loop call (offline, DNS, CORS)              | The loop stops with its count. Resume is safe: a call that did reach the API re-drove jobs that are no longer dead                                                                                                                                                                                                                                                                                     | Toast "Can't reach Relay. Check your connection." and "Stopped. Retried 500 so far."                       |
| A `5xx` on a loop call                                     | The loop stops with its count                                                                                                                                                                                                                                                                                                                                                                          | Toast "Something went wrong. Reference: {requestId}"                                                       |
| Another tab or a script re-drives the same jobs meanwhile  | They're no longer dead letters; `remaining` shrinks and the run ends sooner, with fewer retried than the dialog said                                                                                                                                                                                                                                                                                   | "Retried {n} failed jobs."                                                                                 |
| Re-driven jobs fail again during the run                   | Their new `finishedAt` is after the fixed end, so this run doesn't take them; they show on the list as new failures                                                                                                                                                                                                                                                                                    | —                                                                                                          |
| The filter changes while the dialog is open                | The dialog closes; nothing is sent                                                                                                                                                                                                                                                                                                                                                                     | Retry all                                                                                                  |
| The filter changes while a loop runs                       | The loop carries on with its own filter; its result is dropped once it ends, and `onFinished` still names its tab                                                                                                                                                                                                                                                                                      | Retrying…, then Retry all                                                                                  |
| The sidebar's Failed jobs link is followed mid-run         | Accepted: the page lock doesn't reach the sidebar, and the link opens `/failed` with no filters, on the first reason tab. A run on another reason tab unmounts with it: it stops after the call in flight, silently, and the page unlocks. A run on the first carries on with the filter it confirmed while the page shows the cleared filters, then its result is dropped, as when the filter changes | A run on another reason tab: the first tab and no word of the run. On the first: Retrying…, then Retry all |
| The page is left mid-run                                   | The call in flight completes on the server; nothing more is sent; the jobs re-driven so far stay re-driven                                                                                                                                                                                                                                                                                             | On return: Retry all, and a fresh dry run counts what is left                                              |
| The page opens while another tab is at the limit           | The counts' dry runs answer `429`                                                                                                                                                                                                                                                                                                                                                                      | The wait copy; Refresh counts disabled                                                                     |
| A `429` on one reason tab's Retry all, then another picked | The wait lives in that tab's button, which unmounts with its tab: the reason tab now shown offers Retry all at once, as does the first one when picked again, and a press meets another `429` with its own wait. Refresh counts keeps its own wait too; neither disables the other                                                                                                                     | The wait copy, until its reason tab is left                                                                |

## Security & privacy

- The API checks ownership on every call; the dashboard sends no account id.
- `POST /jobs/retry` allows 10 calls a minute per account, shared with every tab and API-key
  script. The dashboard spends:
  - one per count it doesn't still hold on opening `/failed` (three on a first visit; a count that
    never loaded is asked again on every opening, one that loaded is kept for a minute after
    leaving), and three per **Refresh counts**;
  - one per Retry all click, the dry run;
  - one per loop call, each re-driving up to 500 jobs: ⌈n / 500⌉ for n jobs when the caps don't
    get in the way, and one more, re-driving nothing, when they fill;
  - one when a run ends (done or caps full), to refresh its tab's count.

  A first visit and a Retry all of 1,200 jobs spend 3 + 1 + 3 + 1 = 8; a Refresh counts in the same
  minute gets a `429` on its third call.

- Nothing about the run is stored or logged; it lives in the button's state and is gone on unmount.

## Implementation

- **Pages:** failed jobs (`/failed`), [`docs/pages/failed-jobs.md`](../pages/failed-jobs.md).
- **Code:**
  - `src/features/redrive-dead-letters` — `RedriveButton` (`filter`, `disabled`, rendered as
    `aria-disabled`, `onFinished`, `onRunningChange`, true when a loop starts and false when it
    stops, ends or unmounts);
    `useRedriveDeadLetters` (the run: dry run, dialog, loop, stop, Resume; the one-run guard and
    the unmount flag from `useSingleFlight`, on which a loop ends stopped and a dry run idle; the
    `Retry-After` wait through `useRetryAfterCountdown`); `fixRedriveWindow` (the fixed end,
    `COMMIT_LAG_MARGIN_MS` before now at the latest, and the empty window).
  - From `@/entities/job`: `useRetryDeadLetters` (the mutation; it toasts every failure except
    `TOO_MANY_REQUESTS`, which the button shows itself, and a network failure, which
    `fetchErrorToastMiddleware` toasts) and `useCountDeadLetters` (the counts, a query kept 60 s).
  - `src/features/retry-job` — `RetryJobButton` for one job.
  - `src/_pages/failed-jobs` — the tabs, the counts and Refresh counts, the filters in the URL,
    the list, and `RedriveButton` with the tab's `errorCode` and the URL's `type`, `from`, `to`.
- **API:** [`POST /jobs/retry`](../relay/api.md#post-jobsretry--re-drive-dead-letters-in-bulk) for
  the counts, the dry run and the loop; no `Idempotency-Key`; never retried automatically.
  [`GET /jobs/dead-letters`](../relay/api.md#get-jobsdead-letters--the-failed-jobs) for the list.

## Decisions

- `deadLetteredTo` is fixed when Retry all is clicked, before the dry run, so the dialog's number
  is the set retried; fixing it at the confirm would let jobs that fail while the dialog is open
  join, beyond the number the user confirmed (lead, 2026-12-07).
- The fixed end is at most 10 seconds before now, not now. Relay's `findDeadLetters` notes that a
  job is stamped dead before its write commits and advises setting `deadLetteredTo` a few seconds
  in the past; the dead-letter write runs in a Prisma transaction with the defaults (up to 2 s to
  get a connection, 5 s to commit), so a stamp can precede its commit by about 7 s. With now as
  the end, such a job could be invisible to the dry run and then join the loop. The cost: jobs
  that failed in the last 10 seconds wait for the next Retry all (2026-12-07).
- Retry all and Resume are one element (2026-12-12). They used to be two keyed buttons, so a
  phase change never reused the element under the pointer, but the swap dropped focus to the body
  on every stop and every Resume. The double-click guard (`detail > 1`) still covers a second
  click. The cost: a single press that begins on **Retrying…** and ends just after a failed call
  stopped the run resumes it (never during a `429` wait).
- While a loop runs, `/failed` disables its reason tabs, the type and date filters, Clear filters and
  Refresh counts. Retry all stays mounted, disabled when the tab's list is empty or failed or the
  date range is inverted, so a loop never unmounts. `onFinished` refetches that tab's count only.
