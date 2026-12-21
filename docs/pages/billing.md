---
routes:
  - /settings/billing
page: billing
status: real
---

# Billing

## Purpose

Shows a seller which plan their account is on, Free or Pro, what that plan allows and how much of
it they use. From here they upgrade to Pro, or manage and cancel Pro, on Stripe's own pages. Stripe
is the payment service; the dashboard never sees a card.

## Access

Any signed-in user, whatever their role, from **Billing** in the navigation, under Settings, or from the plan meter at the foot of the
navigation.
Each person sees only their own account's plan. Signed-out visitors are sent to Sign in, and come
back here afterwards, at the same address Stripe sent them to, so a return from Stripe is still
handled.

## User flows

### See your plan and usage

- **Starts from:** Billing in the navigation, or the plan meter under it.
- **Goal:** know the plan, when it renews or ends, and how close the account is to each limit.
- **Steps:** open the page; it loads.
- **Result:** the plan card with its three meters, read fresh each time the page opens, and, on
  Free, **Compare plans**.
- **Next:** upgrade, manage billing, or make room (revoke a key, for example).
- **Blocked when:** the plan can't load: the error shows with **Retry**.

### Upgrade to Pro

- **Starts from:** **Upgrade to Pro — $19/month** on the plan card. It is offered on Free, when
  the server has billing on.
- **Goal:** get Pro's limits.
- **Steps:** **Upgrade to Pro — $19/month** → Stripe's payment page → pay → Stripe sends the
  browser back here. In test mode, pay with the card 4242 4242 4242 4242, any future date and any
  CVC.
- **Result:** "Checking your upgrade…" on the plan card, read out by screen readers, while
  the page waits for Relay to hear from Stripe, asking again every 2 seconds. Then the toast "You're
  on Pro now.", and the card shows Pro with its renewal date. The meters show Pro's limits.
- **Next:** —
- **Blocked when:** billing is off on the server (no button); too many tries in an hour.

From the press until Relay answers, and once Stripe's link has arrived, until the browser leaves,
the button looks disabled and ignores presses. A double click sends one request. If Relay already
has the payment but hasn't switched the plan yet, the page shows "Checking your upgrade…" as
after a payment, with no error.

### Leave Stripe's payment page without paying

- **Starts from:** Stripe's payment page, opened by Upgrade.
- **Goal:** change your mind.
- **Steps:** leave with the back arrow on Stripe's page.
- **Result:** back here with the toast "No charge was made."; the plan is unchanged.
- **Next:** —
- **Blocked when:** —

### Manage or cancel Pro

- **Starts from:** **Manage billing** on the plan card. It is offered whenever the account has, or
  had, a subscription, when the server has billing on.
- **Goal:** cancel Pro, change the card, or see invoices.
- **Steps:** **Manage billing** → Stripe's portal → make the change → close the portal.
- **Result:** back here, with the plan read again: after a cancel, "Pro until January 14, 2027,
  then Free". No toast.
- **Next:** —
- **Blocked when:** billing is off on the server (no button); too many tries in an hour.

### Come back with the browser's Back button

- **Starts from:** a Stripe page opened from here.
- **Goal:** return without finishing on Stripe.
- **Steps:** the browser's Back button.
- **Result:** the page as it is now: the plan is read again, and the buttons work again.
- **Next:** —
- **Blocked when:** —

## What's on the page

The title "Billing", with "Your plan, what it allows, and how much of it you use." Below it, the
**plan card**, one panel that holds the whole plan:

- **Its header** names the plan ("Free plan", "Pro plan"), with the date line under it on Pro
  ("Renews on …" or "Pro until …, then Free"), and the actions on the right: **Manage billing**,
  then a **Test mode** badge beside **Upgrade to Pro — $19/month**.
- **A notice band** under the header, only when there is something to say: "Billing is off on this
  server.", the past-due warning, or an upgrade under way ("Checking your upgrade…" with a turning
  amber spinner, then the slow-upgrade advice).
- **The usage strip**: three meters side by side, divided by lines (stacked on a phone). Each has
  its name, the count in large figures followed by "of {limit}", a bar, and its notes.
- **A footnote**: with Upgrade, "No real money moves: pay with the card 4242 4242 4242 4242, any
  future date and any CVC."; with only Manage billing, "Change your card, see invoices or cancel on
  Stripe's billing page."; nothing when billing is off.

