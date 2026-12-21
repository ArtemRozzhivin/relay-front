---
routes:
  - /settings/api-keys
page: api-keys
status: real
---

# API keys

## Purpose

Lets a seller make the keys their own scripts use to call Relay without a password, as many at once
as their plan allows (1 on Free, 5 on Pro), see each key's secret once to copy it, revoke keys, and
learn how a script sends one.

## Access

Any signed-in user, whatever their role, from API keys in the navigation. Each person sees and
manages only their own keys. Signed-out visitors are sent to Sign in, and come back here
afterwards.

## User flows

### See your keys

- **Starts from:** API keys in the navigation.
- **Goal:** check which keys exist, what they may do and whether they are still in use.
- **Steps:** open the page; the list loads.
- **Result:** every key the account ever made, newest first, revoked ones included. A key a
  downgrade to Free switched off reads "Off on your plan", with "upgrade to use it" linking to
  Billing.
- **Next:** create a key, revoke one, upgrade to switch the keys that are off back on, or read
  "Using your key".
- **Blocked when:** the list can't load: the error shows with **Retry**.

### Create a key

- **Starts from:** **New key**, at the top right of the page (under the title on a narrow
  screen).
- **Goal:** get a secret for a script.
- **Steps:** press **New key** → type a name (marked "(required)") and tick **Read**, **Write** or
  both (the form says "choose at least one"; each scope is an option with its description, and a
  press anywhere on it ticks it) → **Create key** → the secret shows once, under the key's name and
  scopes → **Copy key** → **Done**.
