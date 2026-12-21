# Product actions: enrich and process images for a selection

## Summary

On Products, a seller ticks products and sends them to Relay's AI (**Enrich with AI**,
`ai.enrich`) or to the image pipeline (**Process images**, `image.process`) without an import. One
press can become many jobs: Relay takes at most 20 SKUs per AI job and 50 per image job, holds at
most 10 unfinished AI jobs and 50 unfinished image jobs, takes 60 `POST /jobs` a minute, and refuses
a whole AI batch past the month's allowance. Sensitive because it spends the account's monthly AI
allowance and can't be undone; complex because a press is a sequence of requests, any of which can
be refused or lose its answer.

## Actors & permissions

- Any signed-in user, on their own products. The jobs belong to the account; API keys play no part.

## Preconditions

- The products list has loaded, with at least one product.
- At least one product is ticked: the actions live in the selection bar, which shows only then.

## Flow

1. **Select.** Each row has a checkbox named "Select {SKU}"; the header box, "Select all products
   shown", ticks or clears every loaded row and reads mixed when only some are ticked. A selection
   holds SKUs. Ticking a box, or clicking its cell, never opens the product.
2. **The bar.** While one product or more is ticked, a bar at the foot of the products panel
   holds to the bottom of the screen (`sticky`), so it stays in view however far down the list the
   products were ticked: "{N} selected", **Clear selection**, **Enrich with AI**, **Process
   images**. It is in the flow after **Load more**: the rows never move, and scrolled to the end
   the bar sits under **Load more**, never over it. It is a region named "Selected products".
   While it is on screen, the page reserves its height as bottom scroll padding, so a control
   reached with Tab is scrolled clear of it, never left under it.
   Screen readers hear "{N} product(s) selected" on each change. The search and filters stay
   usable; changing them empties the selection. While the current import is still running, both
   actions are `aria-disabled` and described by "An import is still enriching and processing
   products. Wait until it finishes. See the import", shown beside them, **See the import** linking
   to that import's pipeline page: the import's own AI and image batches would overlap them and
   spend the allowance unseen. The page reads the current import again on every visit, so one the
   socket missed the end of doesn't hold them. While that read is still out the first time, both
   are `aria-disabled` with nothing beside them; if it fails, both are usable: Relay still holds
   the caps and the allowance, and the dialog still reads billing.
3. **Plan.** A press plans the send, batches and keys included, from the ticked products in list
   order:
   - Left out, and said so: for enrichment, products already enriched (Relay would skip them); for
     images, products with no image link and products whose image is already made; and products
     **already on their way**, in a job of that type this tab started that hasn't ended.
   - A batch whose answer was lost (below) goes first, whole and under its key, once all its
     products are ticked. While only some are, those wait: they go in no other batch and stay
     selected. If all its products are ticked and none is left to do, its key is let go.
   - Enrichment only: only as many products as the AI allowance left covers. Left is
     `limits.aiProductsPerMonth − usage.aiProducts` from `GET /billing`, less this tab's AI jobs
     whose take that read can't include yet, less the products of lost-answer AI batches not going
     now. Relay takes a batch's allowance just after a worker starts it, so a job is held until a
     billing read that started 10 s or more after its first `RUNNING` event, or any time after it
     ended. The rest stay selected.
   - At most the type's unfinished-job cap in batches, a replayed batch counting as one: 10 AI jobs
     (200 products) or 50 image jobs (2,500 products), less this tab's own recorded jobs of that
     type that haven't ended (below), so a press never plans past what Relay will take. The rest
     stay selected.
