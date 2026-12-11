# 0003 · The socket is a cache hint: safe patches, batched invalidations, one batcher per tab

- **Status:** accepted
- **Date:** 2026-12-04
- **Decided by:** the lead (plan decisions L13, L19, L23, L26), from `docs/relay/integration.md` §2
- **Spec:** [`docs/specs/realtime.md`](../specs/realtime.md)

## Context

The API sends one Socket.IO event, `job.updated`, to the account's room
(`relay-api/src/events/events.gateway.ts:91-99`):

- **Best-effort:** it is published after the database commit and never re-sent; a client that was
  disconnected misses it (`relay-api/src/jobs/events/job-events.publisher.ts:14-29`).
- **Out of order:** the API and the worker both write a job, and each event is built from the row
  its own write returned (`relay-api/src/jobs/engine/job-context.factory.ts:322-325`).
- **Partial:** it carries `id`, `status`, `attempts`, `result`, `error`, `progress`,
  `cancelRequested` and `updatedAt`, a field left out meaning `null`; no `type`, no `pipelineId`, no
  `finishedAt` or `modelUsage` (`relay-api/src/jobs/events/job-events.ts:5-14, 23-35`).
- **Many:** progress up to twice a second per job
  (`relay-api/src/jobs/engine/job-context.factory.ts:14-20`), one per job in a bulk retry
  (`relay-api/src/jobs/api/jobs.service.ts:365-367`), hundreds a minute while a pipeline runs. A
  pipeline's batches are created without an event
  (`relay-api/src/jobs/engine/job-transition.service.ts:532-603`). There are no pipeline or product
  events.

Every refetch spends a per-route counter of 300 a minute per account, shared by all its tabs
(`relay-api/src/common/rate-limit/rate-limit.ts:20-22, 36-38`). Lists are infinite queries, and one
invalidation refetches every loaded page ([ADR 0004](0004-infinite-queries-for-cursor-lists.md)).
Four lanes — jobs, pipeline, products and the provider — need one contract before they start.

## Decision

The socket is a hint and `GET` is the truth (rule 8 of
[`docs/relay/README.md`](../relay/README.md#rules-that-hold-everywhere)):

1. **Patch only what is safe.** `applyJobEvent` keeps the copy with the newer `updatedAt`, merges
   with absent meaning `null`, patches `getJob(id)`, and patches a list row only when its status is
   unchanged (realtime.md R1–R4).
2. **Everything else becomes a tag.** A changed status or an unknown job → `{Job,'LIST'}`; a job
   turned final → `{Job,id}`, so only a mounted details query refetches (L13); any event →
   `{Pipeline,id}` for each cached pipeline still running or counting unfinished batches; a
   `SUCCEEDED` event not known to be `MOCK` or `CHARGE` → `{Product,'LIST'}` (R5–R9). Never a `GET`
   per event, and lists carry no per-item tags.
3. **Reactions return tags; the provider owns the batcher** (L19). Each entity exports a reaction
   that may patch its cache and returns the tags it wants refetched. The realtime provider in
   `src/app` holds the one socket and the one batcher of the tab, and is the only code that
   invalidates in response to events.
4. **The batcher throttles per tag.** A tag is invalidated at most once per window, at the window's
   end; a list's `LIST` window is one second per loaded page, at least one second (L26).
5. **Every `connect` refetches everything mounted**, since missed events never come back.
6. The transport — socket factory, connection-status slice, batcher — lives in
   `src/shared/api/realtime` (L19).

## Alternatives considered

- **Invalidate on every event.** Hundreds of invalidations a minute, each refetching every loaded
  page: far past 300 a minute.
- **`GET` each job an event names but the cache lacks.** A pipeline's batches would spend
  `GET /jobs/:id`'s whole budget ([`integration.md` §2](../relay/integration.md#2-realtime), "What
  the dashboard does").
- **Treat events as the source of truth** (an event-sourced client store). They lack fields, the
  ones missed while disconnected never come back, and an event can't say which filtered list a job
  now belongs to.
- **Poll instead.** Laggy, and polling single jobs is exactly what the shared counter can't afford
  (RT-14).
- **RTK Query streaming updates** (`onCacheEntryAdded` on each endpoint, listening to a shared
  socket). Each cache entry would decide its own refetches, so nothing could batch or budget across
  endpoints; the pipeline and product reactions need job events too; and the connect refetch would
  be spread over every endpoint.
- **Per-item tags on lists**, so `{Job,id}` refreshes rows: one job's change would refetch every
  loaded page of every list holding it.
- **Reactions that debounce their own invalidations.** Timers in three entities, no de-duplication
  across them, and fake timers in every reaction test.
- **A debounce (reset on each event) instead of a fixed window.** A running pipeline fires
  continuously, so a debounce would never fire.

## Consequences

- The cost is bounded and testable: about 60 list GETs a minute per tab whatever the event rate,
  one pipeline GET a second while an unfinished pipeline is on screen, burst tests in F1.8 and
  F3.4.
- Reactions are tested with a real store and no timers; only the provider has timers.
- A row whose status changed keeps its old status until its list's window ends: a second per loaded
  page.
- Fields the event lacks (`startedAt`, `finishedAt`, `modelUsage`, `effectCommitted`) stay as cached
  until a refetch, so views decide by `status`.
- A finished pipeline whose batch is retried from another tab or a script isn't refreshed until a
  reconnect or reload (realtime.md, R8).
- Budgets are per tab: several tabs on long lists can still reach a route's 300 a minute; a `429`
  keeps the loaded pages.
- An entity that later reacts to job events follows the same contract and joins the provider's
  union of tags: a change to C8, through a CCR.
