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
   Screen readers hear "{N} product(s) selected" on each change. The search and filters stay
   usable; changing them empties the selection. While the current import is still running, both
   actions are `aria-disabled` and described by "An import is still enriching and processing
   products. Wait until it finishes.", shown beside them: the import's own AI and image batches
   would overlap them and spend the allowance unseen.
3. **Plan.** A press plans the send, batches and keys included, from the ticked products in list
   order:
   - Left out, and said so: for enrichment, products already enriched (Relay would skip them); for
     images, products with no image link and products whose image is already made; and products
     **already on their way**, in a job of that type this tab started that hasn't ended.
   - A batch whose answer was lost (below) goes first, whole and under its key, once all its
     products are ticked. While only some are, those wait: they go in no other batch and stay
     selected. If all its products are ticked and none is left to do, its key is let go.
   - Enrichment only: only as many products as the AI allowance left covers. Left is
     `limits.aiProductsPerMonth − usage.aiProducts` from `GET /billing`, less this tab's AI jobs that
     haven't ended (Relay counts a batch only when a worker starts it), less the ones that ended
     since billing was last read, less the products of lost-answer AI batches not going now. The
     rest stay selected.
   - At most the type's unfinished-job cap in batches, a replayed batch counting as one: 10 AI jobs
     (200 products) or 50 image jobs (2,500 products). The rest stay selected.
4. **Confirm (enrichment only).** A dialog, from the plan. Each opening reads `GET /billing`
   again, and the confirm button can't be pressed until that read has answered:
   - "Enrich {N} products with AI?" — "They go to the AI in {J} jobs and use {N} of the {L} AI
     products left on your {Plan} plan this month."
   - Fewer left than planned: "Only {L} AI products are left on your {Plan} plan this month, so
     {L} are sent and the other {K} stay selected: sent past the allowance, they would come back as
     “Couldn't enrich”. It resets on {date}." When the job cap holds products back too, the
     allowance isn't blamed for them: the "They go to the AI…" sentence, then "The other {K}
     products are past this month’s AI allowance and stay selected: sent, they would come back as
     “Couldn't enrich”. It resets on {date}." and the cap sentence. On Free with billing on,
     "Upgrade for 5,000 a month" links to Billing.
   - Allowance set aside for this tab's sends: "{n} more are set aside for products already on
     their way."
   - None left: titled "No AI products left this month" — "Your {Plan} plan’s {limit} AI products
     for this month are used, so nothing is sent: products past the allowance come back as
     “Couldn't enrich”. It resets on {date}." Only **OK**.
   - Nothing left to send: "Nothing to enrich", with what applies of "{n} stay selected: an earlier
     send with them got no answer and may have started, so they go again only with every product
     of that send selected.", "{n} already on their way are skipped." and "{n} already enriched are
     skipped." Only **OK**. The same sentences show as notes beside a send.
   - Over the cap: "Relay works on at most 10 enrichment jobs at once, so {K} products stay selected
     for when these finish."
   - Billing still loading: "Checking how many AI products are left this month…", the confirm
     button can't be pressed. Billing failed: "How many AI products are left this month couldn’t be
     checked, so nothing is sent until it is.", the error ("Couldn’t check the AI allowance", its
     message and reference) with **Retry**, and the confirm button can't be pressed. With billing
     switched off on the server, `GET /billing` still answers with the plan's limits, and Relay
     still holds the account to them, so they are used as they are.
   - An import started while the dialog was open: its sentence shows as a note and the confirm
     button can't be pressed.
     **Process images** has no dialog: it spends no allowance, and a made image is never lost.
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
  its products, presses of other products, and presses with nothing to send.
- A kept batch goes again only whole and under its key, so Relay replays it (`202`,
  `replayed: true`) instead of starting it twice. If the replayed job has already ended
  (`SUCCEEDED`, `DEAD_LETTERED`, `CANCELLED`), nothing would run: the batch goes once more, at
  once, under a new key, and the outcome counts that one.
- Every job a press starts is recorded (job id, type, SKUs) until it ends: its products are
  skipped as already on their way, and an AI job's products are taken off the allowance left
  until billing has been read after it ended. A job ends for this record on its final
  `job.updated` event; on every socket connect, each job still recorded is read again with
  `GET /jobs/:id`, since the socket says nothing of what ended while it was down or before the
  page loaded (a `404` drops it).
- Both are kept per tab in session storage, with a copy in memory: `relay.product-batches.ai.enrich`
  and `relay.product-batches.image.process` (kept batches), `relay.product-batches.sent` (the
  jobs). A reload keeps them. When the session ends (sign-out, expiry, a refresh that signs out) or
  another account's session replaces it, every `relay.product-batches.*` key and the memory copy
  are cleared.
- `TOO_MANY_UNFINISHED_JOBS` and `TOO_MANY_REQUESTS` stop the run; neither is ever retried on a
  timer.
- **Never** a batch past the AI allowance shown: it would fail whole and turn every product in it
  to “Couldn't enrich”.
- **Never** a send without a `GET /billing` answer read since the dialog opened.
- **Never** more than one run at a time: both actions wait for the one under way, and for a rate
  limit's wait, and for a running import.
- Selection: Load more keeps it; another search or filter empties it (another list, picked unseen);
  a product a refetch removes stops counting and is never sent.

## Failure & edge cases