4. **Confirm (enrichment only).** A dialog, from the plan. It exists from the first press of
   **Enrich with AI**: ticking products reads nothing. Each opening reads `GET /billing` once
   (after settling this tab's lost-answer AI batches, when there are any; see Rules) and the
   current import again, and until both have answered, and while a newly found import is still
   being looked up, the confirm button reads "Checking your allowance…", is busy and can't be
   pressed. A press meanwhile does nothing, and the answer never confirms on its own. Once the
   check is done, screen readers hear the title, the text and the notes below through a polite
   status region:
   - "Enrich {N} products with AI?" — "They go to the AI in {J} jobs and use {N} of the {L} AI
     products left on your {Plan} plan this month."
   - Fewer left than planned: "Only {L} AI products are left on your {Plan} plan this month, so
     {L} are sent and the other {K} stay selected: sent past the allowance, they would come back as
     “Couldn't enrich”. It resets on {date}." When the job cap holds products back too, the
     allowance isn't blamed for them: the "They go to the AI…" sentence, then "The other {K}
     products are past this month’s AI allowance and stay selected: sent, they would come back as
     “Couldn't enrich”. It resets on {date}." and the cap sentence. On Free with billing on,
     "Upgrade to Pro for 5,000 AI products a month" links to Billing.
   - Allowance set aside for this tab's sends: "{n} more are set aside for products already on
     their way."
   - None left: titled "No AI products left this month" — "Your {Plan} plan’s {limit} AI products
     for this month are used, so nothing is sent: products past the allowance come back as
     “Couldn't enrich”. It resets on {date}." Only **OK**.
   - None left only because of this tab's own sends (usage alone leaves room): titled "No AI
     products free right now" — "The rest of this month’s AI products are set aside for products
     already on their way, so nothing is sent: send these when those jobs finish." Only **OK**.
   - Nothing left to send: "Nothing to enrich", with what applies of "{n} stay selected: an earlier
     send with them got no answer and may have started, so they go again only with every product
     of that send selected.", "{n} already on their way are skipped." and "{n} already enriched are
     skipped." Only **OK**. The same sentences show as notes beside a send.
   - Over the cap: "Relay works on at most 10 enrichment jobs at once, so {K} products stay selected
     for when these finish."
   - No room at all, this tab's own unfinished AI jobs filling the cap: titled "Relay is already at
     its job limit" — the cap sentence above. Only **OK**.
   - Billing still loading: "Checking how many AI products are left this month…", the confirm
     button reads "Checking your allowance…" and can't be pressed. Billing failed: "How many AI
     products are left this month couldn’t be checked, so nothing is sent until it is.", the error
     ("Couldn’t check the AI allowance", its message and reference) with **Retry**, and the confirm
     button can't be pressed. With billing switched off on the server, `GET /billing` still answers
     with the plan's limits, and Relay still holds the account to them, so they are used as they
     are.
   - An import the opening's re-read finds running, or one that started while the dialog was open:
     its sentence shows as a note and the confirm button can't be pressed.

   **Process images** has no dialog: it spends no allowance, and a made image is never lost. For
   the same reason it doesn't re-read the import as the dialog does: it goes by the import state
   the page already holds, and both actions stay disabled while that import runs or is being
   looked up. With lost-answer image batches kept, it settles them (below) first, then plans from
   the selection as it is at that moment: a product a refetch removed meanwhile isn't sent.

5. **Send.** Batches go one at a time (`POST /jobs`, `{ type, payload: { skus } }`), each with its
   own `Idempotency-Key`; the next goes only after the previous answered `202`. The actions are
   `aria-disabled` and busy meanwhile; "Sent {i} of {J} jobs…" shows in the bar, and
   screen readers hear "Sending {J} jobs for enrichment…" (or "image processing") once.
6. **Outcome.** In the bar, a notice with **Dismiss**, read out once. The bar stays for it after
   the selection empties, and goes with **Dismiss**:
   - "{Enrichment | Image processing} started for {N} products in {J} jobs." and **See them in
     Jobs** (`/jobs?type=ai.enrich` or `?type=image.process`).
   - Then, as they apply: the lost-answer sentence above, "{K} products stay selected: this month’s
     AI allowance doesn’t cover them.", the cap sentence above, "{n} were already enriched." /
     "{n} already had their image.", "{n} were already on their way.", "{n} had no image link.",
     and for images, "{n} products enriched without a photo will read “Not enriched yet” once their
     photo is made: enrich them again to use it.", counted over the batches that went, also when
     the run stopped partway.
7. **Selection after.** Sent and skipped products (already done, already on their way, no image
   link) are unticked. Products held back (allowance, cap, a lost-answer batch not ticked in full)
   or not sent (a refusal) stay ticked, so pressing again sends them. A full success empties
   the selection: the bar keeps only the outcome, and focus lands on the header box.
8. **Rows.** Nothing changes a row at once. When each job succeeds, the realtime rule R9 refetches
   the list ([realtime.md](realtime.md)), so the statuses move on their own.

## Rules & invariants

- Batches are sent strictly one after another, never in parallel: a refusal then stops everything
  after it, and nothing goes past a cap a parallel burst would overrun.
- Every batch has its own key, made when the press plans it. A batch is kept, with its key and
  SKUs, from just before its request until an answer settles it, so a reload mid-request keeps it
  too. It stays kept when the answer was lost (no answer, `5xx`), or when a kept batch's replay is
  rate-limited; any other answer lets it go. Kept batches are **merged**, never replaced: a press
  touches only the batches it sends, so a lost-answer batch outlives presses that don't tick all
  its products, presses of other products, and presses with nothing to send. A dialog whose plan
  finds a kept batch's products all ticked and none left to do lets its key go on showing.
- **Settling, one job type at a time.** Each kept batch records when it was first kept and when
  it last went. The tab settles every type that has kept batches or unfinished recorded jobs on
  each socket connect; opening the dialog settles `ai.enrich` only, and only while an AI batch is
  kept; pressing **Process images** settles `image.process` only, and only while an image batch is
  kept. Settling a type reads `GET /jobs?type={type}&limit=100` (the API's largest page) newest
  first, page by page, at most 3 pages, until it has reached a job created more than 5 minutes
  (clock skew) before the oldest kept batch and has seen every recorded job of that type that
  hasn't ended.
  - A job with a kept batch's key: the batch becomes a recorded job under that id (a final one
    only holds allowance until billing is read again).
  - No such job: the batch is forgotten only if the pages read reach back past 5 minutes before
    that batch was first kept (judged for each batch, so one further back holds no newer one), and
    the list read started 2 minutes or more after its last send (a request this tab gave up on, a
    replay's included, may still be committing). It is judged as it is when the list answers: a
    batch re-sent while the list was out is kept, and one gone meanwhile is skipped. A batch whose
    request is out right now is left to its answer.
- An answer, or a settling's job list, that lands after the batches were cleared (a sign-out, or
  another account) is dropped: the batches remember the account they were sent under, and nothing
  is written for another or for none.
- A kept batch goes again only whole and under its key, so Relay replays it (`202`,
  `replayed: true`) instead of starting it twice. If the replayed job has already ended
  (`SUCCEEDED`, `DEAD_LETTERED`, `CANCELLED`), nothing would run: the batch goes once more, at
  once, under a new key, and the outcome counts that one.
- Every job a press starts is recorded (job id, type, SKUs, when it started and ended) until it
  ends: its products are skipped as already on their way, and an AI job's products are taken off
  the allowance left until a billing read includes its take (above). A job starts for this
  record on its first `RUNNING` event (or a non-`QUEUED` answer) and ends on its final
  `job.updated` event. An event can land before the `POST /jobs` answer that names its job: the
  latest status seen for a product job not recorded yet is kept for 60 s and applied when the
  answer records the job, so a job that ended first isn't left "on their way". The socket says
  nothing of what ended while it was down or before the page loaded, so the same settling updates
  each recorded job of its type from the job list it read; one the pages didn't show is read with
  `GET /jobs/:id`. A `404`, or a list read to its end without the job, drops it.
- Each type settles once at a time and not again within 30 s of its last settling; single job
  reads go at most 5 at once, and the first `429` stops the settling, leaving the rest for the
  next time. Billing reads are compared by when the request started, never by when it answered.
- Both are kept per tab in session storage, with a copy in memory: `relay.product-batches.ai.enrich`
  and `relay.product-batches.image.process` (kept batches), `relay.product-batches.sent` (the
  jobs), and `relay.product-batches.owner` (the account they were sent under). A reload keeps
  them, and so does a token refresh. A sign-out, here or in another tab, clears every
  `relay.product-batches.*` key and the memory copy. An expiry keeps them: the same account
  signing back in carries on with them. Any other account's session (after an expiry, on a page
  load, or replacing the session) clears them, since its id isn't the stored owner.
