# Relay — plans and billing: the integration task

Written 2026-12-15, against the API on `dev` and the live server. The API side of plans and
billing is done and deployed: two plans, Free and Pro, paid through Stripe in **test mode**, where
no real money moves. This file is the task: what to build in the dashboard, in what order, and how
to check it. The route shapes are in [api.md §10](api.md#10-billing-plans-free-and-pro); the limits
and their errors are in [domain.md](domain.md). Where this file and those disagree, those win: tell
the user.

[screens.md](screens.md) opens by saying the API has no billing. That was true before; its
**Billing** section at the end is current, and this file expands it.

---

## 1. What the API offers now

### The plans

|                               | Free        | Pro ($19 a month) |
| ----------------------------- | ----------- | ----------------- |
| Products in the store         | 500         | 5 000             |
| Products sent to the AI model | 100 a month | 5 000 a month     |
| Active API keys               | 1           | 5                 |

The month is the calendar month in UTC; the AI allowance resets at 00:00 UTC on the 1st.

### The routes

Session only (the signed-in user's access token). An API key gets `403 API_KEY_NOT_ALLOWED`.

| Route                    | What it gives                                                                      |
| ------------------------ | ---------------------------------------------------------------------------------- |
| `GET /billing`           | The plan, whether billing is on, the subscription, the plan's limits and the usage |
| `POST /billing/checkout` | `{ url }`: Stripe's payment page for Pro. Send the browser there                   |
| `POST /billing/portal`   | `{ url }`: Stripe's page to cancel, change the card or see invoices                |

Checkout and the Portal are limited to 20 an hour each (`429`, see api.md §9).

### Where Stripe sends the browser back

To the address the API is configured with (`BILLING_RETURN_URL`), with one query parameter added:

| After                    | Query                 |
| ------------------------ | --------------------- |
| A payment                | `?checkout=success`   |
| Leaving the payment page | `?checkout=cancelled` |
| Closing the Portal       | `?portal=closed`      |

Locally that address is `http://localhost:3001/settings/billing`, so the page is
`/settings/billing`. The query says only where the browser came from. **The plan comes from
`GET /billing` alone**: Stripe tells the API by a separate message (a webhook), usually within
seconds of the payment, so right after `?checkout=success` the account may still read Free.

### What the plan changes elsewhere

| Where               | What happens at the limit                                                                                                                                                                                                                                  |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api-keys`    | `429 TOO_MANY_API_KEYS`. `error.message` names the plan: "The Free plan allows one API key; revoke it to make another"                                                                                                                                     |
| A downgrade to Free | Keys past the limit are **switched off**, not revoked: `disabledAt` is set on them in `GET /api-keys`. Upgrading switches them back on. A script calling with one gets `403 API_KEY_DISABLED`                                                              |
| An import           | Rows past the store's limit count as `invalid`, with the reason in the error report: "The store already holds the most products the Free plan allows (500); this row's sku would be another". The job still succeeds                                       |
| AI enrichment       | A batch the month's allowance can't cover is refused whole: its products end `enrichment: { status: 'FAILED', error }`, the error naming the plan, the numbers and the reset date. Nothing was sent to the model, and nothing was charged to the allowance |
| AI enrichment       | The server's own daily AI budget can run out too: `error` is "Relay's AI budget for today is spent; name the product again after 00:00 UTC". This one is not about the plan; upgrading doesn't help                                                        |

### What the API doesn't offer

Don't change the API to get these; build around them as said, and list them for the user.

- **No public prices or limits.** `GET /billing` needs a session. A signed-out pricing section uses
  the table above, from one constant in `shared/config`. Signed-in screens read `limits` from
  `GET /billing`, never the constant.
- **The plan isn't in the login, refresh or token answers.** Read `GET /billing`.
- **No socket event when the plan changes.** Poll after a return from Stripe (§3).
- **No invoice list.** The Portal shows them.
- **No Stripe in the browser.** The dashboard never loads Stripe.js and needs no Stripe key: it asks
  the API for a link and navigates to it.

---

## 2. Run it locally

Billing is off until the user sets Stripe up in `../relay-api/.env`
(`../relay-api/README.md`, "Billing on your machine"). Off, `GET /billing` still answers, with
`billingEnabled: false` and the plan's limits and usage, which Relay still enforces (the AI
allowance included), and checkout and the Portal answer `503 BILLING_DISABLED`. **Build that
state first**: it needs nothing from Stripe.

For the paid states, ask the user for three things in `../relay-api/.env`, and never ask for the
values themselves:

1. `STRIPE_SECRET_KEY` and `STRIPE_PRICE_PRO`, from their Stripe sandbox;
2. `BILLING_RETURN_URL=http://localhost:3001/settings/billing`;
3. `stripe listen` running, which forwards Stripe's messages to the local API (its secret goes in
   as `STRIPE_WEBHOOK_SECRET`). Without it, a payment goes through at Stripe but the account stays
   Free: the polling in §3 times out.

The API and the worker restart after `.env` changes. Test cards, any future date, any CVC:

| Card                  | What Stripe does                        |
| --------------------- | --------------------------------------- |
| `4242 4242 4242 4242` | Pays                                    |
| `4000 0000 0000 0002` | Declines, on Stripe's page              |
| `4000 0025 0000 3155` | Asks for a confirmation step, then pays |

The deployed API (`https://relay-jobs.duckdns.org`) has billing on, in test mode, since
2026-12-14. Since 2026-12-16 its `BILLING_RETURN_URL` is
`https://relay-front.vercel.app/settings/billing` ([integration.md §5](integration.md#5-deployment)).

---

## 3. The tasks, in order

### Task B1 — the billing data

- An `entities/billing` slice: the `Billing` type from api.md §10, and RTK Query endpoints for the
  three routes. `GET /billing` gets a cache tag that the steps below invalidate.
- Add the codes to the error-code map with their copy: `ALREADY_SUBSCRIBED`, `NO_SUBSCRIPTION`,
  `BILLING_DISABLED`, `API_KEY_DISABLED`. For `TOO_MANY_API_KEYS`, show `error.message`: it names the
  plan.
- Invalidate the billing tag when a key is made or revoked (`usage.apiKeys`) and when an import
  finishes (`usage.products`).

### Task B2 — the page, `/settings/billing`

A "Billing" entry under Settings in the app shell. The page has a plan card, three meters and the
actions. Every state, from `GET /billing`:

| State                  | How to tell                               | Plan card                                                           | Action                                       |
| ---------------------- | ----------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------- |
| Billing off            | `billingEnabled: false`                   | Free (or Pro, if it was): no buttons                                | "Billing is off on this server"              |
| Free, never subscribed | `plan: 'FREE'`, `subscription: null`      | Free                                                                | Upgrade to Pro — $19/month                   |
| Pro, renewing          | `plan: 'PRO'`, `cancelAtPeriodEnd: false` | Pro · "Renews on 14 January 2027"                                   | Manage billing                               |
| Pro, cancelled         | `plan: 'PRO'`, `cancelAtPeriodEnd: true`  | Pro · "Pro until 14 January 2027, then Free"                        | Manage billing                               |
| Pro, card failing      | `plan: 'PRO'`, `status: 'past_due'`       | Pro, with a warning: "Your last payment failed; Stripe is retrying" | Manage billing                               |
| Free, after Pro ended  | `plan: 'FREE'`, `subscription` not null   | Free (ignore `cancelAtPeriodEnd` here)                              | Upgrade, and Manage billing for old invoices |

- **Read `plan` first.** `cancelAtPeriodEnd` can stay `true` on a subscription that has already
  ended; on Free, show Free.
- **Meters:** AI products this month (`usage.aiProducts` of `limits.aiProductsPerMonth`, "resets on
  1 January" from `usage.aiResetsAt`), products in the store, active API keys. From 80 % on Free, a
  hint to upgrade.
- A "Test mode" badge next to the Upgrade button, with the 4242 card: nobody pays real money.
- Dates from `currentPeriodEnd` and `aiResetsAt`, written in UTC, so the date doesn't shift by the
  viewer's time zone.

### Task B3 — Upgrade

1. On the click, `POST /billing/checkout`, then `window.location.assign(url)`. The button is
   disabled while the request runs, so a double click makes one request.
2. Ask for the link on the click, never when the page loads, and never store it: a Checkout link
   lasts a day, a Portal link minutes.
3. Errors:
   - `409 ALREADY_SUBSCRIBED` right after a payment means Stripe has it and the API hasn't heard
     yet: show "Checking your upgrade…" and poll as in B4, rather than an error;
   - `503 BILLING_DISABLED`: refetch `GET /billing` (it now says billing is off);
   - `429`: the api.md §9 message with its wait.

### Task B4 — coming back

On `/settings/billing` with a query:

- `?checkout=success`: "Checking your upgrade…", and refetch `GET /billing` every 2 seconds
  until `plan` is `'PRO'`. Then a success toast. After 30 seconds, stop: "Your upgrade is taking
  longer than usual; refresh in a minute."
- `?checkout=cancelled`: "No charge was made."
- `?portal=closed`: refetch `GET /billing`.

Then remove the query (`router.replace` to the bare path), so a reload doesn't start the polling or
the toast again. **Never set the plan from the URL.**

### Task B5 — Manage billing

`POST /billing/portal`, then the same navigation as B3. `409 NO_SUBSCRIPTION` on an account the page
showed as Pro means Stripe no longer has its customer, for example after the sandbox's test data was
deleted. The API has already put the account on Free: show `error.message`, refetch, and the page
shows Upgrade again.

### Task B6 — the plan on the other screens

- **API keys** (`features/create-api-key`, `_pages/api-keys`). The form still assumes one key: the
  fixed hint "Revoke your current key to create a new one." (`create-api-key.tsx:19`) and its test.
  Now:
  - "New key" is disabled when `usage.apiKeys` reaches `limits.apiKeys`, with "Your Free plan allows
    1 API key. Revoke one, or upgrade for 5." (Pro: "…allows 5 API keys. Revoke one to make
    another.");
  - a `429 TOO_MANY_API_KEYS` shows `error.message`;
  - a key with `disabledAt` is listed with an "Off on your plan" badge and "upgrade to use it" (a
    link to `/settings/billing`). It can still be revoked, and it doesn't count as active.
- **New import** (`_pages/new-import`): "312 of 500 products in your store" above the upload, and,
  when the file's rows may not fit, "Rows past your plan's 500 are skipped and listed in the error
  report." A link to upgrade on Free.
- **Pipeline and products:** a product whose enrichment `FAILED` shows `error` as it is: it already
  says which limit, the numbers and when it resets. For the upgrade hint, read the data, not the
  text: on Free with `usage.aiProducts` at `limits.aiProductsPerMonth`, a banner on the pipeline
  page, "This month's AI allowance is used. Upgrade for 5 000 a month."
- **Overview** (optional): the plan's name and the AI meter, linking to `/settings/billing`.

---

## 4. Done when

With billing off:

- [ ] `/settings/billing` shows the plan and the three meters, no buttons, and "Billing is off on
      this server". Nothing on the page calls checkout or the Portal.

With the sandbox set up (§2):

- [ ] Upgrade with 4242: Stripe's page, then back on `/settings/billing?checkout=success`,
      "upgrading…", Pro within seconds, the query gone, the meters on Pro's limits, and keys a
      downgrade had switched off back on.
- [ ] Leaving Stripe's page with its back arrow: "No charge was made."; still Free.
- [ ] Declined card: Stripe says so on its page; nothing changes in the dashboard.
- [ ] A reload during "upgrading…" ends on the right plan, and a reload after it starts no second
      poll or toast.
- [ ] Manage, then cancel in the Portal, then back: "Pro until …, then Free".
- [ ] When the subscription ends (the user ends it in Stripe): Free after a refresh, with the extra
      keys listed as "Off on your plan".
- [ ] On Free with one key: "New key" disabled with the hint; on Pro, five.
- [ ] An import over the store's limit: the job succeeds, the extra rows are invalid, the report
      says why.
- [ ] Every state in B2's table has a component test, and the return handling in B4 has a test for
      each query, following the repo's test conventions.
