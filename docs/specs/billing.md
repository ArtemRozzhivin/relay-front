# Billing

## Summary

A signed-in seller sees their plan (Free or Pro), what it allows and how much of it they use, upgrades
to Pro through Stripe's payment page, and manages or cancels Pro through Stripe's Portal. The dashboard
never touches a card or a Stripe key: it asks Relay for a link and sends the browser there. It is
sensitive because money moves, and complex because the plan changes in Relay only when Stripe's webhook
arrives, after the browser has already come back.

What Relay offers is in [`docs/relay/billing.md`](../relay/billing.md) and
[`api.md` §10](../relay/api.md#10-billing-plans-free-and-pro); the limits and their errors are in
[`domain.md`](../relay/domain.md). This spec says what the dashboard does with them.

## Actors & permissions

- **Any signed-in user** (USER or ADMIN): sees their own plan, upgrades, manages. The routes take only
  the session token; the dashboard never calls them with an API key.
- **Signed out:** `/settings/billing` sends them to sign in, as every dashboard route does.

## Preconditions

- Signed in. `GET /billing` answers even when the server has no Stripe (`billingEnabled: false`).

## Flow

1. **Open** `/settings/billing` (the "Billing" entry in the app shell). `GET /billing` is asked on every
   mount of a screen that shows billing data: usage moves on other screens and in other tabs, and no
   socket event says the plan changed.
2. **Upgrade** (Free, billing on): the click sends `POST /billing/checkout`; on its `{ url }` the browser
   navigates there with `window.location.assign(url)`.
3. **Stripe sends the browser back** to `/settings/billing?checkout=success`, `?checkout=cancelled` or
   `?portal=closed`. The page handles the query once (below) and removes it.
4. **Manage billing** (whenever `subscription` is not null, billing on): `POST /billing/portal`, then
   the same navigation.

## States & transitions

### The plan card, from `GET /billing`

Its heading names the plan ("Free plan", "Pro plan"), so focus landing there reads it. Read the rows
in this order; the first that matches wins.

| Condition                                | Plan card                                                             | Actions                                        |
| ---------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------- |
| `billingEnabled: false`                  | The plan's name, no date line; "Billing is off on this server."       | **None rendered**                              |
| `plan: 'PRO'`, `status: 'past_due'`      | Pro, with a warning: "Your last payment failed; Stripe is retrying."  | Manage billing                                 |
| `plan: 'PRO'`, `cancelAtPeriodEnd: true` | Pro · "Pro until January 14, 2027, then Free"                         | Manage billing                                 |
| `plan: 'PRO'`                            | Pro · "Renews on January 14, 2027"                                    | Manage billing                                 |
| `plan: 'FREE'`, `subscription: null`     | Free                                                                  | Upgrade to Pro — $19/month                     |
| `plan: 'FREE'`, `subscription` not null  | Free (its `cancelAtPeriodEnd` is ignored: the subscription has ended) | Upgrade to Pro — $19/month, and Manage billing |

- On Pro with `currentPeriodEnd: null`, the date line is left out.
- `status` other than `past_due` (`active`, `trialing`, …) reads as renewing.
- Dates (`currentPeriodEnd`, `aiResetsAt`) are written in UTC, in the app's date format ("January 14, 2027"), so
  they don't shift by the viewer's time zone.
- Beside Upgrade, a "Test mode" badge.
- The card's footnote: with Upgrade, "No real money moves: pay with the card 4242 4242 4242 4242,
  any future date and any CVC."; with only Manage billing, "Change your card, see invoices or cancel
  on Stripe's billing page."; none with billing off.

### The meters

Three, each "{used} of {limit}" from `usage` and `limits` — never from a constant:

| Meter                  | Used               | Limit                       | Extra line                                        |
| ---------------------- | ------------------ | --------------------------- | ------------------------------------------------- |
| AI products this month | `usage.aiProducts` | `limits.aiProductsPerMonth` | "Resets on January 1, 2027" (UTC of `aiResetsAt`) |
| Products in the store  | `usage.products`   | `limits.products`           | —                                                 |
| Active API keys        | `usage.apiKeys`    | `limits.apiKeys`            | —                                                 |

- Usage can exceed the limit after a downgrade (3,000 of 500 products): the bar stops at full, the
  numbers stay true, and the meter reads as over.
- **On Free, from 80 % of a limit**, a hint under that meter names what Pro gives, from `PRO_OFFER`
  (`@/entities/billing`): "Upgrade to Pro for 5,000 a month." / "…for 5,000 products." / "…for 5 API
  keys." The hint is text only, so Upgrade stays the card's one button; it shows with billing off too.

### Compare plans

Only while Upgrade is offered (`plan: 'FREE'`, billing on): the account's own `limits` beside
`PRO_OFFER.limits`, with Pro's price. Never on Pro: `GET /billing` doesn't return Free's limits
there, and the dashboard doesn't invent them.

### Coming back from Stripe

| Query on arrival      | Plan read by `GET /billing` | The page                                                                                               |
| --------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------ |
| `?checkout=success`   | already `PRO`               | Toast "You're on Pro now." No polling                                                                  |
| `?checkout=success`   | `FREE`                      | **Upgrading:** "Checking your upgrade…" on the plan card; `GET /billing` every 2 s                     |
| (upgrading)           | turns `PRO`                 | Polling stops; toast "You're on Pro now."                                                              |
| (upgrading)           | still `FREE` after 30 s     | Polling stops; "Your upgrade is taking longer than usual; refresh in a minute." stays on the plan card |
| `?checkout=cancelled` | any                         | Toast "No charge was made."                                                                            |
| `?portal=closed`      | any                         | Nothing more: the mount's `GET /billing` already reads the new state                                   |

- The query is removed as soon as it is read, replacing the address with no history entry, so
  a reload or Back starts no second poll or toast. Other query parameters are left alone; an unknown
  `checkout` or `portal` value is removed and ignored.
- A refused or failed poll doesn't stop the polling; only `PRO` or the 30 s do, counted from the first
  answer that reads Free. Leaving the page stops it.
- If the first `GET /billing` fails, nothing polls: the page shows its error with Retry, and the first
  answer after it decides as the table says.
- **Upgrade refused with `409 ALREADY_SUBSCRIBED`** enters Upgrading exactly as `?checkout=success` does:
  Stripe holds a payment Relay hasn't synced yet. It shows no error.

## Rules & invariants

- **Never** set, show or assume the plan from the URL. Only `GET /billing` says it: `?checkout=success`
  only starts a poll. Nor claim a payment from it: anyone can send a signed-in user that link, so
  Upgrading reads "Checking your upgrade…".
- **Never** ask for a Stripe link before the click, and never keep it: not in storage, the URL, the
  cache or state that outlives the navigation. A Checkout link lasts a day, a Portal link minutes.
- **Navigate only to an `https:` URL.** Any other answer (a `javascript:` URL would run script) is
  treated as a failure: no navigation, "Something went wrong. Please try again."
- **One request per click.** The button is `aria-disabled` from the click until the answer, and after a
  link arrives, until the browser leaves. If the page is restored from the back/forward cache
  (`pageshow` with `persisted`), the buttons are enabled again and `GET /billing` is asked again.
- With `billingEnabled: false`, nothing on the page can call checkout or the Portal.
- The dashboard loads no Stripe.js and holds no Stripe key.
- An upgrade link or offer shows only when `billingEnabled` is true, on this page and every other.

## The plan on other screens

Every screen limited by the plan reads `limits` and `usage` from `GET /billing`, never a constant.
While it loads or after it fails, these screens show none of what follows and work as before: the
API is the authority, and its own error says why it refused.

- **API keys:** "New key" is disabled at `usage.apiKeys >= limits.apiKeys`, with "Your Free plan allows
  1 API key. Revoke one, or upgrade for 5." / "Your Pro plan allows 5 API keys. Revoke one to make
  another." A key a downgrade switched off (`disabledAt`) reads "Off on your plan", with "upgrade to
  use it" linking here; it can still be revoked and doesn't count as active
  ([api-keys.md](api-keys.md)).
- **New import:** "{used} of {limit} products in your store." above the upload, with "Upgrade to Pro
  for 5,000 products" on Free. When the store's products plus the file's rows (exact up to 64 KiB,
  estimated past it) pass the limit: "Rows past your plan's {limit} are skipped and listed in the
  error report." ([csv-import.md](csv-import.md)).