- `TOO_MANY_UNFINISHED_JOBS` and `TOO_MANY_REQUESTS` stop the run; neither is ever retried on a
  timer.
- **Never** a batch past the AI allowance shown: it would fail whole and turn every product in it
  to “Couldn't enrich”.
- **Never** more batches in a press than the type's cap less this tab's own unfinished jobs of
  that type.
- **Never** a send without a `GET /billing` answer, and an answer to the import re-read, read
  since the dialog opened.
- **Never** more than one run at a time: both actions wait for the one under way, and for a rate
  limit's wait, and for a running import.
- Selection: Load more keeps it; another search or filter empties it (another list, picked unseen);
  a product a refetch removes stops counting and is never sent, also when it goes while **Process
  images** waits for a settling.

## Failure & edge cases

| Case                                                                  | Expected behavior                                                                                                   | User sees                                                                                                                                                                                                                                                             |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A batch gets `429 TOO_MANY_UNFINISHED_JOBS`                           | Stop; that batch and the rest stay selected                                                                         | "… started for {N} products in {J} jobs.", "Too many jobs of this type are unfinished. Try again when one of them finishes." and "{K} products weren’t sent and stay selected: …" (not Relay's message, which names the type by its code and asks to send "this one") |
| A batch gets `429 TOO_MANY_REQUESTS`                                  | Stop; count the `Retry-After` wait down; both actions wait for it                                                   | "… Too many requests — try again shortly. {K} products weren’t sent and stay selected: send them once the wait is over." and "Too many requests — try again in {N} s."                                                                                                |
| This tab's own unfinished jobs of the type fill the cap               | Nothing is planned past it; the products stay selected                                                              | Dialog: "Relay is already at its job limit" and the cap sentence, only **OK**; images: "Nothing was sent." and the cap sentence                                                                                                                                       |
| No answer, or a `5xx`                                                 | Stop; the batch keeps its key                                                                                       | "… Can't reach Relay. Check your connection." (or, for a `5xx`, "Something went wrong. Reference: {id}") "Job {i} may have started: sending it again won’t start it twice. {K} products weren’t sent and stay selected: send them again."                             |
| `422 IDEMPOTENCY_KEY_REUSED`                                          | Stop; that batch's key is let go, so the next press makes a new one                                                 | "… Something went wrong. Please try again. {K} products weren’t sent …"                                                                                                                                                                                               |
| A lost-answer batch replays a job that has already ended              | Sent once more at once, under a new key                                                                             | Counted as started                                                                                                                                                                                                                                                    |
| Some products of a lost-answer batch ticked, not all                  | They aren't sent; they stay ticked                                                                                  | "{n} stay selected: an earlier send with them got no answer and may have started, so they go again only with every product of that send selected."                                                                                                                    |
| Products pressed again while their job from this tab hasn't ended     | Skipped, unticked                                                                                                   | "{n} were already on their way." (dialog: "{n} already on their way are skipped.")                                                                                                                                                                                    |
| Pressed again right after a send the allowance cut short              | The AI jobs just sent are taken off what's left, so nothing past it goes                                            | "No AI products free right now" — "The rest of this month’s AI products are set aside for products already on their way, …"                                                                                                                                           |
| This tab's AI jobs are running when the dialog opens                  | Each is held until a billing read started 10 s after its first `RUNNING` event; after that, usage has it            | "{n} more are set aside for products already on their way." for the ones still held                                                                                                                                                                                   |
| A lost-answer batch's job was committed by Relay                      | The next settling finds its key in the job list and records it under that job; it's freed when the job ends         | Its products are "on their way" until then; no allowance held once billing is read after the end                                                                                                                                                                      |
| A lost-answer batch was never committed                               | The next settling, 2 minutes or more after its last send, finds no job with its key and forgets it                  | —                                                                                                                                                                                                                                                                     |
| The job list can't be read, or doesn't reach back far enough          | The kept batch stays as it is until a later settling                                                                | As before                                                                                                                                                                                                                                                             |
| The settling hits `429 TOO_MANY_REQUESTS`                             | It stops; the rest waits for the next connect, dialog or press (that type not within 30 s)                          | —                                                                                                                                                                                                                                                                     |
| Confirm pressed while the allowance is being read                     | Nothing; the button reads "Checking your allowance…" and is busy                                                    | The button, until the read answers                                                                                                                                                                                                                                    |
| `GET /billing` fails                                                  | Enrich sends nothing until a read answers                                                                           | The error, with **Retry**; the confirm button can't be pressed                                                                                                                                                                                                        |
| The current import is still running                                   | Both actions do nothing; the page reads the import again on each visit, and the dialog on each opening              | "An import is still enriching and processing products. Wait until it finishes." and **See the import**                                                                                                                                                                |
| An import started since the page last read it                         | The dialog's own re-read finds it; confirm can't be pressed until that read and the import's lookup answer          | "Checking your allowance…", then the import's sentence as a note                                                                                                                                                                                                      |
| The current import is still being looked up                           | Both actions do nothing until the read answers                                                                      | —                                                                                                                                                                                                                                                                     |
| The current import can't be looked up                                 | Both actions are usable                                                                                             | —                                                                                                                                                                                                                                                                     |
| The socket was down when a job ended                                  | The next connect or reload reads it and lets it go (a press too, only while a batch of that type lost its answer)   | Its products stay "on their way" until then                                                                                                                                                                                                                           |
| A job's final event lands before its `POST /jobs` answer              | The status is kept for 60 s and applied when the answer records the job                                             | Its products are free at once                                                                                                                                                                                                                                         |
| Sign-out here or in another tab, or another account's session         | Every kept batch and recorded job is cleared                                                                        | —                                                                                                                                                                                                                                                                     |
| A send's answer lands after a sign-out cleared the batches            | Dropped: nothing is recorded, and the run stops                                                                     | —                                                                                                                                                                                                                                                                     |
| The session expires and the same account signs back in                | Everything is kept                                                                                                  | —                                                                                                                                                                                                                                                                     |
| The first batch is refused                                            | Nothing started                                                                                                     | The sentence starts "Nothing was sent."                                                                                                                                                                                                                               |
| Another tab or a pipeline spent the allowance meanwhile               | Relay fails that batch whole (the job succeeds; its products read “Couldn't enrich” with Relay's allowance message) | The products' own status, after the refetch                                                                                                                                                                                                                           |
| Pressed twice fast, or both actions                                   | The second press does nothing                                                                                       | —                                                                                                                                                                                                                                                                     |
| The page is left mid-run                                              | Nothing more is sent; the batch out stays kept until an answer settles it. Unsent batches were never kept           | — (the next press plans the unsent products afresh, under new keys)                                                                                                                                                                                                   |
| Clear selection while sending                                         | The run carries on with what it planned                                                                             | The outcome still shows                                                                                                                                                                                                                                               |
| A refetch drops a product while **Process images** waits to settle    | It plans from the selection after the settling, so that product isn't sent                                          | —                                                                                                                                                                                                                                                                     |
| A send empties the selection while focus was in the bar or the dialog | Focus lands on the header box                                                                                       | —                                                                                                                                                                                                                                                                     |

## Limitations

- The record of jobs is per tab ([ADR 0010](../adr/0010-per-tab-record-of-product-sends.md)).
  Another tab, or a script with an API key, can still spend the allowance between the dialog's
  read and the run; Relay then fails that batch whole. Their unfinished jobs, and a retried import
  batch, also take places under Relay's cap that the press can't see: it learns of them only from
  a refusal.
- Batch boundaries aren't shown. A lost-answer batch holds its products until a settling finds out
  what Relay did with it, every one of its products is ticked again, or a sign-out. Settling reads
  at most 300 jobs of that type back: under a flood of newer jobs, a batch further down stays held
  (newer batches are still settled). A request that Relay takes more than 2 minutes to commit
  after its answer was lost, or a clock more than 5 minutes ahead of Relay's with 100 newer jobs
  of that type in between, can still let a committed batch be forgotten and its products sent
  again.
- While the socket stays down, a job that ended keeps its products "on their way" until the next
  connect or a reload reads it (not within 30 s of that type's last settling). The dialog and an
  images press read it too, but only while a send of that type has lost its answer. A final event
  Relay fails to publish while the socket stays up has the same effect.
- An AI job holds its products' share of the allowance until a billing read started 10 s after it
  began, or after it ended. A worker slower than that to take it leaves the read short, and Relay
  then fails the batch past the allowance whole, as with another tab's spending.

## Security & privacy

- Nothing new is exposed: the request carries the account's own SKUs. Spending is bounded by the
  allowance read when the dialog opens, less this tab's own sends that read can't include, and by
  Relay's own whole-batch refusal.
- Keys in session storage are random UUIDs bound to SKU lists; they grant nothing. Job ids and SKU
  lists are the account's own, are stored with its id, and are cleared on a sign-out or when
  another account's session appears in the tab.

## Implementation

- **Pages:** [`docs/pages/products.md`](../pages/products.md).
- **Code:** `src/_pages/products/model/use-product-selection.ts` (the selection and its clearing
  rule), `ui/selection-bar.tsx`, the checkbox column in `products-table.tsx` and `product-row.tsx`;
  `src/features/process-products` — `config/product-actions.ts` (batch sizes and caps,
  `BATCH_JOB_TYPES`), `config/settle-timing.ts` (the settling's and the hold's timings),
  `lib/plan-send.ts` (`planSend`: the batches and every hold), `lib/outcome-message.ts`,
  `model/product-batches.ts` (kept batches and recorded jobs, their owner, their storage, and the
  reactions to job events), `model/settle-product-batches.ts` (the settling against Relay's jobs),
  `model/use-enrich-plan.ts` (the dialog's reads and plan), `model/use-process-products.ts` (the
  run), `ui/product-actions.tsx`, `ui/enrich-confirm.tsx`, `ui/process-outcome.tsx`.
  `useSubmitJob`, `readJob` and `readJobsPage` (`src/entities/job`), `useGetBilling`
  (`src/entities/billing`), `useCurrentPipeline` (`src/features/find-current-pipeline`), and
  `readSessionJson` / `writeSessionJson` (`@/shared/lib`) for session storage.
  `src/app/providers/realtime/realtime-connection.ts`
  passes job events and connects on; `src/app/providers/forget-product-batches-on-session-change.tsx`
  claims the batches for the signed-in account and clears them on a sign-out.
- **API:** `POST /jobs` with `ai.enrich` / `image.process`
  ([api.md](../relay/api.md)), `GET /billing`, `GET /jobs?type=` and `GET /jobs/:id` (settling),
  `GET /pipelines/:id` (the import gate). What Relay does with each batch:
  [domain.md](../relay/domain.md) and [enrichment.md](../relay/enrichment.md).
