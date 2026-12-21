# 0010 · Products remember their sends per tab, settled against Relay's job list

- **Status:** accepted
- **Date:** 2026-12-21
- **Decided by:** the lead, for Products' bulk actions (PR #92)
- **Spec:** [`docs/specs/product-actions.md`](../specs/product-actions.md)

## Context

Products' bulk actions send a selection to Relay as `ai.enrich` and `image.process` jobs of up to
20 and 50 SKUs, one after another (PROD-18, PROD-19). Relay leaves the client to cope with four
things:

- **No per-product guard.** A product in an unfinished job can go in a second job. Relay skips a
  product only once it is enriched, so while the first AI job runs, the second calls the model
  again and spends the allowance again.
- **The allowance is taken when a worker starts a job**, not when Relay accepts it. A `GET /billing`
  read just after a send doesn't show it yet, and a batch past what is left fails whole, every
  product in it "Couldn't enrich".
- **Lost answers.** A `POST /jobs` with no answer may or may not have made a job; only a replay
  under the same `Idempotency-Key` is safe. Relay's job list carries each job's `idempotencyKey`,
  but has no filter by key, and nothing says how many jobs of a type are unfinished
  ([`screens.md`](../relay/screens.md), the gaps table).
- **The socket is best-effort** ([ADR 0003](0003-socket-as-cache-hint.md)): a job that ends while
  the tab is disconnected sends nothing more, and an event can arrive before the `POST /jobs`
  answer that names its job.

## Decision

- **A record per tab.** Each tab keeps, in `sessionStorage` with a copy in memory, the batches
  whose answer was lost (key, SKUs, when first kept and last sent, per job type), the jobs it
  started that haven't ended (id, type, SKUs, when they started and ended), and the account they
  belong to. A reload keeps it; closing the tab drops it.
- **Bound to the account.** The signed-in viewer claims it; another account's claim clears it, so
  does a sign-out here or in another tab; an expiry keeps it for the same account to carry on.
- **Planning reads it.** A press skips products already on their way, takes this tab's AI jobs off
  the allowance until a billing read includes them, plans no more batches than Relay's cap less
  this tab's unfinished jobs and unreplayed lost-answer batches of the type, and sends a lost-answer batch again only whole, under its
  key.
- **Kept true by events and by Relay.** Every `job.updated` moves it (a status that lands before
  the answer is kept a minute for it). On each socket connect, and before planning while that
  type has a lost-answer batch or an unfinished recorded job, it is settled per job type: the type's job list first
  (newest first, at most 3 pages of 100), then `GET /jobs/:id` only for recorded jobs the list
  didn't show, 5 at a time, at most once per 30 s per type, stopping at the first `429`.

## Alternatives considered

- **`localStorage` and a `BroadcastChannel`, shared by every tab.** Every tab would see every
  send. But two tabs sending at once would have to merge their writes under a lock, and a record
  that outlives every tab needs its own expiry and must be cleared on a sign-out the browser never
  sees (another device). The session's channel carries events, not state. All that for two tabs
  sending the same products, which the lead judged rare.
- **Memory only.** Simplest, but a reload mid-run forgets a lost-answer batch's key: the next press
  sends its products under a new key, starting them twice and, for AI, paying twice.
- **Ask Relay for it**: a per-product guard, a filter by `Idempotency-Key`, a count of unfinished
  jobs per type. It would make most of this unnecessary, but relay-api isn't changed from this
  repository; the missing count is recorded in `screens.md`'s gaps.
- **Poll the jobs, or re-read every recorded job on a timer.** It spends `GET /jobs/:id`'s 300 a
  minute shared by every tab, which ADR 0003 and RT-14 rule out. The settling reads only on a
  connect and before a press, a job list first.

## Consequences

- Another tab doesn't know this tab's sends. It can send the same products again (work done twice,
  and for AI a second spend) or plan past an allowance it can't see; Relay then fails that batch
  whole. Accepted.
- A bounded exception to ADR 0003's "never poll single jobs": single reads only for this tab's own
  unfinished product jobs its job-list read didn't show, per type at most once per 30 s, 5 at a
  time. [`realtime.md`](../specs/realtime.md), [`integration.md`](../relay/integration.md) and
  RT-14 name it.
- The account's SKUs, job ids, keys and user id sit in the tab's `sessionStorage` (never a token)
  until a sign-out or another account; [`session.md`](../specs/session.md) lists them under
  Security & privacy.
- The record and the settling load on every route, about 2 KB gzipped: the app's providers and the
  realtime connection import them.
- A lost-answer batch further back than its type's newest 300 jobs stays held until its products
  are all ticked again; Relay committing a request more than 2 minutes after the batch last went,
  or a clock more than 5 minutes ahead of Relay's, can let a committed batch be forgotten and its
  products sent again (the spec's Limitations).
