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
   usable; changing them empties the selection.
3. **Plan.** A press plans the send from the ticked products in list order:
   - Left out, and said so: for enrichment, products already enriched (Relay would skip them); for
     images, products with no image link and products whose image is already made.
   - Enrichment only: only as many products as the AI allowance left covers (`GET /billing`:
     `limits.aiProductsPerMonth − usage.aiProducts`). The rest stay selected.
   - At most the type's unfinished-job cap in batches: 10 AI jobs (200 products) or 50 image jobs
     (2,500 products). The rest stay selected.
4. **Confirm (enrichment only).** A dialog, from the plan:
   - "Enrich {N} products with AI?" — "They go to the AI in {J} jobs and use {N} of the {L} AI
     products left on your {Plan} plan this month."
   - Fewer left than planned: "Only {L} AI products are left on your {Plan} plan this month, so
     {L} are sent and the other {K} stay selected: sent past the allowance, they would come back as
     “Couldn't enrich”. It resets on {date}." On Free with billing on, "Upgrade for 5,000 a month"
     links to Billing.
   - None left: titled "No AI products left this month" — "Your {Plan} plan’s {limit} AI products
     for this month are used, so nothing is sent: products past the allowance come back as
     “Couldn't enrich”. It resets on {date}." Only **OK**.
   - All ticked products already enriched: "Nothing to enrich" — "{N} already enriched are
     skipped." Only **OK**.
   - Over the cap: "Relay works on at most 10 enrichment jobs at once, so {K} products stay selected
     for when these finish."
   - Billing still loading: "Checking how many AI products are left this month…", the confirm
     button can't be pressed. Billing failed: "How many AI products are left this month couldn’t be
     checked. Products past the allowance come back as “Couldn't enrich”." and sending is allowed.
     **Process images** has no dialog: it spends no allowance, and a made image is never lost.
5. **Send.** Batches go one at a time (`POST /jobs`, `{ type, payload: { skus } }`), each with its
   own `Idempotency-Key`; the next goes only after the previous answered `202`. The actions are
   `aria-disabled` and busy meanwhile; "Sent {i} of {J} jobs…" shows in the bar, and
   screen readers hear "Sending {J} jobs for enrichment…" (or "image processing") once.
6. **Outcome.** In the bar, a notice with **Dismiss**, read out once. The bar stays for it after
   the selection empties, and goes with **Dismiss**:
   - "{Enrichment | Image processing} started for {N} products in {J} jobs." and **See them in
     Jobs** (`/jobs?type=ai.enrich` or `?type=image.process`).
   - Then, as they apply: "{K} products stay selected: this month’s AI allowance doesn’t cover
     them.", the cap sentence above, "{n} were already enriched." / "{n} already had their image.",
     "{n} had no image link.", and for images, "{n} products enriched without a photo will read
     “Not enriched yet” once their photo is made: enrich them again to use it."
7. **Selection after.** Sent and skipped products are unticked. Products held back (allowance,
   cap) or not sent (a refusal) stay ticked, so pressing again sends them. A full success empties
   the selection: the bar keeps only the outcome, and focus lands on the header box.
8. **Rows.** Nothing changes a row at once. When each job succeeds, the realtime rule R9 refetches
   the list ([realtime.md](realtime.md)), so the statuses move on their own.

## Rules & invariants

- Batches are sent strictly one after another, never in parallel: a refusal then stops everything
  after it, and nothing goes past a cap a parallel burst would overrun.
- Every batch has its own key, made when the press plans it. A batch whose answer was lost keeps
  its key; the next press that asks for all of its SKUs sends it first, with that key, so Relay
  replays it (`202`, `replayed: true`) instead of starting it twice.
- The unsent batches and their keys are kept per tab and per job type in session storage
  (`relay.product-batches.ai.enrich`, `relay.product-batches.image.process`), so a reload keeps
  them; a batch that was answered is dropped from it.