- **Pipeline:** on Free at `usage.aiProducts >= limits.aiProductsPerMonth`, "This month's AI allowance
  is used. Upgrade for 5,000 a month." Never on Pro.
- **Overview:** two figures in its strip: products in the store against the plan's limit, with the
  plan's name, and AI products this month against the allowance, with its UTC reset date; the
  latter leads to Billing. Until `GET /billing` answers they hold placeholders; when it fails they
  read "—" ("Not available" to screen readers) and the strip says why, with Retry. A failed refresh
  keeps the figures.
- **Live:** a mounted `GET /billing` is also asked again when an import or AI batch ends, and on every
  socket connect ([realtime.md](realtime.md) R10).

## Failure & edge cases

| Case                                                           | Expected behaviour                                                              | User sees                                                                |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `GET /billing` fails on load                                   | The page's error state with Retry; no plan card, no buttons                     | The shared error copy for the code, with Retry                           |
| A refetch fails while data is loaded                           | The loaded data stays                                                           | The error under the page header, as other pages show it                  |
| Checkout `503 BILLING_DISABLED`                                | `GET /billing` refetches; the card turns "billing off"; focus stays on the page | "Billing is off on this server."                                         |
| Checkout `409 ALREADY_SUBSCRIBED`                              | Upgrading, as above                                                             | "Checking your upgrade…"                                                 |
| Portal `409 NO_SUBSCRIPTION`                                   | `GET /billing` refetches; the page shows Free and Upgrade; focus stays on page  | `error.message` (Stripe no longer has the customer; the account is Free) |
| Checkout or Portal `429`                                       | The button is enabled again                                                     | The rate-limit copy with its wait                                        |
| Checkout or Portal: no answer                                  | The button is enabled again                                                     | "Can't reach Relay. Check your connection."                              |
| The answer's `url` isn't `https:`                              | No navigation; the button is enabled again                                      | "Something went wrong. Please try again."                                |
| Double click on Upgrade or Manage                              | One request                                                                     | —                                                                        |
| The page is left before the link arrives                       | No navigation; the link is dropped                                              | —                                                                        |
| Back from Stripe with the browser's Back button                | bfcache restore: buttons enabled, `GET /billing` again                          | The page as it is now                                                    |
| Reload during Upgrading                                        | The query is gone: no poll restarts; the plan reads as `GET /billing` says      | Free until the webhook lands, then Pro on the next load                  |
| Upgrade in one tab, the other tab still open                   | The other tab reads the new plan on its next mount of a billing screen          | —                                                                        |
| A button disappears under focus (billing turned off, Pro→Free) | Focus moves to the plan card's heading, never to `<body>`                       | —                                                                        |