- **Result:** the new key appears in the list as Active, without its secret. Closing the dialog
  puts focus back on **New key**. If that key was the plan's last, **New key** now looks disabled
  and ignores presses, and screen readers read why ("Your Free plan allows 1 API key. Revoke one, or
  upgrade for 5.").
- **Next:** put the secret in the script's settings and try the example under "Using your key".
- **Blocked when:** the plan's keys are all active; the list or the plan hasn't loaded yet; too
  many keys were made in the last hour; the server has API keys turned off (the form says so).

The secret is shown in that one dialog only: closing it (with **Done**, the close button or
`Escape`), reloading or leaving the page loses it for good, and going back to the page doesn't bring
it back. A click outside the dialog doesn't close it while the secret shows.

### Revoke a key

- **Starts from:** **Revoke** on the row of a key that is active or off on your plan.
- **Goal:** stop a key from working, for example when it may have leaked, or remove a key that is
  off for good, so an upgrade doesn't switch it back on.
- **Steps:** **Revoke** → read "Revoke this API key?" → **Revoke key** (or **Cancel**).
- **Result:** "API key revoked." The row now reads Revoked with the day, and **New key** turns
  enabled if the plan was full, once the plan's count reloads too. Focus goes back to **Revoke**
  and, once the row reloads without it, to **New key**.
  Anything using the key fails from its very next request. This can't be undone.
- **Next:** create a new key if a script still needs one.
- **Blocked when:** —

### Rotate a key

- **Starts from:** "Your keys", whose description explains rotation for the plan as it is.
- **Goal:** replace an active key with a new one.
- **Steps:** while the plan has room, create the new key (above), move the scripts to it, then
  revoke the old one (above). At the plan's limit (always on Free, with its one key), revoke the old
  key first, then create the new one.
- **Result:** a new active key in the old one's place. Revoking first, scripts using the old key
  stop working from the revoke until they get the new secret.
- **Next:** update every script with the new secret.
- **Blocked when:** —

### Use the key in a script

- **Starts from:** "Using your key", under the list.
- **Goal:** know how a script calls Relay with the key.
- **Steps:** read the header to send, what Read and Write allow, and the example; **Copy example**;
  open the **API reference** (a new tab) for every request a key can make.
- **Result:** the script can call Relay's address shown on the page.
- **Next:** —
- **Blocked when:** —

## What's on the page

The title "API keys", with "Keys let your own scripts call Relay without your password.", and
**New key** on the right; when it is disabled, its hint sits beside it, to its left. Below it,
**Your keys**: "To rotate a key, create the new one, move your scripts to it, then revoke the old
one." or, at the plan's key limit, "Your plan has no room for another key, so to rotate one, revoke
the old key first, then create the new one. Scripts using the old key stop working until they get
the new one.", then the list of keys as a table running the width of the panel. Each row of a key that
isn't revoked ends with **Revoke**. Last, **Using your key**: Relay's address for this dashboard
and a link to the **API reference** in its header, then two columns (one under the other on a
narrow screen): the header a script sends (`Authorization: Bearer relay_…`), what each scope allows
and where a key never works; and a copyable example.

The page never shows a key's secret outside the creation dialog: the list shows only each key's
first 12 characters, and the example uses `$RELAY_API_KEY`, a placeholder for the script's own
setting.

The browser tab reads "API keys · Relay".

## Fields, filters & statuses

| Name             | Type   | Required | Rules / meaning                                                                                                                                                                                                                                     |
| ---------------- | ------ | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name             | Column | —        | The name given when the key was made.                                                                                                                                                                                                               |
| Key              | Column | —        | The key's first 12 characters, then "…", e.g. `relay_AbC123…`. Not secret; enough to tell keys apart.                                                                                                                                               |
| Scopes           | Column | —        | **Read**, **Write** or both, always in that order.                                                                                                                                                                                                  |
| Created          | Column | —        | The day the key was made, e.g. "Dec 5, 2026".                                                                                                                                                                                                       |
| Last used        | Column | —        | How long ago a script last used it ("3 minutes ago"), moving on each minute, or "Never". Relay updates it at most once a minute.                                                                                                                    |
| Status           | Status | —        | **Active**: the key works. **Off on your plan**, with "upgrade to use it" (a link to Billing): a downgrade switched it off; Relay refuses it until an upgrade switches it back on. **Revoked**, with the day: it no longer works, and stays listed. |
| Name (New key)   | Field  | Always   | Marked "(required)". Trimmed; 1–100 characters. "Enter a name." / "Use 100 characters or fewer."                                                                                                                                                    |
| Scopes (New key) | Field  | Always   | At least one: **Read** "Read jobs, pipelines and products (the GET requests)." **Write** "Start, cancel and retry jobs, start pipelines and get upload slips (the POST requests)." None ticked at first. "Choose at least one scope."               |

## States & messages

| State                       | When                                                                                                         | What the user sees                                                                                                                                                                                                                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading                     | The list hasn't loaded yet, or Retry is reloading it                                                         | Placeholder rows; screen readers hear "Loading API keys…"; **New key** disabled                                                                                                                                                                                                                       |
| Plan loading                | The keys have loaded, the plan hasn't yet                                                                    | The keys; **New key** disabled                                                                                                                                                                                                                                                                        |
| Empty                       | The account has never made a key                                                                             | "No API keys yet" — "A key lets a script, such as your store’s sync, work with your catalogue. Create your first one with New key."; **New key** enabled                                                                                                                                              |
| Error                       | The list can't load                                                                                          | "Something went wrong. Please try again." (or "Can't reach Relay. Check your connection."), "Reference: …" with a copy button, **Retry**                                                                                                                                                              |
| Error, too many requests    | The list is asked for too often                                                                              | "Too many requests — try again in {n} s." (in minutes from 2 minutes: "… in {n} min"), counting down, "Reference: …" and **Retry**, which can't be pressed until the wait ends; then "Too many requests — try again shortly."                                                                         |
| Error, list already shown   | Reloading the list fails                                                                                     | The keys stay; the same error and **Retry** show under them                                                                                                                                                                                                                                           |
| New key disabled, plan full | As many keys are active as the plan allows, or a key was just made and the list or the plan hasn't caught up | Free: "Your Free plan allows 1 API key. Revoke one, or upgrade for 5.", "upgrade" linking to Billing (on a server with billing off: "… Revoke one to make another."). Pro: "Your Pro plan allows 5 API keys. Revoke one to make another." "Your keys" explains rotation as revoke first, then create. |
| Plan unavailable            | The plan can't load                                                                                          | Nothing more on this page; **New key** stays enabled, and a create past the limit gets Relay's own message (below)                                                                                                                                                                                    |
| New key disabled, waiting   | Too many keys were made in the last hour                                                                     | "Too many requests — try again in {n} s." (in minutes from 2 minutes: "… in {n} min"); the wait counts down                                                                                                                                                                                           |
| Creating                    | **Create key** was pressed, until Relay answers                                                              | The button reads "Creating…", looks disabled and ignores presses. **Cancel** looks disabled too, and the dialog can't be closed until Relay answers (30 s at most), so the new key's secret can't be lost                                                                                             |
| Waiting, in the form        | Relay says too many keys were made while the form is open                                                    | The same wait in the form, counting down; **Create key** looks disabled and ignores presses until it ends                                                                                                                                                                                             |
| Wait over                   | The countdown ends with the form open                                                                        | The message goes; a screen reader hears "You can try again now."                                                                                                                                                                                                                                      |
| Too many requests, no wait  | The server refuses a create without saying how long to wait                                                  | "Too many requests — try again shortly." in the form                                                                                                                                                                                                                                                  |
| Plan full elsewhere         | A key made in another tab or device, or a plan change, isn't on this page yet                                | Relay's message in the form, naming the plan, e.g. "The Free plan allows one API key; revoke it to make another"; the list and the plan reload and **New key** turns disabled                                                                                                                         |
| Keys turned off             | The server's operator turned API keys off (shown on create)                                                  | "API keys are turned off on this server." in the form; the list stays, and revoking still works                                                                                                                                                                                                       |
| Field errors                | The name or scopes aren't valid                                                                              | The message under the field, and focus on the first field with an error, so screen readers read it; "Some fields aren't valid." when the server gives no field                                                                                                                                        |
| Success, created            | **Create key** worked                                                                                        | "Your new API key" — "Copy it now. You won't see this key again." (with a crossed-out eye), the key's name and scopes, the whole secret, **Copy key**, "Keep it somewhere safe, such as your server's secret settings. If you lose it, revoke this key and create a new one.", **Done**               |
| Copied                      | **Copy key** or **Copy example**                                                                             | "Copied"; if the browser refuses: "Couldn't copy. The text is selected: copy it by hand."                                                                                                                                                                                                             |
| Confirm revoke              | **Revoke**                                                                                                   | "Revoke this API key?" — "Anything using {name} ({first 12 characters}…) stops working on its very next request. You can't undo this." **Cancel** / **Revoke key** ("Revoking…" while it runs: it keeps focus, ignores presses and is read out)                                                       |
| Confirm revoke, key off     | **Revoke** on a key that is off on your plan                                                                 | "Revoke this API key?" — "{name} ({first 12 characters}…) is already off on your plan. Revoked, it stays off even if you upgrade. You can't undo this."                                                                                                                                               |
| Success, revoked            | **Revoke key** worked                                                                                        | "API key revoked."; the row reads Revoked                                                                                                                                                                                                                                                             |
| Key gone                    | The key no longer exists                                                                                     | "This key no longer exists."; the list reloads                                                                                                                                                                                                                                                        |
| Unexpected failure          | Creating or revoking fails for another reason                                                                | "Something went wrong. Reference: {reference}" (or "Can't reach Relay. Check your connection."); the dialog stays open to try again                                                                                                                                                                   |

The table is announced to screen readers as "API keys", and each **Revoke** names its key
("Revoke Shop sync"). While every key is revoked, so no **Revoke** is in it, the keyboard can reach
the table itself, to scroll it sideways on a narrow screen.

The header and the example under "Using your key" can be reached with the
keyboard, to scroll them on a narrow screen; screen readers call them "Authorization header" and
"Example request".

## Known limitations

- The list doesn't update on its own: a key made or revoked in another tab or on another device
  shows after the page is reloaded, or after your next create or revoke here.
- A key can't be renamed or have its scopes changed, and a revoked key can't be deleted: Relay
  offers neither. Make a new key instead; revoked keys stay listed.
- The dashboard can't tell in advance whether the server has API keys turned off; it finds out
  when you try to create one.
- A plan change made elsewhere (an upgrade in another tab, a subscription that ended) shows when
  the page is opened again, or after your next create or revoke here. If the plan can't load,
  **New key** stays enabled and Relay's answer says when the limit is reached.
- A lost secret can't be shown again: revoke the key and create a new one.

## For developers

- **Code:** `src/_pages/api-keys` — `ApiKeysPage` (a server component) puts `CreateApiKey`
  (`features/create-api-key`) in the `PageShell` header's `action`, then two `SectionCard`s: "Your keys",
  whose description is `RotationTip` (a client component reading `useKeyAllowance`), around
  `ApiKeysList` (the table: the key's cells from `ApiKeyCells` under the `API_KEY_COLUMNS`
  headers, both from `entities/api-key` and shared with the admin list, with `offersUpgrade` so a
  key that is off links to Billing, then `RevokeApiKey` from `features/revoke-api-key`; and the
  loading, empty and error states), and `ApiKeyUsage`. Route file:
  `app/(dashboard)/settings/api-keys/page.tsx`.
- **Data:** `GET /api-keys` through `useGetApiKeys`, one cache entry shared by the list, "New key"
  and every Revoke button. `GET /billing` through `useGetBilling` (`entities/billing`), asked on
  every mount of "New key", for `limits.apiKeys` and `usage.apiKeys`. Create invalidates
  `{ApiKey,'LIST'}` and `'Billing'` (also after a `5xx` or no answer, when the key may exist, and
  after a `429 TOO_MANY_API_KEYS`, when this page was stale), revoke `{ApiKey,id}` and `'Billing'`;
  neither upserts, so the secret never enters the cache. The list keeps the API's order (newest
  first).