- `TOO_MANY_UNFINISHED_JOBS` and `TOO_MANY_REQUESTS` stop the run; neither is ever retried on a
  timer.
- **Never** a batch past the AI allowance shown: it would fail whole and turn every product in it
  to “Couldn't enrich”.
- **Never** more than one run at a time: both actions wait for the one under way, and for a rate
  limit's wait.
- Selection: Load more keeps it; another search or filter empties it (another list, picked unseen);
  a product a refetch removes stops counting and is never sent.

## Failure & edge cases

| Case                                                                  | Expected behavior                                                                                                   | User sees                                                                                                                                                                                                                                 |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A batch gets `429 TOO_MANY_UNFINISHED_JOBS`                           | Stop; that batch and the rest stay selected                                                                         | "… started for {N} products in {J} jobs. Relay is already working on 10 enrichment jobs, the most it takes at once. {K} products weren’t sent and stay selected: send them when some of those jobs finish."                               |
| A batch gets `429 TOO_MANY_REQUESTS`                                  | Stop; count the `Retry-After` wait down; both actions wait for it                                                   | "… Relay is taking too many requests right now. {K} products weren’t sent and stay selected: send them once the wait is over." and "Too many requests — try again in {N} s."                                                              |
| No answer, or a `5xx`                                                 | Stop; the batch keeps its key                                                                                       | "… Can't reach Relay. Check your connection." (or, for a `5xx`, "Something went wrong. Reference: {id}") "Job {i} may have started: sending it again won’t start it twice. {K} products weren’t sent and stay selected: send them again." |
| `422 IDEMPOTENCY_KEY_REUSED`                                          | Stop; that batch gets a new key for the next press                                                                  | "… Something went wrong. Please try again. {K} products weren’t sent …"                                                                                                                                                                   |
| The first batch is refused                                            | Nothing started                                                                                                     | The sentence starts "Nothing was sent."                                                                                                                                                                                                   |
| Another tab or a pipeline spent the allowance meanwhile               | Relay fails that batch whole (the job succeeds; its products read “Couldn't enrich” with Relay's allowance message) | The products' own status, after the refetch                                                                                                                                                                                               |
| Pressed twice fast, or both actions                                   | The second press does nothing                                                                                       | —                                                                                                                                                                                                                                         |
| The page is left mid-run                                              | Nothing more is sent; the unsent batches keep their keys in the tab                                                 | —                                                                                                                                                                                                                                         |
| Clear selection while sending                                         | The run carries on with what it planned                                                                             | The outcome still shows                                                                                                                                                                                                                   |
| A send empties the selection while focus was in the bar or the dialog | Focus lands on the header box                                                                                       | —                                                                                                                                                                                                                                         |

## Security & privacy

- Nothing new is exposed: the request carries the account's own SKUs. Spending is bounded by the
  allowance read before the press and by Relay's own whole-batch refusal.
- Keys in session storage are random UUIDs bound to SKU lists; they grant nothing.

## Implementation

- **Pages:** [`docs/pages/products.md`](../pages/products.md).
- **Code:** `src/_pages/products/model/use-product-selection.ts` (the selection and its clearing
  rule), `ui/selection-bar.tsx`, the checkbox column in `products-table.tsx` and `product-row.tsx`;
  `src/features/process-products` — `config/product-actions.ts` (batch sizes and caps),
  `lib/plan-send.ts` (`planSend`, `toBatches`), `lib/kept-batches.ts`, `lib/outcome-message.ts`,
  `model/use-process-products.ts` (the run), `ui/product-actions.tsx`, `ui/enrich-confirm.tsx`,
  `ui/process-outcome.tsx`. `useSubmitJob` (`src/entities/job`), `useGetBilling`
  (`src/entities/billing`).
- **API:** `POST /jobs` with `ai.enrich` / `image.process`
  ([api.md](../relay/api.md)), `GET /billing`. What Relay does with each batch:
  [domain.md](../relay/domain.md) and [enrichment.md](../relay/enrichment.md).