When an upgrade is offered, **Compare plans** follows ("What upgrading to Pro changes."): a table
of the three limits, the account's own beside Pro's, under the column heads "Free" ("Your plan")
and "Pro" ("$19/month"). Each limit's name heads its row, so a screen reader names it with each
number. Wider than a narrow screen, the table scrolls sideways and is a Tab stop of its own, "Plan
limits".

Dates are written in UTC ("January 14, 2027"), so they don't shift with the viewer's time zone.
Numbers use thousands separators ("5,000").

The browser tab reads "Billing · Relay".

## Fields, filters & statuses

| Name                   | Type   | Required    | Rules / meaning                                                                                                                                                                        |
| ---------------------- | ------ | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plan                   | Status | —           | **Free plan** or **Pro plan**, as Relay says. Never taken from the address Stripe sends back.                                                                                          |
| Date line              | Status | Conditional | Pro only. "Renews on January 14, 2027", or "Pro until January 14, 2027, then Free" once cancelled. Left out when Relay gives no date, when a payment failed, and always on Free.       |
| AI products this month | Status | —           | Products sent to the AI model this month, of the plan's monthly allowance, with "Resets on January 1, 2027" (the 1st of next month, UTC).                                              |
| Products in the store  | Status | —           | Products the store holds, of the plan's limit.                                                                                                                                         |
| Active API keys        | Status | —           | Keys neither revoked nor switched off, of the plan's limit.                                                                                                                            |
| Over the limit         | Status | Conditional | After a downgrade, usage can pass the limit: the count turns red ("3,000 of 500"), the bar stops at full in red, and "Over the plan's limit" shows under it. The numbers stay true.    |
| Upgrade hint           | Status | Conditional | Free only, from 80 % of a limit, under that meter: "Upgrade to Pro for 5,000 a month." / "Upgrade to Pro for 5,000 products." / "Upgrade to Pro for 5 API keys." Text only, no button. |
| Test mode              | Status | Conditional | Next to Upgrade: no real money moves; the 4242 card is in the footnote.                                                                                                                |
| Compare plans          | Status | Conditional | Free with billing on: each limit of the account's plan (from Relay) beside Pro's (the dashboard's copy of the offer): AI products a month, products in the store, active API keys.     |

## States & messages

| State                       | When                                                                    | What the user sees                                                                                                                                                 |
| --------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Loading                     | The plan hasn't loaded yet                                              | Placeholder blocks; screen readers hear "Loading billing…"                                                                                                         |
| Error                       | The plan can't load                                                     | "Something went wrong. Please try again." (or "Can't reach Relay. Check your connection."), "Reference: …" with a copy button, **Retry**; no plan card, no buttons |
| Error, too many requests    | The plan is asked for too often                                         | "Too many requests — try again in {n} s.", counting down, and **Retry**, which can't be pressed until the wait ends                                                |
| Error, plan already shown   | Reading the plan again fails                                            | The plan stays; the same error and **Retry** show above it                                                                                                         |
| Billing off                 | The server has no Stripe                                                | The plan's name, "Billing is off on this server.", the meters, and no buttons, footnote or comparison                                                              |
| Free                        | Never subscribed                                                        | "Free plan", **Upgrade to Pro — $19/month**, the test-mode footnote and **Compare plans**                                                                          |
| Free after Pro              | A subscription ended                                                    | "Free plan", **Upgrade to Pro — $19/month** and **Manage billing** (for old invoices), the test-mode footnote and **Compare plans**                                |
| Pro                         | Subscribed, renewing                                                    | "Pro plan", "Renews on January 14, 2027", **Manage billing** and its footnote                                                                                      |
| Pro, cancelled              | Cancelled in the portal, still paid up                                  | "Pro plan", "Pro until January 14, 2027, then Free", **Manage billing** and its footnote                                                                           |
| Pro, payment failed         | Stripe couldn't charge the card and is retrying                         | "Pro plan" with the warning "Your last payment failed; Stripe is retrying.", **Manage billing** and its footnote                                                   |
| Upgrading                   | Back from paying, or Relay already has the payment, while still on Free | "Checking your upgrade…" on the plan card, read out by screen readers                                                                                              |
| Upgrade taking long         | Still Free 30 seconds later                                             | The page stops asking; "Your upgrade is taking longer than usual; refresh in a minute." stays on the plan card, read out by screen readers                         |
| Upgraded                    | Relay reads Pro after a payment                                         | The toast "You're on Pro now."                                                                                                                                     |
| Payment left                | Back from Stripe's payment page without paying                          | The toast "No charge was made."                                                                                                                                    |
| Back from the portal        | The portal was closed                                                   | The plan as it is now; no toast                                                                                                                                    |
| Billing turned off          | Upgrade or Manage pressed after the server turned billing off           | "Billing is off on this server."; the page reads the plan again and the buttons go                                                                                 |
| Subscription gone at Stripe | Manage pressed, but Stripe no longer has the account                    | Relay's own message; the page reads the plan again and shows Free with **Upgrade to Pro — $19/month**                                                              |
| Too many tries              | Upgrade or Manage pressed more than 20 times in an hour                 | "Too many requests — try again in {n} min." (in seconds under 2 minutes); the button works again                                                                   |
| No connection               | Upgrade or Manage gets no answer                                        | "Can't reach Relay. Check your connection."; the button works again                                                                                                |
| Unusable link               | Relay's link to Stripe isn't a secure (https) address                   | "Something went wrong. Please try again."; the browser stays; the button works again                                                                               |

When a button goes while it has the keyboard focus (billing turned off, or Pro ended), focus moves
to the plan card's heading, so screen readers read the new plan.

## Known limitations

- The plan doesn't update by itself: Relay sends no live event when it changes. Another tab shows a
  change the next time its billing page opens.
- After a payment, Pro shows only once Stripe has told Relay, usually within seconds. Past 30
  seconds the page stops waiting and asks for a refresh; a reload during the wait doesn't wait
  again, it shows the plan as Relay has it then.
- No invoice list here: Stripe's portal shows invoices.
- Stripe runs in test mode: no real money moves.
- Relay gives only the account's own limits, so Pro's numbers and price, in the upgrade hints and
  in Compare plans, come from the dashboard's own copy of the Pro offer. On Pro, Free's limits
  aren't known, so there is no comparison.

## For developers

- **Code:** `src/_pages/billing` — `BillingPage` (a client component) composes `PlanCard`, a
  `Panel` with `UpgradePlan` (`features/upgrade-plan`) and `ManageBilling`
  (`features/manage-billing`) in its header and the page's own `UsageStrip`, then `ComparePlans`
  while `planCardView(billing).canUpgrade`. The plan card's rows are `planCardView`, the meters
  `usageMeters` and the comparison `planComparison` (`lib`, Pro's side from `PRO_OFFER`); the copy
  is in `config`. Each meter in the strip is `UsageMeter` (`entities/billing`) with
  `layout="figure"`; the overview uses its one-line `row` layout. Route file: `app/(dashboard)/settings/billing/page.tsx`. Nav entry:
  `src/widgets/app-shell/config/nav-items.ts`.
- **Data:** `GET /billing` through `useGetBilling` (tag `Billing`; the shell's `PlanMeter` reads
  the same query once per dashboard visit), asked on every mount, again on
  a back/forward-cache restore (`pageshow` with `persisted`), and every 2 s while upgrading. The
  features send `POST /billing/checkout` and `POST /billing/portal`.
- **Spec:** [`docs/specs/billing.md`](../specs/billing.md) — the plan card's rows, the return from
  Stripe, the rules for the links, and the failure cases.
- **Gotchas:**
  - `useStripeReturn` reads `checkout` and `portal` once per mount, through nuqs, and removes them
    with a replace (nuqs's shallow update, `history.replaceState`, which Next's router follows):
    no history entry, other parameters kept, an unknown value removed and ignored. A reload or
    another mount finds no query, so nothing repeats.
  - `useBillingPage` is a small state machine: `awaiting` (back from paying, or
    `onAlreadySubscribed`) lets the first answer decide. Pro means the toast, with no polling. Free
    means `polling`, which ends at Pro (the toast) or after 30 s (`timed-out`). Nothing polls
    before a first answer: a failed first load shows **Retry**, and its answer decides. A failed
    poll doesn't stop the polling (RTK Query polls on after a rejection), and unmounting stops it.
  - The toasts run in effects guarded by a ref, since Strict Mode runs a mount effect twice.
  - Each action sits in a wrapper with `useHeadingFocusRescue`: if the focused one leaves, focus
    lands on the plan card's `H2`, which gets `tabindex="-1"` only for that landing.
  - `billing-return.test.tsx` renders with its own nuqs testing adapter. `renderWithProviders`'s
    adapter, with `hasMemory`, re-renders after mount and resets nuqs's queue, which drops a URL
    update made from a mount effect. It simulates another mount by rendering again at the address
    `onUrlUpdate` reported.