| Case                                                                  | Expected behavior                                                                                                   | User sees                                                                                                                                                                                                                                 |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A batch gets `429 TOO_MANY_UNFINISHED_JOBS`                           | Stop; that batch and the rest stay selected                                                                         | "… started for {N} products in {J} jobs. Relay is already working on 10 enrichment jobs, the most it takes at once. {K} products weren’t sent and stay selected: send them when some of those jobs finish."                               |
| A batch gets `429 TOO_MANY_REQUESTS`                                  | Stop; count the `Retry-After` wait down; both actions wait for it                                                   | "… Relay is taking too many requests right now. {K} products weren’t sent and stay selected: send them once the wait is over." and "Too many requests — try again in {N} s."                                                              |
| No answer, or a `5xx`                                                 | Stop; the batch keeps its key                                                                                       | "… Can't reach Relay. Check your connection." (or, for a `5xx`, "Something went wrong. Reference: {id}") "Job {i} may have started: sending it again won’t start it twice. {K} products weren’t sent and stay selected: send them again." |
| `422 IDEMPOTENCY_KEY_REUSED`                                          | Stop; that batch's key is let go, so the next press makes a new one                                                 | "… Something went wrong. Please try again. {K} products weren’t sent …"                                                                                                                                                                   |
| A lost-answer batch replays a job that has already ended              | Sent once more at once, under a new key                                                                             | Counted as started                                                                                                                                                                                                                        |
| Some products of a lost-answer batch ticked, not all                  | They aren't sent; they stay ticked                                                                                  | "{n} stay selected: an earlier send with them got no answer and may have started, so they go again only with every product of that send selected."                                                                                        |
| Products pressed again while their job from this tab hasn't ended     | Skipped, unticked                                                                                                   | "{n} were already on their way." (dialog: "{n} already on their way are skipped.")                                                                                                                                                        |
| Pressed again right after a send the allowance cut short              | The AI jobs just sent are taken off what's left, so nothing past it goes                                            | "No AI products left this month" and "{n} more are set aside for products already on their way."                                                                                                                                          |
| `GET /billing` fails                                                  | Enrich sends nothing until a read answers                                                                           | The error, with **Retry**; the confirm button can't be pressed                                                                                                                                                                            |
| The current import is still running                                   | Both actions do nothing                                                                                             | "An import is still enriching and processing products. Wait until it finishes."                                                                                                                                                           |
| The socket was down when a job ended                                  | The next connect reads the job and lets it go                                                                       | Its products stay "on their way" until then                                                                                                                                                                                               |
| The session ends, or another account's session replaces it            | Every kept batch and recorded job is cleared                                                                        | —                                                                                                                                                                                                                                         |
| The first batch is refused                                            | Nothing started                                                                                                     | The sentence starts "Nothing was sent."                                                                                                                                                                                                   |
| Another tab or a pipeline spent the allowance meanwhile               | Relay fails that batch whole (the job succeeds; its products read “Couldn't enrich” with Relay's allowance message) | The products' own status, after the refetch                                                                                                                                                                                               |
| Pressed twice fast, or both actions                                   | The second press does nothing                                                                                       | —                                                                                                                                                                                                                                         |
| The page is left mid-run                                              | Nothing more is sent; the unsent batches keep their keys in the tab                                                 | —                                                                                                                                                                                                                                         |
| Clear selection while sending                                         | The run carries on with what it planned                                                                             | The outcome still shows                                                                                                                                                                                                                   |
| A send empties the selection while focus was in the bar or the dialog | Focus lands on the header box                                                                                       | —                                                                                                                                                                                                                                         |

## Limitations

- The record of jobs is per tab. Another tab, or a script with an API key, can still spend the
  allowance between the dialog's read and the run; Relay then fails that batch whole.
- Batch boundaries aren't shown. A lost-answer batch holds its products until every one of them is
  ticked again (they stay ticked after the press that lost it, so pressing again does it), or until
  the session ends.
- While the socket stays down, a job that ended keeps its products "on their way" until the next
  connect reads it.
- An AI job that ended keeps holding its products' share of the allowance until billing is read
  again; the dialog reads it on each opening.

## Security & privacy

- Nothing new is exposed: the request carries the account's own SKUs. Spending is bounded by the
  allowance read when the dialog opens, less this tab's own unfinished sends, and by Relay's own
  whole-batch refusal.
- Keys in session storage are random UUIDs bound to SKU lists; they grant nothing. Job ids and SKU
  lists are the account's own, and are cleared when its session ends in the tab.

## Implementation

- **Pages:** [`docs/pages/products.md`](../pages/products.md).
- **Code:** `src/_pages/products/model/use-product-selection.ts` (the selection and its clearing
  rule), `ui/selection-bar.tsx`, the checkbox column in `products-table.tsx` and `product-row.tsx`;
  `src/features/process-products` — `config/product-actions.ts` (batch sizes and caps),
  `lib/plan-send.ts` (`planSend`: the batches and every hold), `lib/outcome-message.ts`,
  `model/product-batches.ts` (kept batches and recorded jobs, their storage, and the reactions to
  job events and connects), `model/use-process-products.ts` (the run), `ui/product-actions.tsx`,
  `ui/enrich-confirm.tsx`, `ui/process-outcome.tsx`. `useSubmitJob` (`src/entities/job`),
  `useGetBilling` (`src/entities/billing`). `src/app/providers/realtime/realtime-connection.ts`
  passes job events and connects on; `src/app/providers/forget-product-batches-on-session-change.tsx`
  clears everything when the session ends.
- **API:** `POST /jobs` with `ai.enrich` / `image.process`
  ([api.md](../relay/api.md)), `GET /billing`. What Relay does with each batch:
  [domain.md](../relay/domain.md) and [enrichment.md](../relay/enrichment.md).
