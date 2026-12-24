# Realtime

## Summary

How each tab keeps what is on screen current from the API's socket: one connection per tab while
signed in, a connection badge in the header, and one event, `job.updated`, merged into the RTK
Query cache or turned into batched refetches. It is complex because delivery is best-effort and out
of order, the event can't be trusted to say which type of job it is or which pipeline it belongs to
(the API added both on 2026-12-15; the dashboard still works without them), and every refetch
spends a per-route rate limit that all of the account's tabs share.

The socket is a hint and `GET` is the truth (rule 8 of
[`docs/relay/README.md`](../relay/README.md#rules-that-hold-everywhere)). What the API sends is in
[`integration.md` §2](../relay/integration.md#2-realtime); this spec is the contract four lanes
code against (L23): the transport (F1.8), the job merge (F3.3), the pipeline, product and billing
reactions (F4.1, F6.1, R10, R11) and the provider (F3.4). Why the socket is treated as a cache hint:
[ADR 0003](../adr/0003-socket-as-cache-hint.md); why lists are infinite queries:
[ADR 0004](../adr/0004-infinite-queries-for-cursor-lists.md). The session's side (when the socket
exists, re-auth) is in [`session.md`](session.md).

Covers RT-01..17, SHELL-02, X-429-04, and the live halves of JOBS-04, JOB-15, PIPE-08, PROD-11 and
OVER-06 ([`docs/requirements.md`](../requirements.md)).

## Actors & permissions

- **The signed-in user's tab** — opens one socket and receives events for every job of the account,
  including jobs a script started with an API key: the API routes each event by the job's owner
  (`relay-api/src/events/events.gateway.ts:91-99`, `relay-api/src/jobs/events/job-events.ts:16-24`).
- **The API** — accepts the socket only with a valid access token and puts it in the account's room
  (`relay-api/src/events/events.gateway.ts:41-79`). It listens to nothing the client could send.
- A visitor (signed out) has no socket.

## Preconditions

- The session is `signed-in` and the token holder has an access token ([`session.md`](session.md)).
- `NEXT_PUBLIC_API_URL` names the API; the socket connects there directly, never through a Next
  rewrite ([`integration.md` §2](../relay/integration.md#2-realtime), "What the dashboard does").
- The API's `CORS_ORIGINS` holds the dashboard's origin: it applies to socket.io's polling requests,
  which is how a connection starts (`relay-api/src/configure-app.ts:53, 58-77`).

## Flow

### 1. Lifecycle

1. **The session becomes `signed-in`** → the realtime provider (`src/app/providers`, F3.4) loads
   its runtime ([Provider](#provider)) and creates the socket with `createRelaySocket()` (F1.8):
   `io(NEXT_PUBLIC_API_URL + API_ROUTES.SOCKET.NAMESPACE, { auth: (cb) => cb({ token: getAccessToken() }), autoConnect: false })`.
   The namespace is `/events` (`relay-api/src/events/events.gateway.ts:27`); the path and
   transports stay the defaults (polling, then WebSocket) and `withCredentials` stays off (RT-01).
   socket.io reads a path in the URL as the namespace, so `src/shared/config/env.ts` takes only an
   origin for `NEXT_PUBLIC_API_URL`: an API under a prefix would get "Invalid namespace" and stay
   Offline.
   `auth` is a function, so every handshake reads the **current** token, the one after a refresh
   included (RT-02; socket.io-client calls it on every open,
   `node_modules/socket.io-client/build/esm/socket.js:405-414`).
2. It creates one invalidation batcher ([The batcher](#the-batcher-and-its-windows)), attaches its
   listeners to the socket **and** to its Manager (`socket.io`), sets the status to `connecting`
   and calls `connect()`.
3. **Every `connect`**, the first and each reconnect: status `live`; then
   `batcher.flush(['Job', 'Pipeline', 'Product', 'Billing'])`: **one** `invalidateTags` with every
   pending tag and the four types. Events sent while disconnected are lost, so every mounted query
   refetches (RT-04), once. _Why one dispatch: with no request pending, RTK applies an invalidation
   at once and holds any later one until the refetches it started have ended
   (`node_modules/@reduxjs/toolkit/dist/query/rtk-query.modern.mjs:2466-2471, 2484-2491`), so a
   `flush()` followed by a separate invalidation would refetch every list the batcher held a tag for
   twice._ It answers a `connect`, never an event, and is the only time the provider asks for an
   invalidation outside `schedule`. The connect is also counted
   ([What an answer or a first read can miss](#what-an-answer-or-a-first-read-can-miss)). Then
   `settleProductBatches(store.dispatch)` settles Products' per-tab record of sent jobs and
   lost-answer batches ([product-actions.md](product-actions.md#rules--invariants)): for each job
   type with work, at most once per 30 s, `GET /jobs?type=` (up to 3 pages of 100), then
   `GET /jobs/:id` only for this tab's unfinished product jobs those pages didn't show, 5 at a
   time, stopping at the first `429`.
4. **Every `job.updated`** → counted, then the reactions, then the batcher
   ([§5](#5-an-event-arrives)), then `noteProductJobEvent(event)`, which moves the per-tab record
   of Products' sent jobs.
5. **The connection drops** → `reconnecting` (or `offline`); the Manager retries on its own, or the
   provider does after `connect_error 'unauthorized'` ([§4](#4-connect_error)).
6. **The session leaves `signed-in`** (sign-out, a refresh answering `'signed-out'`, the broadcast)
   → `batcher.dispose()`, `socket.disconnect()`, every listener removed from the socket and the
   Manager, status `idle`, set by the provider itself. The API never disconnects a socket when its
   token expires or its account signs out: it checks the token only at the handshake
   (`relay-api/src/events/events.gateway.ts:41-65`), so this is the only way it ends (RT-13).
7. **A new sign-in in the same tab** → a new socket, from step 1 (RT-17). A refresh that answers
   another user id re-creates it too ([`session.md`](session.md#states--transitions)): the room is
   chosen from the token at the handshake.

The client emits nothing and joins nothing: the gateway declares no message handlers and takes the
room from the verified token (`relay-api/src/events/events.gateway.ts:76-78`) (RT-16).

### 2. Connection states → the badge

The status slice (`src/shared/api/realtime/socket-status.slice.ts`, F1.8) holds one of five states.
The badge in the header (F2.6) shows a label for three of them (U9a, SHELL-02):

| State          | Badge             | Means                                                                                                               |
| -------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------- |
| `idle`         | nothing           | No socket: signed out, or before the session settles                                                                |
| `connecting`   | nothing           | The first connection of this socket is being made (nothing on the first connect)                                    |
| `live`         | **Live**          | Connected                                                                                                           |
| `reconnecting` | **Reconnecting…** | Was live, now retrying: the Manager's backoff, or the provider's after a refused handshake ([§4](#4-connect_error)) |
| `offline`      | **Offline**       | The browser is offline, or the socket has not been live for `OFFLINE_AFTER_MS` (30 s), the first try included       |

While the socket is not live, the state is derived, not stacked: `offline` when
`navigator.onLine === false` or 30 s have passed since it was last live (or since it was created);
otherwise `reconnecting` if it has been live before, else `connecting`. The provider re-derives it
on every socket and Manager event, on the window's `online` and `offline` events, and on a timer at
the 30 s mark.

### 3. Socket events and Manager events

socket.io-client 4.8 emits connection events on two objects. `reconnect_*` fire **only on the
Manager** (`socket.io`), never on the socket: a listener on the socket for them never runs.

| Event               | Emitted on            | When                                                                                                                                                                                                                                                                                                 | Effect                                                                                       |
| ------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `connect`           | socket                | The handshake was accepted (first and every reconnect)                                                                                                                                                                                                                                               | `live`; `flush(['Job','Pipeline','Product','Billing'])`, one invalidation; product settling  |
| `disconnect`        | socket                | The connection dropped. With `socket.active` true (`transport close`, `ping timeout`, …) the Manager reconnects by itself (`socket.js:155-174`)                                                                                                                                                      | `reconnecting`                                                                               |
| `disconnect`        | socket                | Reason `io server disconnect`: the server dropped the socket; it won't reconnect by itself (`socket.js:612-615`). The API does so only for a connection that reached the gateway without a user (`relay-api/src/events/events.gateway.ts:67-74`), which its handshake check prevents; handled anyway | `reconnecting`; the provider calls `connect()` after the backoff (§4: 5 s, doubling to 60 s) |
| `disconnect`        | socket                | Reason `io client disconnect`: our own `disconnect()` on sign-out, emitted only if the socket was connected (`socket.js:647-658`)                                                                                                                                                                    | none: the provider has already set `idle` and removed its listeners                          |
| `connect_error`     | socket                | The handshake was refused, or the transport failed while not connected                                                                                                                                                                                                                               | [§4](#4-connect_error)                                                                       |
| `reconnect_attempt` | Manager (`socket.io`) | Before each retry (`manager.js:333`)                                                                                                                                                                                                                                                                 | re-derive (`reconnecting`, or `connecting` before the first `connect`)                       |
| `reconnect_error`   | Manager               | A retry failed (`manager.js:341`)                                                                                                                                                                                                                                                                    | re-derive (the 30 s mark decides `offline`)                                                  |
| `reconnect_failed`  | Manager               | Out of attempts (`manager.js:322-325`). With the defaults, never: attempts are unlimited, backoff 1 s to 5 s with ±50 % jitter (`manager.js:22-25`)                                                                                                                                                  | `offline` (a fallback only)                                                                  |
| `reconnect`         | Manager               | The transport reopened (`manager.js:365`). The namespace handshake comes after it and may still be refused                                                                                                                                                                                           | none: only the socket's `connect` means `live`                                               |

Paths are under `node_modules/socket.io-client/build/esm/` (4.8.4, the version installed; the
server runs 4.8 too, `relay-api/package.json:66`,
[`integration.md` §2](../relay/integration.md#2-realtime)).

### 4. `connect_error`

- **`err.message === 'unauthorized'`**: the token was missing, bad or expired at the handshake
  (`relay-api/src/events/events.gateway.ts:44-64`; an API key fails the same way, since it isn't a
  JWT). socket.io-client destroys the socket on a refused handshake and does not retry it
  (`socket.js:502-506`), so the provider acts (RT-03):
  1. **The token changed since the handshake read it** (a refresh landed meanwhile, for example
     on wake) → `socket.connect()` at once, no refresh. The provider takes the token as sent when
     the Manager emits `open`, just before `auth()` reads it, and when it calls `connect()` itself.
  2. **Less than `REFRESH_RETRY_MS` (15 s) since this socket's last refresh** → no refresh:
     `socket.connect()` after the backoff. A refusal right after a good refresh isn't the
     session's fault (a gateway that rejects a freshly minted token, say during a secret
     rotation), and refreshing again would loop on the refresh route's 60 a minute, which every
     user shares through the Next server.
  3. Otherwise `refreshSession()`, shared with every other caller in the tab ([`session.md` §6](session.md#6-one-refresh-at-a-time-in-every-tab)):
     - **A session** → `socket.connect()`; `auth()` now reads the new token.
     - **`'signed-out'`** → clear the token and `sessionEnded({ reason: 'expired' })`; the
       session's change of status then tears the socket down ([§1](#1-lifecycle) step 6).
     - **`'unavailable'`** → `socket.connect()` after the backoff.
  4. **The backoff** waits `SOCKET_UNAVAILABLE_RETRY_MS` (5 s), then multiplies by
     `SOCKET_RETRY_FACTOR` (2) each time (10 s, 20 s, 40 s) up to `SOCKET_RETRY_MAX_MS` (60 s), all
     in `src/shared/config/realtime.ts`. A connection that stays up for `SOCKET_STABLE_AFTER_MS`
     (10 s) resets the backoff and the 15 s limit when it drops; one dropped sooner leaves both as
     they were. So a handshake that keeps being refused costs a refresh at most every 15 s, and
     about one a minute once the backoff reaches 60 s; and a server that accepts the socket and
     drops it at once is retried after 5, 10, 20, 40 s, then every 60 s, each `connect`
     refetching what is on screen once, never in a loop every 5 s.
- **Any other message** (`xhr poll error`, `websocket error`, `timeout`; an origin missing from the
  API's `CORS_ORIGINS` looks like this too): the Manager keeps retrying with backoff
  (`socket.js:435-438`, `manager.js:318-355`). The provider does nothing but re-derive the state.

### 5. An event arrives

The payload (`relay-api/src/jobs/events/job-events.ts:5-18, 27-41`; typed `JobUpdatedEvent`, F1.4):
`{ id, type, pipelineId, status, attempts, result?, error?, progress?, cancelRequested?, updatedAt }`.
A field left out means `null` (or `false` for `cancelRequested`). `type` and `pipelineId` (`null`
outside a pipeline) are sent on every event since relay-api `297c598`; `JobUpdatedEvent` keeps them
optional, so R9 and R10 read `event.type` before the cached type and R11 takes a missing
`pipelineId` as none. It has no `startedAt`, `finishedAt` or `modelUsage` (RT-16). It fires on every status change, on a cancel request, and on
progress at most twice a second per job (`relay-api/src/jobs/engine/job-context.factory.ts:14-20`);
a bulk retry fires one per re-driven job (`relay-api/src/jobs/api/jobs.service.ts:365-367`). A
pipeline's batches are written without an event (`relay-api/src/jobs/engine/job-transition.service.ts:532-603`):
their first event comes when a worker claims one (`relay-api/src/worker/jobs.processor.ts:130`),
or when it ends before that: cancelled while queued (`relay-api/src/jobs/api/jobs.service.ts:416-421`)
or before its claim (`relay-api/src/worker/jobs.processor.ts:95-98`), or dead-lettered by the
stranded-job sweep (`relay-api/src/worker/stranded-job.sweeper.ts:190-198, 211`) (AD6). R7 covers
every one of these.

For each event the provider:

1. reads the job's type from the cache, before anything is patched: `selectCachedJobType(state, id)`
   (F3.3; `undefined` when no cached copy says);
2. runs the five reactions in this order, each returning the tags it wants refetched:
   `applyJobEvent(event)` (R1–R7, `@/entities/job`, F3.3), `refreshUnfinishedPipelines(event)`
   (R8, `@/entities/pipeline`, F4.1), `refreshPipelineListOnJobEvent(event)` (R11,
   `@/entities/pipeline`), `refreshProductsOnJobEvent(event, cachedType)` (R9,
   `@/entities/product`, F6.1), `refreshBillingOnJobEvent(event, cachedType)` (R10,
   `@/entities/billing`);
3. hands the union of their tags to `batcher.schedule(tags)`.

**Reactions return tags; the provider owns the batcher** (L19). A reaction may patch the cache
synchronously (`api.util.updateQueryData`; only `applyJobEvent` does), and returns the tags to
invalidate, possibly none. It never dispatches `invalidateTags`, never starts or refetches a query,
never sends a request, and never holds a timer. So every reaction is tested with a real store and no
fake timers, and one batcher per tab decides when refetches happen.

```mermaid
flowchart LR
  E[job.updated] --> T[selectCachedJobType]
  T --> J[applyJobEvent<br/>patch R1-R4, tags R5-R7]
  T --> P[refreshUnfinishedPipelines<br/>tags R8]
  T --> PL[refreshPipelineListOnJobEvent<br/>tags R11]
  T --> R[refreshProductsOnJobEvent<br/>tags R9]
  T --> L[refreshBillingOnJobEvent<br/>tags R10]
  J --> B[batcher.schedule]
  P --> B
  PL --> B
  R --> B
  L --> B
  B -->|one invalidateTags per window| Q[(RTK Query cache)]
  C[socket connect] -->|flush with Job, Pipeline, Product, Billing| B
```

## States & transitions

The connection status ([§2](#2-connection-states--the-badge) for the labels):

| From                                    | Event                                                                                   | To                               | Side effects                                                                                                                  |
| --------------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `idle`                                  | the session becomes `signed-in`                                                         | `connecting`                     | socket and batcher created; listeners on the socket and the Manager; `connect()`; 30 s mark starts                            |
| `connecting`, `reconnecting`, `offline` | socket `connect`                                                                        | `live`                           | 30 s mark cleared; `flush(['Job','Pipeline','Product','Billing'])`: one invalidation                                          |
| `live`                                  | socket `disconnect` with `socket.active`                                                | `reconnecting`                   | 30 s mark starts                                                                                                              |
| `live`                                  | socket `disconnect`, `io server disconnect`                                             | `reconnecting`                   | 30 s mark starts; `connect()` after the backoff ([§4](#4-connect_error))                                                      |
| `connecting`, `reconnecting`            | `connect_error 'unauthorized'`                                                          | unchanged                        | [§4](#4-connect_error): `connect()` now, a refresh (at most one per 15 s), `connect()` after the backoff, or the session ends |
| `connecting`, `reconnecting`            | another `connect_error`, `reconnect_attempt`, `reconnect_error`                         | unchanged (re-derived)           | none                                                                                                                          |
| `connecting`, `reconnecting`            | the 30 s mark, `navigator.onLine === false`, the window's `offline`, `reconnect_failed` | `offline`                        | none                                                                                                                          |
| `offline`                               | the window's `online` before the 30 s mark                                              | `reconnecting` (or `connecting`) | none                                                                                                                          |
| any                                     | the session leaves `signed-in`                                                          | `idle`                           | `batcher.dispose()`; `disconnect()`; listeners removed                                                                        |
| any but `idle`                          | a refresh answers another user id                                                       | `connecting`                     | the old socket and batcher disposed; a new pair created                                                                       |

## Rules & invariants

### Cache rules R1–R11

**R1–R7 are `applyJobEvent`** (F3.3). A "cached copy" of a job is its `getJob(id)` entry, or a row in
any cached page of any `getJobs` or `getDeadLetters` entry; one job can have several.

- **R1 · The newer copy wins.** For each cached copy, compare `updatedAt` as instants. An event older
  than the copy is ignored for that copy. On a tie, if exactly one of the two statuses is final
  (`SUCCEEDED`, `DEAD_LETTERED`, `CANCELLED`), that one wins; otherwise the event applies. A copy the
  event doesn't apply to takes no part in R4–R6. _Why: the API and the worker both write a job, and
  each sends the event built from the row its own write returned
  (`relay-api/src/jobs/api/jobs.service.ts:416-421`,
  `relay-api/src/jobs/engine/job-context.factory.ts:322-325`), so events can arrive out of order
  ([`integration.md` §2](../relay/integration.md#2-realtime)); `updatedAt` has millisecond
  precision on the wire
  (`relay-api/src/jobs/events/job-events.ts:33`), so two writes can tie._
  The same rule holds for a `GET /jobs/:id` answer that lands after an event it predates (a read
  sent before the event, such as R6's own): the `getJob` endpoint's `merge` (`mergeJobAnswer`)
  keeps the cached copy's R2 fields when the copy is newer and takes only the others from the
  answer, so a status never steps back on screen and the answer's times still land.
- **R2 · Absent means null.** A copy takes `status`, `attempts`, `updatedAt`,
  `result: e.result ?? null`, `error: e.error ?? null`, `progress: e.progress ?? null` and
  `cancelRequested: e.cancelRequested ?? false` (RT-06). A retry clears a job's error by leaving
  `error` out. Every other field (`type`, `payload`, `effectCommitted`, `startedAt`, `finishedAt`,
  `modelUsage`, `pipelineId`, …) keeps its cached value until a refetch.
- **R3 · Patch `getJob`.** A cached `getJob(id)` entry is patched with `api.util.updateQueryData`
  (R1, R2), whatever the status (RT-07). With no `getJob` data to patch, the event is kept for an
  action's answer that may still be on its way
  ([An event before the answer](#an-event-before-the-answer)).
- **R4 · Patch a list row only when its status is unchanged.** In every cached page of every
  `getJobs` and `getDeadLetters` entry (drafts are `{ pages, pageParams }`, ADR 0004), a row with
  the event's `id` is patched (R1, R2) only when its cached `status` equals the event's (RT-08).
- **R5 · A changed status refetches the lists.** When the event's status differs from the status of
  any copy it applies to → `{Job,'LIST'}`. Rows with the old status are left as they are; the
  refetch replaces them, since a list filtered by status may gain or lose the job (RT-08, DC2).
  The dead letters have their own tag, `{Job,'DEAD_LETTERS'}` (`DEAD_LETTERS_TAG`), returned only
  when the job may join or leave them:
  - **Joins:** the event's status is `DEAD_LETTERED` and it applies to a copy, or no copy holds the
    job (R7). Even when every copy it applies to already says `DEAD_LETTERED`: a job list's refetch
    can show a new dead letter before its event lands, and a dead letter's newer `DEAD_LETTERED`
    event means it was retried and failed again (only an unfinished job can turn `DEAD_LETTERED`,
    `relay-api/src/jobs/engine/job-transition.service.ts:216-263`), so its place in the list and its
    reason may have changed.
  - **Leaves:** a copy the event applies to says `DEAD_LETTERED` and the event doesn't. Relay takes
    a job out of the dead letters only by retrying it (`redrive`, `redriveMany`:
    `relay-api/src/jobs/engine/job-transition.service.ts:621-651`), which sends `QUEUED` with
    `attempts: 0` (its `REDRIVE_RESET`).
  - **May have left, unseen:** no copy holds the job, the event is `QUEUED` with `attempts: 0`,
    and a cached `getDeadLetterCounts` entry counts at least one dead letter. A re-drive from
    another tab or a script looks like that, and so does a new job: the event can't tell them
    apart. The counts include every dead letter, not only the loaded pages, so without this they
    would keep the re-driven ones until the next dead-letter refetch. With no dead letter counted,
    nothing can leave, and new jobs cost nothing.

  _Why a tag of their own: most status changes (a batch starting, finishing, retrying an attempt)
  neither add a dead letter nor take one away, and the Failed jobs page keeps pages of them loaded;
  refetching them on every `{Job,'LIST'}` cost those pages about every 3 s while a pipeline ran.
  The dead-letter counts (the Failed jobs tabs, the sidebar's badge, the overview's failed figure)
  provide the same tag._

- **R6 · Its times moved → `{Job,id}`.** The event carries no `startedAt` or `finishedAt`, so when
  it moves them on the cached `getJob` copy it applies to → `{Job,id}` (`movesJobTimes`): an
  attempt starts (the event says `RUNNING` and the copy wasn't `RUNNING` or had another `attempts`:
  a claim, or another worker's after a crash), the status turns final, a final job is retried
  (`QUEUED` again: Relay clears both times), or a final copy gets a newer final event (only a
  re-drive makes a final job end again, so its own `QUEUED` and `RUNNING` events were lost or are
  late; a tie, the same event twice, moves nothing). Progress, a cancel request and an attempt
  handed back (`RUNNING` → `QUEUED`, its start kept) move neither, so a running job's events read
  nothing.
  Only a mounted `getJob` refetches, for the fields the event lacks (`startedAt`, `finishedAt`,
  `modelUsage`): lists provide no per-item tags, and RTK drops an unmounted entry instead of
  refetching it (`node_modules/@reduxjs/toolkit/dist/query/rtk-query.modern.mjs:2502-2509`;
  L13, DC9, RT-09). The read goes out when the batcher's window ends, so the times show about a
  second after the status that moved them, and a start and an end within one window cost one
  read; the window also lets a read already out land first (below). Any event that lands while
  that `getJob` is still loading, with no data yet, also returns `{Job,id}`: its answer may predate
  the event, and RTK writes a first answer whole, without `merge`
  (`node_modules/@reduxjs/toolkit/dist/query/rtk-query.modern.mjs:1313-1330`), so the event would
  be lost until the job's next one.
  RTK's delayed invalidation refetches once the first answer lands, unless an `initiate` was
  skipped meanwhile: RTK counts a skip as a request that ended
  (`node_modules/@reduxjs/toolkit/dist/query/rtk-query.modern.mjs:1164, 2463-2471`), so the
  invalidation can run while the read is still out and be used up. The app never starts a read on
  a pending entry for that reason; a page mounting during the read still can.
  - **The repair read.** After each `getJob` answer or write, a copy that lacks a time its status
    implies (a final status without `finishedAt`, `RUNNING` without `startedAt`; Relay sets both on
    every such row) is read once more, unsubscribed (`readMissingTimes`), when a component
    subscribes to the entry (`isTagSubscribed`) and no read of it is out. It mends what a used-up
    invalidation leaves (an older answer's times under a newer status, R1) and an action's answer
    that took an early event (below). A read started this way starts no other, so a copy no read
    completes (out-of-order `updatedAt`, see [Failure & edge cases](#failure--edge-cases)) costs
    one read, never a loop.
- **R7 · An unknown job refetches the lists, never itself.** An event for a job with no cached copy
  (a new job, a pipeline's batch) → `{Job,'LIST'}`, and `{Job,'DEAD_LETTERS'}` too when its status
  is `DEAD_LETTERED`, or `QUEUED` with `attempts: 0` while the counts count a dead letter (R5).
  Never `GET /jobs/:id` for it (RT-10, RT-14). An unknown job with another status leaves the dead
  letters alone: if it was a dead letter, no loaded page holds it, so no loaded row changes (see
  [Failure & edge cases](#failure--edge-cases)).

An event whose `status` isn't one of the five known statuses patches nothing and gives
`{Job,'LIST'}` and `{Job,'DEAD_LETTERS'}`: the refetched lists are the truth.

#### An event before the answer

`submitJob`, `cancelJob` and `retryJob` write their answer into `getJob(id)`, and the playground
card then shows that entry without a `GET`; the job's page shows it at once and reads the job as it
opens (`refetchOnMountOrArgChange`). The socket can deliver the job's events before the answer is
handled: an idle worker can finish a job within milliseconds of the `202`. Such an event finds no
`getJob` copy to patch (R3), and a final job sends no more events, so without a rule the older
answer would stay on screen for good, with no request to correct it.

- **Kept.** `applyJobEvent` keeps the event of a job with no `getJob` data when it lands, whatever
  the lists hold (a row on the failed-jobs page isn't a details copy), and returns its tags as
  R4–R7 say. One event per job, the newest by R1.
- **Taken by the answer.** The answer handler picks the newer of the cached `getJob` copy and the
  answer (R1, its tie rule included), applies the kept event to it when the event is newer (R1, R2),
  and writes the result. Each kept event is taken once, by the first answer for its job.
- **Times moved → read only for a view.** When the kept event moved the copy's times (a start, an
  end, a retry), the handler reads nothing for them itself: the fields the event lacks
  (`startedAt`, `finishedAt`, `modelUsage`) cost a `GET` only where something shows them. A
  component subscribed to the entry as the copy is written gets R6's repair read; the job's page
  reads its job as it opens, so one opened from the playground shows them; Products' batches and
  the playground card, which shows type, status and id, read nothing.
- **Missed → one `GET`.** One `GET /jobs/:id` follows, unsubscribed, when the written copy is
  unfinished and the record can't have held every event of the job: the socket reconnected while
  the action was out (events sent while it was down are lost, and the connect's refetch ran before
  the copy existed), the action took a minute or more, or a final event was pushed out by the cap
  meanwhile.
- **A read already out → one `GET`.** That read also follows whenever a read of the job was
  out as the answer landed (a page's first read, an R6 or connect refetch). That read may have been
  answered before the action, and RTK would take its older times into the copy (R1 keeps only the
  newer status and the other event fields): writing an answer into an entry keeps the entry's
  `requestId`, and a read's answer is taken when its `requestId` matches.
  The write leaves the entry fulfilled, so the new read isn't skipped, and its new `requestId`
  makes RTK drop the older read's answer. The answer shows meanwhile.
- **Another session → nothing.** An answer whose session ended while it was out (a sign-out, or a
  refresh into another account) writes nothing and reads nothing: `resetApiState` aborts every
  running request (`node_modules/@reduxjs/toolkit/dist/query/rtk-query.modern.mjs:2232-2239`), so
  the handler gets a failure. The same goes for a `startPipeline` answer and a pipeline's re-reads.
- **Bounded.** At most 2000 jobs, above the largest burst the API sends at once (a bulk retry
  publishes one event per job, up to 1000: `relay-api/src/jobs/jobs.schema.ts:233`,
  `relay-api/src/jobs/api/jobs.service.ts:367`), each for a minute of `performance.now()`, which a
  system clock change doesn't move. Unfinished events go first, the oldest first: the job's next
  event finds the answer's copy (R3), so losing one only delays it. A final event goes only past
  2000 final events, and then the answer reads its job (above). Applying an older kept event is
  never wrong (R1 still decides), so the bounds only limit memory. The record is cleared when the
  socket closes: sign-out, another account, the provider unmounting.

_Why keep the event, not only read on mount: the playground card and the lists show the answer
without a `GET` from the counter every tab shares, a `GET` sent before the event can still answer
after it, and the answer must still show at once._

**R8 · Pipelines** (`refreshUnfinishedPipelines(event)`, F4.1). On **any** event, for each cached
`getPipeline(id)` whose `status` is `RUNNING`, or whose `jobs` map holds a `QUEUED` or `RUNNING`
count under any type → `{Pipeline,id}` (RT-11, PIPE-08, M9). _Why any event: R8 doesn't read the
event's `pipelineId` (an API without it names none), and an account runs one pipeline at a time (a start counts the `RUNNING` pipelines after
creating its own, `RUNNING` by default, and refuses more than one:
`relay-api/src/jobs/api/pipelines.service.ts:84-93`, `relay-api/prisma/schema.prisma:137`;
[`domain.md` §4](../relay/domain.md#4-pipelines)). Why the counts: a batch retried after its
pipeline finished moves the counts but not the status or summary
([`domain.md`, "Retrying a failed job"](../relay/domain.md#retrying-a-failed-job)), since only a
job's first finish moves its pipeline on (`relay-api/src/jobs/engine/job-transition.service.ts:101-103, 112-125`);
the API counts them live from the jobs on every `GET`
(`relay-api/src/jobs/api/pipelines.service.ts:193-206`)._

R8 refreshes copies, whichever pipeline an event names, so the events that land while a pipeline
has no copy yet refresh nothing: see
[What an answer or a first read can miss](#what-an-answer-or-a-first-read-can-miss).

**R9 · Products** (`refreshProductsOnJobEvent(event, cachedType)`, F6.1). An event with status
`SUCCEEDED` whose cached type is not `MOCK`, `CHARGE` or `pipeline.finalize` → `{Product,'LIST'}`.
`pipeline.finalize` writes only its pipeline (`relay-api/src/jobs/handlers/pipeline-finalize/`), and
the batches before it already refreshed the list. An unknown type counts (a batch, or a
`pipeline.finalize`, the cache never held): RT-12, DC3.

**R10 · Billing** (`refreshBillingOnJobEvent(event, cachedType)`). An event with a final status
(`SUCCEEDED`, `DEAD_LETTERED`, `CANCELLED`) whose cached type is `import.csv` or `ai.enrich`, or
unknown → `'Billing'`, which refetches every mounted `GET /billing`: the overview's plan figures,
the pipeline page's allowance banner, New import's store line, the billing page and the API keys
page. An import moves `usage.products`, an AI batch `usage.aiProducts`; no other job moves the usage
`GET /billing` reports. An unknown type counts, as in R9: a pipeline's AI batches are rarely in the
cache. _Why every final status, unlike R9: a cancelled or dead-lettered import can have committed
some of its 500-row batches, and an AI batch takes its allowance before it asks the model
(`relay-api/src/billing/ai-allowance.service.ts`, `take`), so their usage moved too._

**R11 · The pipelines list** (`refreshPipelineListOnJobEvent(event)`). An event whose `pipelineId`
is a string → `{Pipeline,'LIST'}`, whatever its status or type: an event of a pipeline's job can move
that pipeline's counts, stages, status or summary, which every `getPipelines` row shows. A `null` or
missing `pipelineId` → nothing, as no row moves. Never `{Pipeline,id}` for the list: rows carry no
per-item tags, and R8 refreshes the single copies.

Views decide by `status`. A job retried in another tab keeps its old `finishedAt` in the cache until
R6's read lands, so `finishedAt` and "Took" are shown only for a final status
([`domain.md`, "Statuses"](../relay/domain.md#statuses)).

#### What an answer or a first read can miss

The provider counts every `job.updated` and every `connect` in a module counter
(`src/shared/api/realtime/realtime-counts.ts`), so nothing is dispatched for the count. Callers
compare the counts when a request was sent with the counts when it landed; nothing resets them, so
a comparison can't be fooled by a reset in between.

- **A pipeline.** When a `startPipeline` answer, or a `getPipeline` read sent while the entry held
  no copy or a final one (a page's first read, or a refetch of a finished pipeline after a retry or
  a reconnect), lands; the counts moved while it was out; and the pipeline is unfinished (as R8
  decides) → one more `GET /pipelines/:id`, unsubscribed, the copy shown meanwhile. Repeated while
  the counts keep moving during each read and the pipeline stays unfinished, at most 3 times; then
  R8 refreshes the copy on events as usual. More than one, though R8 refreshes the unfinished copy
  now cached: RTK counts an `initiate` it skips (a page subscribing to the read already out) as a
  finished request, so R8's delayed invalidation can run while the read is out, and its refetch is
  skipped. Never after a failed read: events never retry one, which would poll a failing route once
  a window from every tab. Never for a final pipeline, so the finished rows of the import history
  cost nothing. Never while a read of it started after the copy landed: that read began after the
  counted events (R6 on why no `initiate` on a pending entry). A read already out as a
  `startPipeline` answer lands (a replayed start whose pipeline is open) may predate the answer and
  would replace it, as for a job's answer
  ([An event before the answer](#an-event-before-the-answer)), so one forced read follows the
  answer whatever the counts and the status, and RTK drops the older read's answer; it counts as
  one of the 3. A refetch of an unfinished copy is R8's alone. R8 skips a final copy, so without the
  check the events during its refetch would be lost: a batch retried after its pipeline finished,
  which claims and finishes while the retry's refetch is out, would leave the copy `QUEUED` and its
  stage Running for good. _Why: an all-bad
  import fails its pipeline within milliseconds on an idle worker (the import's dead letter enqueues
  the summary step, which writes `FAILED` before its own `SUCCEEDED` event:
  `relay-api/src/jobs/engine/job-transition.service.ts:120-139`,
  `relay-api/src/jobs/handlers/pipeline-finalize/pipeline-finalize.handler.ts:54-57`), and a final
  pipeline sends nothing more. Why a read, not R1: a pipeline has no `updatedAt` to compare._
- **A job.** Its events name it, so the record keeps them
  ([An event before the answer](#an-event-before-the-answer)); only the `connect` count decides
  there.

### Tag contract

Single items are `{ type, id }`, lists `{ type, id: 'LIST' }`, written as `LIST_TAG_ID` from
`@/shared/api` so the batcher's windows below find it; the dead letters are `{Job,'DEAD_LETTERS'}`,
`DEAD_LETTERS_TAG` from `@/entities/job`; tag types `['Job','Pipeline','Product','ApiKey','Billing']`
(F1.2). The endpoints (F3.1, F4.1, F6.1, F7.1) provide and invalidate exactly these:

| Endpoint                                | Provides                                    | Invalidates or writes                                                                               |
| --------------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `getJobs` (infinite)                    | `{Job,'LIST'}`, **no** per-item tags        | —                                                                                                   |
| `getDeadLetters` (infinite)             | `{Job,'DEAD_LETTERS'}`, no per-item tags    | —                                                                                                   |
| `getJob(id)`                            | `{Job,id}`                                  | —                                                                                                   |
| `submitJob`                             | —                                           | `{Job,'LIST'}`; upserts `getJob` from the answer, or a newer event that came first                  |
| `cancelJob`, `retryJob`                 | —                                           | `{Job,'LIST'}`, plus `{Pipeline,pipelineId}` when set; upserts `getJob` (no `{Job,id}`: a GET)      |
| `retryJob` only                         | —                                           | also `{Job,'DEAD_LETTERS'}`: Relay retries only a dead letter                                       |
| `retryDeadLetters`                      | —                                           | nothing on a failure; otherwise `{Job,'LIST'}`, `{Job,'DEAD_LETTERS'}` and `'Pipeline'`             |
| `getDeadLetterCounts(filter)`           | `{Job,'DEAD_LETTERS'}`                      | —                                                                                                   |
| `getErrorReport(id)`                    | none; `keepUnusedDataFor: 0`                | —                                                                                                   |
| `getPipelines` (infinite)               | `{Pipeline,'LIST'}`, no per-item tags       | —                                                                                                   |
| `getPipeline(id)`                       | `{Pipeline,id}`                             | a first read, or a final copy's refetch, the counts moved during reads again, at most 3 times       |
| `startPipeline`                         | —                                           | `{Job,'LIST'}` and `{Pipeline,'LIST'}`, also on `TOO_MANY_RUNNING_PIPELINES`; upserts, rereads      |
| `getProducts` (infinite)                | `{Product,'LIST'}`                          | —                                                                                                   |
| `getApiKeys`                            | `{ApiKey,id}` per key and `{ApiKey,'LIST'}` | —                                                                                                   |
| `createApiKey` / `revokeApiKey(id)`     | —                                           | `{ApiKey,'LIST'}` / `{ApiKey,id}`, and `'Billing'`. The secret lives only in the mutation result    |
| `getAdminApiKeys` (F9.3)                | `{ApiKey,'ADMIN_LIST'}`                     | —                                                                                                   |
| `revokeAdminApiKeys` (F9.3)             | —                                           | `{ApiKey,'ADMIN_LIST'}`, `{ApiKey,'LIST'}`, `'Billing'` after a revoke that worked or got no answer |
| `getBilling` (refetched on every mount) | `'Billing'`                                 | —; refetched by R10 and on every `connect`                                                          |
| `startCheckout` / `openPortal`          | —                                           | `'Billing'` only on `BILLING_DISABLED` or `NO_SUBSCRIPTION`: the plan or the switch moved           |
| Socket `connect` (every one)            | —                                           | `['Job','Pipeline','Product','Billing']`: only mounted queries refetch                              |
| `job.updated` (through the batcher)     | —                                           | R5–R11 above; never a GET per unknown job                                                           |

_Why lists carry no per-item tags: invalidating `{Job,id}` would refetch every loaded page of every
list holding that job, and `GET /jobs` has one 300-a-minute counter shared by every tab
(`relay-api/src/common/rate-limit/rate-limit.ts:22, 36-38`;
[`api.md`, "Rate limits and 429"](../relay/api.md#rate-limits-and-429))._

Mutation invalidations apply only on success: a refused submit, cancel, retry or start invalidates
nothing, since RTK's static `invalidatesTags` would also fire on a 4xx and refetch every loaded list
page. One refusal is the exception: a start refused with `TOO_MANY_RUNNING_PIPELINES` invalidates
`{Job,'LIST'}` and `{Pipeline,'LIST'}`. New import offers Import and enrich only while its lookup finds no running pipeline,
so that refusal names one the lookup's list missed (another tab or a script started it, and its
events haven't refreshed the list yet); the refetch finds it, and the refusal shows its link.

### The batcher and its windows

`createInvalidationBatcher({ dispatch, windowFor })` → `{ schedule(tags), flush(extraTags?), dispose() }`
(`src/shared/api/realtime/invalidation-batcher.ts`, F1.8). One per socket, owned by the provider.

- **`schedule(tags)`**: a tag that isn't pending becomes pending, due `windowFor(tag)` ms from now;
  `windowFor` is read at that moment. A tag already pending stays as it is: its due time is **not**
  pushed back. Two tags are the same when their type and id are.
- **When tags fall due**: one `dispatch(api.util.invalidateTags(tags))` with every tag due then.
- **`flush(extraTags = [])`**: one `invalidateTags` with every pending tag and every tag of
  `extraTags` (a bare type such as `'Job'` included), now; nothing stays pending and no timer is
  left. Nothing is dispatched when both are empty. The provider calls it with
  `['Job','Pipeline','Product','Billing']` on every `connect` ([§1](#1-lifecycle) step 3), so a
  reconnect costs one invalidation, never a flush and then a second one.
- **`dispose()`**: drops the pending tags and timers without dispatching; the batcher does nothing
  afterwards.

So each tag is invalidated at most once per window, at the window's end, and a burst of any size in
one window costs one invalidation (RT-15). _Why the due time isn't pushed back: a pipeline fires an
event every few hundred milliseconds for minutes; a debounce would never fire._ RTK applies an
invalidation only once no request is pending (`invalidationBehavior: 'delayed'`, its default:
`node_modules/@reduxjs/toolkit/dist/query/rtk-query.modern.mjs:1923, 2484-2491`), so a window can
end later than scheduled, never earlier.

**`windowFor(tag)`** (L26), with the C3 constants (`src/shared/config/realtime.ts`):

| Tag                    | Window                                                                                                                                                                 |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `{Job,'LIST'}`         | `max(INVALIDATION_BATCH_MS, pages × LIST_MS_PER_LOADED_PAGE)`, `pages` = `selectLoadedJobListPages(state)`: the loaded pages of every cached `getJobs` entry, added up |
| `{Job,'DEAD_LETTERS'}` | the same, with `pages` = `selectLoadedDeadLetterPages(state)`: the loaded pages of every cached `getDeadLetters` entry, and one per cached `getDeadLetterCounts` entry |
| `{Pipeline,'LIST'}`    | the same, with `pages` = `selectLoadedPipelineListPages(state)`: the loaded pages of every cached `getPipelines` entry, added up                                       |
| `{Product,'LIST'}`     | the same, with `pages` = `selectLoadedProductPages(state)`: the loaded pages of every `getProducts` entry a component subscribes to, added up (F6.1)                   |
| anything else          | `INVALIDATION_BATCH_MS` (1 s), `'Billing'` included                                                                                                                    |

_Why per loaded page: one invalidation refetches every loaded page of every mounted list that
provides the tag (ADR 0004), so a window of one second per page keeps the lists at about 60 GETs a
minute per tab. A cached entry nobody is subscribed to costs nothing: RTK drops it instead of
refetching it (`removeQueryResult` when its subscriptions are empty,
`node_modules/@reduxjs/toolkit/dist/query/rtk-query.modern.mjs:2484-2509`). The job lists still
count it, which only lengthens their window. The products list doesn't: each search is its own
entry, kept 60 s after the next search replaces it, so counting them would make a search's live
update wait for every list typed in the last minute. It reads the subscriptions RTK copies into the
store every 500 ms, so a list mounted or left in that time counts late._

Worked through: three loaded pages of jobs give a 3 s window, at most 20 invalidations a minute of 3
requests each: 60 GETs a minute. The dead letters count apart: the overview's three job lists (the
imports lookup, recent activity and the running count) keep `{Job,'LIST'}` at 3 s, and its failed
count (one counts read, shared with the sidebar's badge) refetches only when a job joins or leaves
the dead letters, at most once a second. 500 events over 5 s with 3 loaded pages give at most 2
`{Job,'LIST'}` invalidations; 100 `SUCCEEDED` events over 10 s with 5 loaded product pages give at
most 3 `{Product,'LIST'}` invalidations (the F3.4 burst tests).

### Rate budget

Each route has its own counter per account, shared by every tab (the limiter keys on the route's
handler and the account: `relay-api/node_modules/@nestjs/throttler/dist/throttler.guard.js:165-167`,
`relay-api/src/common/rate-limit/rate-limit.ts:20-22, 36-38`). What realtime spends, per tab:

| Counter (300 a minute unless noted)                                          | Spent by                                                                               | Bound per tab                                                            |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `GET /jobs` (`relay-api/src/jobs/api/jobs.controller.ts:192`)                | `{Job,'LIST'}`: one request per loaded page of each mounted `getJobs`                  | about 60 a minute (L26)                                                  |
| `GET /jobs/dead-letters` (`relay-api/src/jobs/api/jobs.controller.ts:160`)   | `{Job,'DEAD_LETTERS'}`: one request per loaded page of each mounted `getDeadLetters`   | about 60 a minute (L26), only while jobs join or leave the dead letters  |
| `GET /jobs/dead-letters/counts` (`jobs.controller.ts:185` on `main`)         | `{Job,'DEAD_LETTERS'}`: one request per mounted `getDeadLetterCounts` entry            | within the dead letters' 60 a minute: each entry is a page of the window |
| `GET /jobs/:id` (`relay-api/src/jobs/api/jobs.controller.ts:172`)            | R6: a mounted job's start, end, retry or missing times; each page open; an answer      | one per job, at most once a second; one per page open; one per action    |
| `GET /pipelines` (`relay-api/src/jobs/api/pipelines.controller.ts:77`)       | R11: one request per loaded page of each mounted `getPipelines` per window             | about 60 a minute (L26), only while a pipeline's jobs move               |
| `GET /pipelines/:id` (`relay-api/src/jobs/api/pipelines.controller.ts:89`)   | R8: one per mounted, unfinished pipeline per window; up to 3 after an overtaken read   | 60 a minute while such a pipeline is on screen                           |
| `GET /products` (`relay-api/src/products/products.controller.ts:23`)         | R9: one request per loaded page per window                                             | about 60 a minute (L26)                                                  |
| `GET /billing` (`relay-api/src/billing/billing.controller.ts:21`)            | R10: one request per mounted `getBilling` per 1 s window (one cache entry, no pages)   | 60 a minute while imports or AI batches finish on a billing screen       |
| `GET /jobs?type=` and `GET /jobs/:id`, Products' settling                    | up to 3 list pages per job type, then a read per unfinished job the list didn't show   | per type at most once per 30 s; single reads 5 at a time                 |
| `POST /auth/refresh`, 60 a minute per address, through the Next server (M11) | `connect_error 'unauthorized'`: one refresh, shared with every other caller in the tab | at most one per 15 s per socket; about one a minute while refusals go on |
| every route above                                                            | each `connect`: one refetch of every mounted query, every loaded page                  | one round per reconnect                                                  |

Each tab's batcher works alone: five tabs each showing a long jobs list can fill `GET /jobs`'s 300
a minute. A `429` on a refetch keeps the loaded pages (spike S1: a failed refetch keeps them), and
nothing retries on a timer; the next window or reconnect refetches (X-429-04). Never poll single
jobs to make up for missed events (RT-14), except the bounded re-read of this tab's own unfinished
product jobs that Products' settling makes on `connect` and before planning
([product-actions.md](product-actions.md#rules--invariants)): a job list first, single jobs only
for those it didn't show.

### Invariants

- One socket per tab, only while signed in; one batcher per socket.
- Every `connect` refetches everything mounted, once: one invalidation, the batcher's pending tags
  included.
- Reactions return tags; only the batcher dispatches `invalidateTags` for realtime: when a window
  ends, and in the `flush` of each `connect`.
- A list row is patched only when its status is unchanged.
- `live` comes only from the socket's `connect`.
- **Never:** `GET` a job because an event mentioned it, or poll a job. The exceptions are single
  reads: R6 for a mounted job whose times moved or whose copy lacks the times its status implies,
  the job's page as it opens, one per action answer that a read was out for or that the record may
  have missed events for, and Products' settling of this tab's own unfinished product jobs its
  job-list read didn't show (on `connect`, at most once per 30 s per job type, 5 at a time).
- **Never:** start a read on an entry whose read is already out. Writing an action's answer into
  the entry ends that read for RTK, so the one read that follows supersedes it
  ([An event before the answer](#an-event-before-the-answer)).
- **Never:** emit, join or send anything on the socket.
- **Never:** give lists per-item tags, or invalidate `{Job,'LIST'}`, `{Job,'DEAD_LETTERS'}` or
  `{Pipeline,'LIST'}` outside the batcher in response to an event.
- **Never:** listen for `reconnect_*` on the socket instead of the Manager.
- **Never:** keep a socket after the session leaves `signed-in`, or reuse one across accounts.
- **Never:** pass a fixed `auth` object, or `withCredentials: true`.
- **Never:** show the badge for `idle` or the first `connecting`.

## Failure & edge cases

| Case                                                                                                      | Expected behavior                                                                                                                                                                                                                                                                                                        | User sees                                       |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| The API restarts                                                                                          | `disconnect` (`transport close`: a closing server sends no disconnect packet, `relay-api/node_modules/socket.io/dist/index.js:510-517`); the Manager retries with backoff; `connect` → `live` and one refetch of everything on screen, which covers the events lost meanwhile                                            | Reconnecting…, then Live; the page updates once |
| The API is down for more than 30 s                                                                        | `offline` at the 30 s mark; the Manager keeps trying (unlimited attempts); `connect` → `live` and the refetch                                                                                                                                                                                                            | Reconnecting…, Offline, then Live               |
| The browser goes offline                                                                                  | `offline` at once; `online` → re-derived, then `connect` when the Manager gets through                                                                                                                                                                                                                                   | Offline, then Reconnecting…, then Live          |
| The laptop sleeps past the access token's expiry                                                          | On wake the reconnect's handshake carries the expired token → `connect_error 'unauthorized'` → refresh → `connect()`. A `'signed-out'` refresh ends the session ([`session.md` §8](session.md#8-the-session-ends-while-signed-in))                                                                                       | Reconnecting…, then Live; or the sign-in page   |
| The token expires while connected                                                                         | Nothing: the API checks the token only at the handshake (`relay-api/src/events/events.gateway.ts:41-65`); events keep coming                                                                                                                                                                                             | Live                                            |
| A proactive refresh while connected                                                                       | The socket isn't touched; `auth()` gives the new token to the next handshake                                                                                                                                                                                                                                             | Live                                            |
| `connect_error 'unauthorized'`, then the refresh answers `'unavailable'`                                  | `connect()` after the backoff (5 s, 10 s, 20 s, 40 s, then every 60 s), again through the same path if refused again; a refusal less than 15 s after the last refresh reconnects without refreshing                                                                                                                      | Reconnecting…, Offline after 30 s               |
| The handshake is refused again right after a good refresh (a gateway that rejects a freshly minted token) | No second refresh within 15 s: `connect()` after the backoff, a refresh again only past 15 s; a connection that stays up for 10 s resets both                                                                                                                                                                            | Reconnecting…, Offline after 30 s               |
| A handshake refused with a token that a refresh has already replaced (the wake-up race)                   | `connect()` at once with the new token, no refresh                                                                                                                                                                                                                                                                       | Reconnecting…, then Live                        |
| The API's `CORS_ORIGINS` lacks the dashboard's origin                                                     | Every attempt fails as `connect_error` (`xhr poll error`); the Manager keeps retrying. HTTP calls fail too; the demo preflight catches it (R1)                                                                                                                                                                           | Nothing for 30 s, then Offline                  |
| The API ever runs more than one instance behind a balancer without sticky sessions                        | socket.io's polling requests land on different instances, which don't know the session: a `connect_error` other than `'unauthorized'`, or a `disconnect`, retried by the Manager. Not the case today (one instance); the fix, `transports: ['websocket']`, comes only when `docs/relay/integration.md` §5 says so        | Reconnecting… or Offline                        |
| The first connection fails                                                                                | `connecting` until the 30 s mark, then `offline`                                                                                                                                                                                                                                                                         | Nothing, then Offline                           |
| The server drops the socket (`io server disconnect`)                                                      | `reconnecting`; the provider calls `connect()` after the backoff: 5 s after a connection that lasted 10 s. A server that keeps dropping the socket within 10 s of accepting it gets 5, 10, 20, 40 s, then 60 s: one refetch per connect, never one every 5 s                                                             | Reconnecting…, then Live                        |
| Sign-out in this tab                                                                                      | `dispose()` drops pending tags; the events kept for answers are forgotten; `disconnect()`; `idle`. Events between `resetApiState` and the disconnect find an empty cache: R7 schedules its tags, which `dispose()` drops                                                                                                 | No badge                                        |
| Signed out on another device                                                                              | This tab's socket stays connected until its own session ends (its next refresh gets `401`, at most the access token's life)                                                                                                                                                                                              | Live, then the sign-in page within 15 minutes   |
| A bulk retry re-drives 500 jobs, or a pipeline of 5 000 products runs                                     | Hundreds of events: `{Job,'LIST'}` once per window (`{Job,'DEAD_LETTERS'}` too for the re-driven rows on screen, and for each job that dead-letters), each unfinished pipeline once a second, products once per window; no GET per job                                                                                   | Lists and stages move in steps of a few seconds |
| Events arrive out of order                                                                                | R1 keeps the newer copy                                                                                                                                                                                                                                                                                                  | No flicker backwards                            |
| A job's events arrive before the answer of the submit, cancel or retry that moved it (an idle worker)     | The events are kept; the answer takes the newer one and writes that; the times it moved (a start, an end) are read only for a view: the job's page as it opens, a subscribed component once (R6) ([An event before the answer](#an-event-before-the-answer))                                                             | The newer state; times once its page reads them |
| A pipeline's jobs report before its start's answer is handled (an all-bad import, an idle worker)         | The answer is written, then a read brings the pipeline as it is, again while events overtake it (up to 3)                                                                                                                                                                                                                |
| A pipeline read fails (a `404`, a `5xx`, a `429`) while other jobs' events keep coming                    | Not read again: the error stays until a reconnect, a remount or the user's retry                                                                                                                                                                                                                                         |
| The socket reconnects while a submit, cancel, retry or start is out                                       | An unfinished answer is written, then one read brings the job or pipeline as it is                                                                                                                                                                                                                                       |
| A bulk retry's 1000 events land between a submit and its answer                                           | The submitted job's final event is still kept; past 2000 final events the answer reads its job                                                                                                                                                                                                                           |
| The same event twice                                                                                      | The second ties and applies the same values; the status is unchanged, so no tag                                                                                                                                                                                                                                          | Nothing                                         |
| An event for an old job beyond the loaded pages (retried from the failed view)                            | R7: `{Job,'LIST'}`; the refetch changes nothing visible. That is the price of not fetching the job                                                                                                                                                                                                                       | Nothing                                         |
| A dead letter no loaded page holds is retried in another tab or by a script                               | Its event is `QUEUED` with `attempts: 0`, so while the counts count a dead letter R5 gives `{Job,'DEAD_LETTERS'}` too: the counts (the sidebar's badge, the overview's figure, the tabs) and the loaded dead letters refetch, batched. A new job elsewhere looks the same and costs the same reads, at most one a window | The counts drop within a window                 |
| A refetch that started before an event lands after it                                                     | A `getJob` copy keeps the event's fields and takes the rest from the answer (R1); a list row takes the older answer until the job's next event (progress comes at least twice a second while it runs); a final status isn't lost: R5 and R6 refetch after it, and R6 repairs missing times                               | A list's progress bar may step back once        |
| An event lands while the job's page reads the job for the first time                                      | The event is kept (R3) and returns `{Job,id}`; the refetch follows the first answer, which RTK writes whole (R6)                                                                                                                                                                                                         | The first answer, then the event's state        |
| A dead letter is retried elsewhere and fails again; its new life's events come late or never              | R1 drops the late `QUEUED` and `RUNNING`; the newer `DEAD_LETTERED` on a final copy moves its times (R6), so the job is read again                                                                                                                                                                                       | The new error, then its new times               |
| Cancel within a millisecond of the worker's success, `updatedAt` stamped out of order                     | Prisma stamps `updatedAt` as it builds a query, before the row lock: the cancel request's `RUNNING` row can carry a later one than the `SUCCEEDED` committed after it. R1 drops that event, and `merge` keeps `RUNNING` over older-stamped answers. Known, accepted as rare; a reload shows `SUCCEEDED`                  | Running, cancel requested, until a reload       |
| A job handed back and claimed again at the same `attempts`, its `QUEUED` event lost or late               | The new `RUNNING` matches the copy's status and `attempts`, so R6 sees no start: the event has no lease to tell the claims apart. Known and accepted; the job's end reads its times                                                                                                                                      | The first claim's start until the job ends      |
| A finished pipeline on screen while a batch of it is retried from another tab or a script                 | This tab's cached counts hold no `QUEUED` or `RUNNING`, so R8 doesn't fire; the counts catch up at the next reconnect or reload. A retry from this tab invalidates `{Pipeline,id}` itself                                                                                                                                | The stage counts lag (a known limit, PIPE-14)   |
| A job retried in another tab while its details are open                                                   | R3 patches status, attempts, error, result, progress; R6 reads it again, which clears its old start and finish (not shown meanwhile for a non-final status)                                                                                                                                                              | Waiting, then Running                           |
| An event with a status the client doesn't know                                                            | Nothing patched; `{Job,'LIST'}` and `{Job,'DEAD_LETTERS'}`                                                                                                                                                                                                                                                               | The refetched lists                             |
| Two tabs                                                                                                  | Two sockets, two batchers, budgets per tab ([Rate budget](#rate-budget))                                                                                                                                                                                                                                                 | Both live                                       |
| React Strict Mode runs the provider's effect twice                                                        | The first run's cleanup cancels its start before the runtime has loaded: one socket per tab                                                                                                                                                                                                                              | Nothing                                         |
| A hidden tab                                                                                              | Events keep patching the cache; browsers throttle timers, so windows end later, never earlier                                                                                                                                                                                                                            | Current data on return                          |
| The failed-jobs counts (`getDeadLetterCounts`)                                                            | They provide `{Job,'DEAD_LETTERS'}`, so a job joining the dead letters, one leaving them (held in a copy, or `QUEUED` with `attempts: 0` and held in none) and a reconnect refetch them with the list, batched. The Failed jobs page also reads them on every opening, since the badge keeps the unfiltered entry cached | Counts a window behind at most                  |

## Security & privacy

- The access token goes in the handshake's `auth.token`, without `Bearer` and never in the URL,
  read from the token holder at each handshake. It is never logged; `withCredentials` stays off and
  no cookie goes to the API.
- The API picks the room from the verified token's user (`relay-api/src/events/events.gateway.ts:76-78`),
  so a tab can only receive its own account's events; the client sends nothing.
- A socket outlives its token and a logout (the token is checked only at the handshake,
  `relay-api/src/events/events.gateway.ts:41-65`): this tab disconnects on sign-out, and other
  devices stop receiving when their own session ends, within the access token's life (DC15).
- Events carry job results and error messages. They live in memory only, in the cache and for a
  minute at most in the record kept for answers, which the socket's close clears: never persisted,
  never logged (no `console.log`).
- The socket's CORS uses the API's `CORS_ORIGINS` and binds only the polling requests
  (`relay-api/src/configure-app.ts:58-77`); what keeps a socket private is the token.

## Implementation

- **Pages:** `docs/pages/jobs.md` (F3.6), `job-details.md` (F3.9), `products.md` (F6.3),
  `import-history.md`, `pipelines.md` (R11), `playground.md`, `overview.md` → App shell's connection badge (F2.7) and
  the live sections (F8.1). Each links this spec from "For developers". `pipeline.md` (F4.8) links
  the [pipeline spec](pipeline.md) instead, whose live behaviour follows R8.
- **Code:**
  - `src/shared/config/realtime.ts` — the timing constants (C3, F1.1).
  - `src/shared/api/realtime/{create-relay-socket,socket-status.slice,invalidation-batcher,index}.ts`
    — the socket factory, the status slice, the batcher (C8, F1.8); `realtime-counts.ts` — the
    counts.
  - `src/entities/job/model/{apply-job-event,select-cached-job-type,select-loaded-job-list-pages}.ts`
    — R1–R7 and the selectors (F3.3); `early-job-events.ts` and the answer handler in
    `api/job.ts` — [An event before the answer](#an-event-before-the-answer); `api/job-tags.ts` —
    `{Job,'LIST'}` and `{Job,'DEAD_LETTERS'}`.
  - `src/entities/pipeline/model/refresh-unfinished-pipelines.ts` — R8 (F4.1); the re-reads in
    `api/pipeline.ts`.
  - `src/entities/pipeline/model/{refresh-pipeline-list-on-job-event,select-loaded-pipeline-list-pages}.ts`
    — R11 and its selector.
  - `src/entities/product/model/{refresh-products-on-job-event,select-loaded-product-pages}.ts` — R9
    and its selector (F6.1).
  - `src/entities/billing/model/refresh-billing-on-job-event.ts` — R10, reading the job types
    through `src/entities/job/@x/billing.ts`.
  - `src/app/providers/realtime-provider.tsx`, `src/app/providers/realtime/**` — the provider (F3.4).
  - `src/widgets/app-shell` — the badge (F2.6).
- **API:** the Socket.IO namespace `/events` on `NEXT_PUBLIC_API_URL`; the event in
  [`integration.md` §2](../relay/integration.md#2-realtime); the routes in the
  [rate budget](#rate-budget), refetched through their endpoints. Nothing is sent on the socket.

### Provider

Built by F3.4. Everything above this section is the C8 contract, frozen at G1.

**Files** (`src/app/providers/`):

- `realtime-provider.tsx` — the client component `app-provider.tsx` mounts inside `SessionGate`. One
  effect, keyed on the store and on whether the session is `signed-in`. While it is, the effect
  loads `realtime/realtime-runtime` with `import()` and calls `startRealtimeRuntime(store)`, whose
  return value is the cleanup. So socket.io and the reactions are fetched only after sign-in, never
  on the sign-in pages or the 404. A cleanup that runs before the import lands (a sign-out, an
  unmount, Strict Mode's first run) cancels the start, so a tab never runs two runtimes. A new
  sign-in in the same tab starts the runtime again; once started, the runtime follows the session
  on its own, as below. If the chunk fails to load, the status is `offline` (the badge reads Offline) until the
  session ends; a reload or the next sign-in tries again.
- `realtime/realtime-runtime.ts` — follows the session. A **store subscriber** (not a React effect)
  computes the socket's owner: the viewer's id while `signed-in`, else `null`. When it changes it
  closes the current connection and, for a new owner, opens another. So the socket goes inside the
  very dispatch that ends the session (`signedOut`, `sessionEnded`), before React re-renders, and
  a `signedIn` with another user id (a refresh that answers another account) re-creates it; a
  `signedIn` for the same id (a proactive refresh) leaves it alone. The owner is updated before
  closing or opening, since both dispatch status actions and re-enter the subscriber.
- `realtime/realtime-connection.ts` — one socket and everything tied to it:
  `openRealtimeConnection(store)` → `{ close }`.
- `realtime/invalidation-window.ts` — `windowFor` (L26): `{Job,'LIST'}` from
  `selectLoadedJobListPages`, `{Product,'LIST'}` from `selectLoadedProductPages`, read from the
  store when the tag becomes pending; every other tag `INVALIDATION_BATCH_MS`.

**Opening a connection:** `createRelaySocket()` (typed with `job.updated` only, so nothing can be
emitted), one `createInvalidationBatcher({ dispatch: store.dispatch, windowFor })`, the listeners,
then `socketCreated()`, one re-derive (an offline browser shows Offline at once), the 30 s mark,
and `connect()`. Every `connect()` the provider makes records the held token as the one sent.

| Listener on                                    | Does                                                                                                                                                                                                                                                                                                            |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| socket `connect`                               | clears the mark and any retry timer; notes when it connected; `socketConnected()`; `batcher.flush(['Job','Pipeline','Product','Billing'])`; `settleProductBatches(store.dispatch)` (not awaited)                                                                                                                |
| socket `disconnect`                            | if it was live: resets the backoff and the refresh limit when it had been up for `SOCKET_STABLE_AFTER_MS` (10 s), and starts a new 30 s mark from now; `socketDisconnected(conditions)`; if `!socket.active` (`io server disconnect`), `connect()` after the backoff                                            |
| socket `connect_error`                         | re-derive; `'unauthorized'` → [§4](#4-connect_error): token changed since sent → `connect()`; under 15 s since this socket's last refresh → `connect()` after the backoff; else `refreshSession()` → `connect()` / `clearAccessToken()` + `sessionEnded({ reason: 'expired' })` / `connect()` after the backoff |
| socket `job.updated`                           | `selectCachedJobType` first, then `applyJobEvent`, `refreshUnfinishedPipelines`, `refreshProductsOnJobEvent`, `refreshBillingOnJobEvent`; the union → `batcher.schedule`; then `noteProductJobEvent(event)` (the per-tab record of Products' sent jobs)                                                         |
| Manager `open`                                 | records the held token as the one the handshake sends (the socket's own `open` listener, which calls `auth()`, runs right after)                                                                                                                                                                                |
| Manager `reconnect_attempt`, `reconnect_error` | re-derive                                                                                                                                                                                                                                                                                                       |
| Manager `reconnect_failed`                     | `socketReconnectFailed()`                                                                                                                                                                                                                                                                                       |
| window `online`, `offline`                     | re-derive                                                                                                                                                                                                                                                                                                       |

The conditions are `navigator.onLine`, whether this socket was ever live, and whether the 30 s mark
has passed. The mark is a timer started when the socket is created and again when it leaves `live`
(a `disconnect` before the first `connect` does not restart it); `connect` clears it. Reducer rules
(`live` only from `connect`, nothing from `idle`) stay in the slice.

**Closing** (`close()`, idempotent): mark the connection closed, `batcher.dispose()`, forget the
events kept for answers (`forgetEarlyJobEvents()`), clear the mark and the retry timer, remove
every listener it added (socket, Manager, window) by reference, `socket.disconnect()`, then
`socketClosed()` → `idle`. Each listener is added through a helper that records its removal, so
`close()` runs that record and can't miss one. The listeners go before the disconnect, so our own
`io client disconnect` never reaches the handlers.

**Races handled:** a sign-out or an unmount while the runtime is still being imported starts
nothing; a refresh that resolves after its connection closed (sign-out, another account, unmount)
does nothing: no `connect()` on the old socket, no `sessionEnded` for a newer session; a retry
timer is cleared on close; a disposed socket's late events reach no listener; React Strict Mode's
first effect run is cancelled before its import lands, so only the second opens a socket; a
refusal of a token that a refresh has since replaced reconnects without spending another refresh.

**Tests:** `realtime-provider.test.tsx`, with `vi.mock('socket.io-client')` (the F1.9 fake socket
and its Manager), fake `setTimeout`, `Date` and `performance`, a real store, and MSW for the refresh
and the refetches. Lifecycle (nothing connects before sign-in; signed-in → one socket and
`connect()`; a sign-out while the runtime loads → no socket, and one on the next sign-in; signed-out
→ `disconnect()` and no listeners left; a new sign-in → a new socket; unmount; Strict Mode); the
session changing mid-connect (same user: same socket, new token at the handshake; another user: new
socket, the old one's late events ignored); every status rule, including `reconnect_attempt` on the
Manager vs the socket and the 30 s mark counted from the drop; one invalidation per `connect` with
the pending tags in it; a `429` refetch not retried; `connect_error 'unauthorized'` with each
refresh answer and its races; refused handshakes (eleven refusals after a good refresh → refreshes
at 0, 15, 35, 75 and 135 s and `connect()` waits of 5, 10, 20, 40, 60 and 60 s; the 15 s limit at
its edge; a connection that stayed up for 10 s resetting the limit and the backoff, and one dropped
sooner leaving both; server drops right after each connect waiting 5, 10, 20, 40, 60 and 60 s; a
stale token reconnecting without a refresh, and the token counted as sent at the Manager's `open`;
`'unavailable'` answers backing off; a sign-out during a wait); the reactions and their windows; the
two bursts (500 events in 5 s with 3 job pages → at most 2 `{Job,'LIST'}`, at most 6 `GET /jobs`, no
`GET /jobs/:id`; 100 `SUCCEEDED` in 10 s with 5 product pages → at most 3 `{Product,'LIST'}`; the
same 100 with billing mounted → at most 10 `'Billing'` invalidations and 10 `GET /billing`); and
Products' record (a connect re-reads this tab's unfinished product jobs and lets go of one that
ended; a connect looks a lost-answer batch up in its type's job list and records the job Relay
has under its key; a `job.updated` that ends a recorded job frees its products).