- **Spec:** [`docs/specs/api-keys.md`](../specs/api-keys.md) — the one-time secret, the plan's key
  limit, keys the plan switched off, revocation, rate limits, and what is never stored.
- **Gotchas:**
  - `ApiKeyUsage` gets the base URL as a prop: the page passes `getPublicApiBaseUrl()`, i.e.
    `NEXT_PUBLIC_API_URL`, which is built into the bundle, so set it before `next build`. The
    reference link is that origin plus `/docs`, opened in a new tab with `noopener noreferrer`.
  - The usage block must never print a real key: the header reads `relay_…` and the example uses
    `$RELAY_API_KEY`.
  - A query error stays set while its refetch runs, so the list shows the skeleton on Retry only
    while it has no rows (`isLoading`); with rows, the error stays under them until a fetch works.
  - A key's status comes from `apiKeyStatus` (`entities/api-key`): `revokedAt` wins over
    `disabledAt`. A key that is off isn't active (the plan doesn't count it), but isn't revoked
    either, so it keeps **Revoke** (`isApiKeyRevoked`).
  - The table is a tab stop of its own (`scrollRegionLabel`) only while every key is revoked. With a
    **Revoke** in it, the keyboard scrolls the table from that button, and a stop on the table would
    come first and take the focus that closing the secret dialog hands on from a disabled **New key**.
  - While creating or blocked, **Create key** is `aria-disabled`, never `disabled`, so keyboard
    focus stays on it after a failed attempt and through the wait; `onSubmit` ignores a press or an
    Enter then. The end of the wait is read from a `StatusAnnouncer` mounted with the form.
  - **New key** is `aria-disabled` too, never `disabled`: the dialog gives focus back to it on
    close even when the plan is now full, and its hint is read as its description.
  - **New key** counts the higher of the plan's `usage.apiKeys` and the active keys in the list,
    plus a key just made that the list doesn't show yet (`useKeyAllowance`): the list and the plan
    refetch apart after a create or a revoke, so it turns enabled only once both show room.
  - **New key**'s hint sits in a row to its left, 16rem wide and two lines high, no taller than
    the page title and description beside it. Its width is held while the list and the plan load,
    so the hint that comes with the plan doesn't wrap the page header and move the panels down. It comes first in the DOM, so its **upgrade** link comes before the button in
    the Tab order, as on screen.
  - Each scope option in the form is a `Label` around the box and its description, so a press
    anywhere on it ticks the box; the box takes its name from the scope's own label
    (`aria-labelledby`) and its description by `aria-describedby`, so it is read "Read", not with
    the description twice.
