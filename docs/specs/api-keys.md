# API keys

## Summary

How a seller makes the API keys their own scripts use to call Relay, sees each secret exactly once,
and revokes them. It is sensitive twice over: the secret is a bearer credential that the API
returns in one answer only and never again, and revoking is irreversible and takes effect on the
very next request. An account holds as many active keys as its plan allows (1 on Free, 5 on Pro),
read from `GET /billing`; at the limit, rotating means revoking first.

What the API does is in [`api.md` §7](../relay/api.md#7-api-keys-for-the-sellers-own-scripts) and
[`domain.md` §6](../relay/domain.md#6-api-keys-and-roles); this spec says what the dashboard does
about it. The screen itself (the list, "Using your key", rotation copy) is the API keys page,
[`docs/pages/api-keys.md`](../pages/api-keys.md).

Covers KEYS-02..05, KEYS-07..09 and M10 ([`docs/requirements.md`](../requirements.md)); the list
and display pieces (KEYS-01) and the page (KEYS-06, 10, 11) are described in the page doc.

## Actors & permissions

- **Signed-in user**, role `USER` or `ADMIN` — lists, creates and revokes **their own** keys. The
  API scopes every route to the caller's account: another account's key id answers
  `404 API_KEY_NOT_FOUND`.
- **A script holding a key** — can't reach these routes at all: `/api-keys` takes a session only
  (`403 API_KEY_NOT_ALLOWED`). The dashboard always calls them with the session's access token.
- **The operator** — may turn keys off (`API_KEYS_ENABLED=false`). The dashboard can't ask whether
  keys are on (M10); it learns it from the create's `403 API_KEYS_DISABLED`. An admin's bulk revoke
  of every account's keys is [below](#admin-bulk-revoke).
- **Another tab of the same browser** — shares the account, not the dashboard's state: it may create
  or revoke a key this tab's list doesn't show yet. Key changes have no socket event, so a tab
  learns of them only from its own refetches and from the API's answers.

## Preconditions

- Signed in (the dashboard routes are guarded, [`session.md`](session.md)).
- `GET /api-keys` and `GET /billing` have answered: until both have, the dashboard doesn't know
  whether the plan has room, and "New key" stays disabled. `GET /billing` failing is the exception
  ([§1](#1-can-a-key-be-made)).
- Copy needs the Clipboard API (a secure context: `localhost` or HTTPS); without it, Copy selects
  the secret for the user to copy by hand.

## Flow

### 1. Can a key be made?

"New key" is enabled only when **all** hold:

1. the key list has loaded (`useGetApiKeys().apiKeys` is defined) and `GET /billing` has answered
   or failed;
2. the plan has room: the keys in use are fewer than `limits.apiKeys`. The keys in use are the
   higher of the plan's `usage.apiKeys` and the list's active keys (`countActiveKeys`), plus a key
   this tab just made that the list doesn't show yet (step 4). The list and the plan refetch apart
   after a create or a revoke, so neither alone may enable the button early;
3. no rate-limit wait is running (step 6).

If `GET /billing` fails, 2 isn't checked: the API is the authority, and its
`429 TOO_MANY_API_KEYS` says why a create is refused. Keys that are off on the plan
([§9](#9-keys-the-plan-switched-off)) never count.

Otherwise it is `aria-disabled`: it ignores presses but keeps its place in the Tab order, so a
dialog it opened gives focus back to it when it closes, and its hint is read. When 2 fails, the
hint names the plan, built from `PLAN_NAMES`, `limits.apiKeys` and `PRO_OFFER`
(`entities/billing`): on Free, "Your Free plan allows 1 API key. Revoke one, or upgrade for 5.",
"upgrade" a link to `/settings/billing`; on Pro, or on Free while `billingEnabled` is false (no
upgrade is possible), "Your … plan allows {n} API keys. Revoke one to make another.". During a wait
it reads the wait ("Too many requests — try again in 60 min."). The hint is linked to the button
with `aria-describedby`.

### 2. Fill in the form

"New key" opens the "New API key" dialog: a **name** (trimmed, 1–100 characters, the API's own
limit) and **scopes**, `Read` and/or `Write`, each with what it allows. No scope is pre-ticked: the
user chooses what the key may do. Both are marked as required before any submit: Name with
"(required)" and `aria-required`, the scopes in their legend, "Scopes (choose at least one)". The
form checks both before sending: "Enter a name.", "Use 100 characters or fewer.", "Choose at least
one scope.". A failed check moves focus to the first field with an error (Name, or else the first
scope), which carries the message as its description, so a screen reader reads it; every scope box
carries the scopes message.

### 3. Create

1. "Create key" sends `POST /api-keys` `{ name, scopes }` (the name trimmed, scopes in the order
   `read`, `write`) through `useCreateApiKey`. The button reads "Creating…" and is `aria-disabled`
   until the answer, and the form ignores a press or an Enter meanwhile, so one press makes one
   request and keyboard focus stays on the button. No `Idempotency-Key`: the route takes none.
2. Until the answer, the dialog can't be closed: Cancel is `aria-disabled`, and `Escape`, the close
   button and a click outside do nothing. A create closed mid-flight would still make its key, and
   its secret would have no dialog left to show in. The request gives up after 30 s without an
   answer (`timeout` on the endpoint), so a hung request holds the dialog for 30 s at most.
3. **201** → the dialog swaps the form for the secret (step 4). The answer also invalidates the
   key list and the plan (`'Billing'`), which refetch and now show the new key, without its secret,
   and count it.
4. A failure keeps the form open with the copy in [Failure & edge cases](#failure--edge-cases).
   Nothing is retried on its own. When the outcome is unknown (`isOutcomeUnknown`: a `5xx`, no
   answer, the 30 s timeout), the key may have been made, so the answer invalidates the key list
   and the plan too: a key that was made shows in the list and is counted. A
   `429 TOO_MANY_API_KEYS` invalidates both as well: this tab's count or limit was stale.

### 4. The secret, once

1. The dialog becomes "Your new API key", described as "Copy it now. You won't see this key again."
   It shows the key's name and scopes, the whole secret (`relay_…`, 49 characters) in a monospace
   block, a **Copy key** button and "Keep it somewhere safe, such as your server's secret settings. If you lose it, revoke this
   key and create a new one.".
2. Copy writes the secret to the clipboard and announces "Copied". If the clipboard refuses (or
   doesn't exist), it selects the secret and announces "Couldn't copy. The text is selected: copy
   it by hand." (KEYS-10).
3. The dialog holds the create answer (the secret, with the key's name and scopes) in its own React
   state and nowhere else. The parent keeps only the
   new key's **id**, so that "New key" counts that key until the refetched list contains it, even if
   the dialog is closed before the refetch lands.

### 5. Close

"Done", the close button or `Escape` close the dialog; a click outside doesn't, so a stray click
can't lose the secret (the form step still closes on one, except while its create runs: step 3).
Closing **unmounts**
it: the secret leaves the DOM and the React tree, and no copy of it remains anywhere in the
dashboard. Reopening "New key" (possible while the plan has room) shows an empty form, never the
old secret. Reloading or leaving the page while the secret shows has the same effect: on
`pagehide` the dialog closes synchronously (`flushSync`), so the back/forward cache stores the page
without it, and a page that comes back from that cache anyway (`pageshow` with `persisted`) closes
it. The form step stays open across both.

### 6. Rate limit

`POST /api-keys` allows 10 an hour per account, and the request over the limit blocks the route for
a full hour ([`api.md`](../relay/api.md#rate-limits-and-429), AD1). A `429 TOO_MANY_REQUESTS` with
`Retry-After` starts a countdown owned by the "New key" control, not by the dialog, so it outlives
closing the dialog: the form's button ignores presses (`aria-disabled`, so it keeps focus) and
"New key" stays disabled, and the wait shows in seconds under 120 s and in whole minutes from there.
When it ends with the form open, "You can try again now." is read out. It is never retried on a
timer. A reload forgets the countdown; the next try gets the remaining block from the API.

### 7. Revoke

1. Each **unrevoked** key, active or off on the plan ([§9](#9-keys-the-plan-switched-off)), has a
   "Revoke" button (accessible name "Revoke {name}"); a revoked key has none.
2. It opens "Revoke this API key?": "Anything using {name} ({prefix}…) stops working on its very
   next request. You can't undo this.", with "Cancel" and "Revoke key"; for a key that is off, "{name}
   ({prefix}…) is already off on your plan. Revoked, it stays off even if you upgrade. You can't
   undo this.". Nothing is sent until "Revoke key".
3. "Revoke key" sends `POST /api-keys/:id/revoke` through `useRevokeApiKey`; it reads "Revoking…"
   until the answer, read out once, and is `aria-disabled` (so it keeps focus) and ignores presses,
   a double click's second one included.
4. **200** → the dialog closes, "API key revoked." is toasted, and the answer invalidates that key's
   tag and the plan, so the list refetches and shows it revoked. "New key" becomes enabled once both
   the list and the plan's `usage.apiKeys` show room. Focus goes back to the row's "Revoke" and, when the refetch removes it (even
   one slower than the dialog's close), on to the nearest control left, "New key".
5. **404 `API_KEY_NOT_FOUND`** → "This key no longer exists." is toasted, the dialog closes, and the
   feature refetches the list itself: a refused revoke invalidates nothing.
6. Any other failure keeps the dialog open so the user can try again.

### 8. Rotate

While the plan has room, rotation is create, move the scripts, then revoke, and no script stops.
At the limit (always on Free, with its one key) it is revoke, then create: the API refuses a key
past the limit, and scripts using the old key fail from the revoke until they get the new secret.
The description of "Your keys" follows the plan (`useKeyAllowance`): while the plan has room (and
while it loads or can't load), "To rotate a key, create the new one, move your scripts to it, then
revoke the old one."; at the limit, "Your plan has no room for another key, so to rotate one, revoke
the old key first, then create the new one. Scripts using the old key stop working until they get
the new one." "New key"'s hint says to revoke one too, and the revoke dialog says that what uses the
key stops working on its very next request.

### 9. Keys the plan switched off

A downgrade to Free switches the keys past its limit **off**, not revoked: the API sets their
`disabledAt`, refuses them with `403 API_KEY_DISABLED`, and switches them back on at the next
upgrade ([`api.md` §10](../relay/api.md#10-billing-plans-free-and-pro)). Their status is the third
one, after `revokedAt` and before active (`apiKeyStatus`):

- The seller's list shows "Off on your plan", with "upgrade to use it", a link to
  `/settings/billing`. The admin list shows the same status without the link: the plan is the
  owner's, not the admin's.
- A key that is off keeps "Revoke" (step 7): revoking it keeps it from coming back on an upgrade.
- It isn't active: the plan doesn't count it (`usage.apiKeys`), and neither does the dashboard
  (`countActiveKeys`).

## States & transitions

| From                       | Event                                            | To                       | Side effects                                                                           |
| -------------------------- | ------------------------------------------------ | ------------------------ | -------------------------------------------------------------------------------------- |
| List or plan unknown       | `GET /api-keys` and `GET /billing` answer        | Can create / Can't       | "New key" enabled only while the plan has room, or when the plan failed                |
| Can create                 | "New key"                                        | Form open                | —                                                                                      |
| Form open                  | "Create key", 201                                | Secret shown             | List invalidated and refetched; the new key's id kept by the parent                    |
| Form open                  | "Create key", 4xx/5xx/no answer                  | Form open                | Copy or a toast; 5xx, no answer, `TOO_MANY_API_KEYS`: list and plan refetched          |
| Form open                  | `429 TOO_MANY_REQUESTS` with `Retry-After`       | Form open, rate-limited  | Countdown starts; form and "New key" refuse presses until it ends                      |
| Form open, creating        | Cancel, close, `Escape`, outside click           | Form open, creating      | Nothing: the dialog stays until the answer (30 s at most)                              |
| Form open / Secret shown   | Done, close, `Escape` (outside click: form only) | Closed                   | The dialog unmounts; the secret is gone                                                |
| Closed, list not refetched | refetch lands with the new key                   | Can't create (plan full) | The plan's hint, e.g. "Your Free plan allows 1 API key. Revoke one, or upgrade for 5." |
| Key active                 | "Revoke" → "Revoke key", 200                     | Key revoked              | Toast "API key revoked."; key tag invalidated, list refetched                          |
| Key active (stale row)     | "Revoke key", 404 `API_KEY_NOT_FOUND`            | Row gone                 | Toast "This key no longer exists."; list refetched by the feature                      |
| Key off                    | "Revoke" → "Revoke key", 200                     | Key revoked              | Toast "API key revoked."; key tag invalidated, list refetched                          |

## Rules & invariants

- The secret comes from the create's answer only. The dashboard puts it in the dialog's state and
  the rendered secret block, nothing else.
- "New key" is enabled only after the list and the plan have answered (or the plan has failed)
  and the plan has room by the higher count of [§1](#1-can-a-key-be-made), and not while a
  rate-limit wait runs.
- The limit comes from `GET /billing`'s `limits.apiKeys`, never from a constant; `PRO_OFFER` only
  names what an upgrade gives.
- Revoking always asks for confirmation first.
- Every create and revoke is one press, one request: both buttons refuse presses while their
  request runs, and nothing is retried automatically.
- **Never:** store the secret — not in the Redux store, the RTK Query cache (the create runs
  untracked and refetches the list instead of upserting the answer), web storage, a cookie or the
  URL.
- **Never:** log or toast the secret, or put it in an error message.
- **Never:** re-show the secret after its dialog closes.
- **Never:** enable "New key" while the plan's keys are all in use by either count, or while the
  list or the plan is still loading.
- **Never:** revoke without the confirmation.
- **Never:** use `apiKeyApi.useCreateApiKeyMutation` (a tracked mutation keeps its answer in the
  store); create only through `useCreateApiKey`.

### Copy

| Where                     | Copy                                                                                                                                                      |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Button                    | "New key"                                                                                                                                                 |
| Hint, plan full (Free)    | "Your Free plan allows 1 API key. Revoke one, or upgrade for 5." — "upgrade" links to `/settings/billing`                                                 |
| Hint, plan full (Pro)     | "Your Pro plan allows 5 API keys. Revoke one to make another." (on Free with billing off: "Your Free plan allows 1 API key. Revoke one to make another.") |
| Form dialog               | Title "New API key"; "A key lets your own scripts call Relay. Your plan sets how many can be active at once."                                             |
| Name                      | "Name"; hint "Where the key is used, for example “Shop sync”."; "Enter a name."; "Use 100 characters or fewer."                                           |
|                           | "(required)" beside the "Name" label                                                                                                                      |
| Scopes                    | "Scopes (choose at least one)"; "Read" — "Read jobs, pipelines and products (the GET requests)."                                                          |
|                           | "Write" — "Start, cancel and retry jobs, start pipelines and get upload slips (the POST requests)."                                                       |
|                           | "Choose at least one scope."                                                                                                                              |
| Form buttons              | "Cancel"; "Create key" / "Creating…"                                                                                                                      |
| Secret dialog             | Title "Your new API key"; "Copy it now. You won't see this key again."; "Copy key"; "Done"                                                                |
| Under the secret          | "Keep it somewhere safe, such as your server's secret settings. If you lose it, revoke this key and create a new one."                                    |
| Copy feedback (announced) | "Copied"; "Couldn't copy. The text is selected: copy it by hand."                                                                                         |
| Revoke                    | "Revoke"; title "Revoke this API key?"; "Cancel"; "Revoke key" / "Revoking…"                                                                              |
| Revoke body               | "Anything using {name} ({prefix}…) stops working on its very next request. You can't undo this."                                                          |
| Revoke body, key off      | "{name} ({prefix}…) is already off on your plan. Revoked, it stays off even if you upgrade. You can't undo this."                                         |
| Status, key off           | "Off on your plan"; on the seller's list, "upgrade to use it" (a link to `/settings/billing`)                                                             |
| Revoke done               | Toast "API key revoked."                                                                                                                                  |

## Failure & edge cases

| Case                                                                                    | Expected behavior                                                                                                                                                    | User sees                                                                                                                                      |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Name empty, blank, or over 100 characters; no scope                                     | Not sent                                                                                                                                                             | "Enter a name." / "Use 100 characters or fewer." / "Choose at least one scope."                                                                |
| `400 VALIDATION_FAILED`                                                                 | Each `details` entry under its field (`name`, `scopes`, `scopes.N` → scopes); the rest above the buttons, or "Some fields aren't valid." when none came; not toasted | The API's message under the field; e.g. "must not contain a NUL character"                                                                     |
| `403 API_KEYS_DISABLED`                                                                 | In the form, not toasted; the list stays and isn't refetched; listing and revoking still work; "New key" stays enabled (M10)                                         | "API keys are turned off on this server."                                                                                                      |
| `429 TOO_MANY_API_KEYS` (a key made elsewhere, or a plan change, this tab doesn't show) | In the form, not toasted; the entity invalidates the list and the plan, so "New key" turns disabled                                                                  | `error.message`, naming the plan: "The Free plan allows one API key; revoke it to make another" (fallback "Revoke a key to create a new one.") |
| `429 TOO_MANY_REQUESTS` with `Retry-After` (10 an hour; a block up to an hour)          | Countdown; form and "New key" refuse presses; never retried                                                                                                          | "Too many requests — try again in {n} s." / "… in {n} min" from 120 s                                                                          |
| `429 TOO_MANY_REQUESTS` without `Retry-After`                                           | In the form; nothing disabled                                                                                                                                        | "Too many requests — try again shortly."                                                                                                       |
| Create, any other error                                                                 | Toast from the entity hook; form stays open; a `5xx` refetches the list, so a key it may have made shows                                                             | "Something went wrong. Reference: {requestId}"                                                                                                 |
| Create, no answer (or none within 30 s)                                                 | One toast from the error middleware; form stays open; the list refetches, so a key it may have made shows                                                            | "Can't reach Relay. Check your connection."                                                                                                    |
| Cancel, close, `Escape` or a click outside while the create runs                        | Ignored: the dialog stays open, so the answer's secret has somewhere to show                                                                                         | "Creating…"; Cancel looks disabled                                                                                                             |
| Double press on "Create key" / "Revoke key"                                             | The button refuses presses from the first until the answer                                                                                                           | "Creating…" / "Revoking…"                                                                                                                      |
| Dialog closed before the list refetch lands                                             | "New key" counts the new key's id until the list shows it                                                                                                            | The plan's hint, when that key was its last                                                                                                    |
| `GET /billing` still loading                                                            | "New key" waits, as it waits for the list; the hint's width is held beside it                                                                                        | —                                                                                                                                              |
| `GET /billing` fails                                                                    | "New key" is enabled: the API is the authority, and its 429 says why a create is refused. No error on this page                                                      | —                                                                                                                                              |
| The list refetch after a create fails                                                   | The list keeps its last data; "New key" counts the new key (the safe side) until a later fetch shows it                                                              | The page's list error state                                                                                                                    |
| The plan's refetch after a revoke fails                                                 | The plan keeps its last `usage.apiKeys`; "New key" stays disabled (the safe side) until a later fetch, such as reopening the page                                    | The plan's hint                                                                                                                                |
| Secret dialog closed by mistake (`Escape`, the close button), reload, navigation        | The secret is gone for good; the key stays active                                                                                                                    | Revoke it and create a new one                                                                                                                 |
| Back to the page from the back/forward cache after leaving with the secret shown        | The dialog closed on `pagehide`, before the page was stored; a `persisted` `pageshow` closes it too                                                                  | The page without the dialog                                                                                                                    |
| Clipboard refused or missing                                                            | The secret is selected for copying by hand                                                                                                                           | "Couldn't copy. The text is selected: copy it by hand."                                                                                        |
| Revoke a key already revoked in another tab                                             | The API answers 200 with the first revoke's time (revoking twice is safe); the list refetches                                                                        | "API key revoked."                                                                                                                             |
| Revoke a key that doesn't exist or isn't this account's                                 | `404 API_KEY_NOT_FOUND`; toast; dialog closes; the feature refetches the list                                                                                        | "This key no longer exists."                                                                                                                   |
| Revoke, any other error / no answer                                                     | Toast; the dialog stays open to try again; the list isn't refetched                                                                                                  | "Something went wrong. Reference: {requestId}" / "Can't reach Relay. Check your connection."                                                   |
| Confirm dialog closed while the revoke runs                                             | The request completes; its toast still shows                                                                                                                         | "API key revoked."                                                                                                                             |
| The session ends mid-create (`401`)                                                     | The base query refreshes and resends once ([`session.md` §5](session.md#5-a-request-meets-a-401)); the refused first try made nothing                                | —                                                                                                                                              |

`API_KEY_NOT_FOUND` is rare in practice: the API deletes keys only with their account, and there is
no route that deletes an account. A key revoked in another tab is answered 200, not 404.

## Security & privacy

- **Where the secret can be.** In the create's HTTP answer, in `useCreateApiKey`'s returned
  `Result` (handed straight to the dialog and not kept), in `CreateApiKeyDialog`'s state and in the
  rendered secret block. The tests check, after the dialog closes, that the DOM, every store state
  seen during the flow, the URL, `console` and every toast hold no trace of it.
- **Back/forward cache.** Leaving the page with the secret shown and pressing Back must not show it
  to the next person at that browser: the dialog unmounts on `pagehide`, before the page is stored,
  and again on a `persisted` `pageshow`.
- **Page translation.** A browser that translates the page (Chrome's and Edge's are server-based)
  would send the secret block's text to its translation service. The block's `<code>` carries
  `translate="no"` and the `notranslate` class (for older translators), so they leave it alone; so
  does every `CodeBlock`.
- **Known residue.** RTK Query still dispatches the untracked mutation's `fulfilled` action with
  the answer as its payload. No reducer keeps it, but middleware sees it in passing, and in
  development builds the Redux DevTools extension, when installed, records it (DevTools is off in
  production builds). React DevTools can likewise read the dialog's state while it is open.
- **The clipboard** holds the secret after Copy: the user's choice, and the dashboard doesn't clear
  it.
- **The prefix** (`relay_` + 6 characters) is not secret: the API returns it in every list, and the
  dashboard shows it in the list and in the revoke confirmation.
- **Revocation** is checked by the API on every request with no cache, so a revoked key fails from
  its very next request, on every API instance.
- **Rate limits** are the API's: 10 creates an hour per account, 300 a minute for revoke and list.
- **Authorization** is the API's: every route is scoped to the session's account; the dashboard
  never sends a key id it didn't get from that account's list.

## Implementation

- **Pages:** [`docs/pages/api-keys.md`](../pages/api-keys.md) (F7.3) renders `CreateApiKey` as the page
  header's action and `RevokeApiKey` in each row, and links this spec from "For developers".
- **Code:**
  - `src/entities/api-key` (F7.1) — `getApiKeys` (item tags + `LIST`), `createApiKey` (invalidates
    `LIST` and `'Billing'` on success, on an unknown outcome and on `TOO_MANY_API_KEYS`, never
    upserts; a 30 s `timeout`), `revokeApiKey` (invalidates `{ApiKey,id}` and `'Billing'` on
    success);
    `useGetApiKeys`, `useCreateApiKey` (runs the mutation with `track: false`), `useRevokeApiKey`;
    `apiKeyStatus`, `isApiKeyActive`, `isApiKeyRevoked`, `countActiveKeys`, `formatKeyPrefix`, the
    scope labels and descriptions; `API_KEY_STATUSES` (active, off, revoked) and their labels, the
    one source for the status badge (`offersUpgrade` adds the link); `API_KEY_STATUS_FILTERS`,
    the API's `status` filter (active means unrevoked), for the admin filter.
  - `src/features/create-api-key` (F7.2) — `CreateApiKey` (the public API: "New key", its hint,
    the countdown, the created key's id, and the dialog mounted only while open and loaded with
    `next/dynamic` on first open, so react-hook-form isn't in the page's first load);
    `useKeyAllowance` (public too, for the page's rotation tip: loading, open, or full with the
    plan, from `useGetApiKeys` and `useGetBilling`) and `KeyLimitHint` (the plan's hint);
    `CreateApiKeyDialog` (the secret's state, and the form's model, so it knows to refuse closing
    while the create runs), `CreateApiKeyForm`, `ApiKeySecret`;
    `createApiKeySchema` and `useCreateApiKeyForm` (handles `VALIDATION_FAILED`,
    `API_KEYS_DISABLED`, `TOO_MANY_API_KEYS` (its `error.message`), `TOO_MANY_REQUESTS`; every
    other failure is the entity hook's toast).
  - `src/features/revoke-api-key` (F7.2) — `RevokeApiKey` (the public API: the button and the
    confirmation) and `useRevokeApiKeyConfirm` (the success toast; on `API_KEY_NOT_FOUND`, the list
    refetch).
  - Tests: `src/features/create-api-key/**/*.test.ts(x)`,
    `src/features/revoke-api-key/ui/revoke-api-key.test.tsx`.
- **API:** `GET /api-keys`, `POST /api-keys`, `POST /api-keys/:id/revoke`
  ([`api.md` §7](../relay/api.md#7-api-keys-for-the-sellers-own-scripts)), and `GET /billing` for the
  plan's key limit and usage ([`api.md` §10](../relay/api.md#10-billing-plans-free-and-pro)), with the session's
  Bearer token. No `Idempotency-Key`. Retries: only the base query's resend after a refreshed `401`.

## Admin bulk revoke

SPEC-08 (L24). The operator's answer to a leak: an `ADMIN` account lists every account's keys and
revokes, in one request, every active key of one account or of **every account**. It is sensitive
three times over: it reaches across accounts, it is irreversible, and one request without an email
revokes every key in the system, the admin's own included. What the API does is in
[`api.md` §8](../relay/api.md#8-admin-role-admin-only--not-in-the-openapi-document); the screen is
[`docs/pages/admin-api-keys.md`](../pages/admin-api-keys.md). Covers ADMIN-01..05 and SHELL-04
(the nav entry).

### Actors & permissions

- **An `ADMIN` account** — lists every account's keys (`GET /admin/api-keys`) and revokes them in
  bulk (`POST /admin/api-keys/revoke`). The API checks the role on every request
  (`@Roles([Role.ADMIN])`, `relay-api/src/api-keys/admin-api-keys.controller.ts:20`). The guard
  reads the role from the access token, not the database
  (`relay-api/src/auth/guards/jwt-auth.guard.ts:43-48`), so a promotion or a demotion reaches the
  API, and this tab, at the next sign-in or refresh: a demoted admin keeps both routes until the
  access token expires (up to 15 minutes).
- **Any other account** — the API answers `403 FORBIDDEN` to both routes and revokes nothing. The
  dashboard hides the nav entry from them and, on the page, renders only "You don't have access to
  this page." without mounting the list query. That check is convenience, not protection.
- **A script holding an API key** — `403 API_KEY_NOT_ALLOWED`; the dashboard never sends one.

### Preconditions

- Signed in (the dashboard routes are guarded, [`session.md`](session.md)), with the role `ADMIN`
  in this tab's session.
- The revoke's target comes from the page's email filter, read from the URL: a whole, valid
  address (trimmed, lower-cased) targets one account; **no** email targets every account; an email
  in the URL that isn't valid targets nothing: the list isn't requested and the revoke isn't
  offered until it is fixed or cleared.

### Flow

1. **Target.** The page turns its URL email into a `RevokeTarget`:
   `{ kind: 'account', email }` or `{ kind: 'every-account' }`, or `null` for an invalid email. The
   trigger names it: "Revoke the keys of {email}…" or "Revoke every account's keys…".
2. **Dry run.** The trigger sends `POST /admin/api-keys/revoke` with `{ email, dryRun: true }` (one
   account) or `{ dryRun: true }` (every account). It reads "Checking…" and ignores presses until
   the answer; it is `aria-disabled`, not disabled, so it keeps focus and every close of the dialog
   (Cancel, `Escape`, the close button, a finished revoke) gives focus back to it. The API answers
   `{ matched, revoked: 0 }`: `matched` is how many **unrevoked** keys the real revoke would take
   now.
3. **Nothing to revoke.** `matched === 0` → no dialog; "{email} has no active keys." or "No account
   has an active key." under the trigger.
4. **Confirm.** Otherwise the dialog "Revoke {matched} keys?" opens, holding a **snapshot**: the
   target the count was made for, `matched`, and the time of the count. One account: "Every active
   key of {email} stops working on its next request. You can't undo this." Every account: "Every
   active key of every account, yours included, stops working on its next request: every script
   that uses one fails until its owner makes a new key. You can't undo this." plus the field "Type
   “revoke every key” to confirm". A click outside doesn't close the dialog; Cancel and `Escape` do,
   sending nothing.
5. **The typed phrase** (every account only). The field, trimmed, must equal `revoke every key`
   (case-sensitive). "Revoke {n} keys" is never `aria-disabled` for a wrong phrase: a press or
   `Enter` runs the form's Zod check, which fails with "Type “revoke every key” exactly as shown.",
   and the run's `confirm` checks the phrase again before it sends anything.
6. **Freshness.** On "Revoke {n} keys", a count older than 60 s (`COUNT_FRESH_MS`), or one followed
   by a failed revoke, is **checked again first**: a dry run with the snapshot's target, never a
   revoke. Its answer replaces `matched` and the time, the dialog shows "Keys may have changed since
   the first count, so it was checked again. Check the number, then revoke.", and the user presses
   again. A new count of 0 closes the dialog as in step 3.
7. **Revoke.** Otherwise it sends `{ email, dryRun: false }` or `{ dryRun: false }` **from the
   snapshot**, reading "Revoking…" (`aria-disabled`, so it keeps focus, and a press or an `Enter`
   is ignored; Cancel and `Escape` wait for the answer). The API answers `{ matched, revoked }`
   (equal: the keys it revoked).
8. **Done.** The dialog closes; "Revoked {revoked} keys of {email}." or "Revoked {revoked} keys
   across every account." shows under the trigger, with "The check counted {matched}: keys changed
   in between." when the real number differs from the dialog's. The answer invalidates
   `{ApiKey,'ADMIN_LIST'}` and `{ApiKey,'LIST'}`, so the admin list and the admin's own key list
   refetch.
9. **Outcome unknown.** If the real revoke gets no answer (none within 30 s counts: the dialog can't
   be closed while it waits), an answer that isn't the API's envelope
   (a proxy's HTML 502/504) or a 5xx, the revoke may have committed before the answer was lost.
   Both tags are invalidated as after a `200`, and the dialog stays open with "It isn't known
   whether these keys were revoked: Relay's answer didn't come through. The list reloads to show
   where they stand, and the next press counts again before revoking." The next press is a dry run
   (step 6). A refusal below 500 (`400`, `401`, `403`, `429`) comes before the revoke runs, so it
   invalidates nothing. If the email filter (the target) changed while the revoke ran, or changes
   while that message shows, the dialog closes as for any target change, but the warning moves
   under the trigger (state Unknown), naming the target the revoke was sent for: "It isn't known
   whether the keys of {email} were revoked: …" or "It isn't known whether every account's keys
   were revoked: …", with the same end. It stays through later filter changes until the trigger
   starts a new count. Its status region spells out `aria-live`, so the closing dialog's
   `aria-hidden` on the rest of the page doesn't silence it.

### States & transitions

| From       | Event                                                   | To                   | Side effects                                                                                        |
| ---------- | ------------------------------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------- |
| Idle       | Trigger                                                 | Checking             | Dry run with the current target                                                                     |
| Checking   | `matched > 0`                                           | Confirming           | Snapshot: target, `matched`, time                                                                   |
| Checking   | `matched === 0`                                         | Nothing              | "… has no active keys." / "No account has an active key."                                           |
| Checking   | `403` / `400` / `429` without `Retry-After`             | Refused              | The copy under the trigger                                                                          |
| Checking   | `429` with `Retry-After`                                | Idle, waiting        | Countdown; trigger ignores presses (`aria-disabled`) until it ends                                  |
| Checking   | Other error / no answer                                 | Idle                 | Toast (entity hook or error middleware)                                                             |
| Confirming | Cancel / `Escape` / close                               | Idle                 | Nothing sent                                                                                        |
| Confirming | Target changes (URL, Back)                              | Idle                 | Dialog closes; nothing sent                                                                         |
| Revoking   | Target changes (URL, Back)                              | Revoking             | The dialog stays on "Revoking…" until the answer; a `200` names the email it was sent for           |
| Confirming | Confirm, phrase wrong (every account)                   | Confirming           | Nothing sent; the field's error                                                                     |
| Confirming | Confirm, count older than 60 s or after a failed revoke | Rechecking           | Dry run with the snapshot's target                                                                  |
| Rechecking | `matched > 0` / `0`                                     | Confirming / Nothing | New count and the "checked again" note / dialog closes                                              |
| Confirming | Confirm, fresh count                                    | Revoking             | Real revoke with the snapshot's target                                                              |
| Revoking   | `200`                                                   | Done                 | Outcome line; `ADMIN_LIST` and `LIST` invalidated                                                   |
| Revoking   | Refusal below 500                                       | Confirming           | Copy in the dialog (or a toast); the next confirm checks again                                      |
| Revoking   | No answer, unreadable answer, 5xx                       | Confirming           | "It isn't known…" in the dialog; `ADMIN_LIST` and `LIST` invalidated; the next confirm checks again |
| Revoking   | No answer, unreadable answer, 5xx, target changed       | Unknown              | Dialog closes; the warning under the trigger names the revoke's target; both tags invalidated       |
| Confirming | Target changes after a lost answer                      | Unknown              | Dialog closes; its warning moves under the trigger                                                  |
| Unknown    | Trigger                                                 | Checking             | The warning goes; dry run with the current target                                                   |
| Checking   | Target changes before the answer                        | Idle                 | The answer opens no dialog                                                                          |

### Rules & invariants

- A revoke is always preceded by a dry run of the same target, less than 60 s old and not followed
  by a failed revoke; the dialog shows that dry run's number.
- The real revoke sends the target of the count it confirms, never the page's current filter. A
  count belongs to one target: when the target changes, any open confirmation closes.
- One press, one request: a ref guards the dry run and the confirm against a second press before
  the busy state renders, the buttons ignore presses while their request runs, and the trigger
  ignores the second click of a double click and does nothing while a confirmation is open.
- Nothing is retried on its own: no timer, no loop.
- No `Idempotency-Key`: the route takes none (X-IDEM-01). Repeating a revoke is harmless anyway:
  it revokes only keys still active, and a key revoked earlier keeps its first `revokedAt`.
- **Never:** send the real revoke without a dry run of the same target before it.
- **Never:** send `POST /admin/api-keys/revoke` without `email` unless the target is every account
  **and** the typed phrase matches; never build the body with `compactParams` (it would drop an
  empty email and widen the revoke to every account).
- **Never:** turn an invalid or partial email into "every account": an invalid URL email blocks
  the revoke.
- **Never:** revoke on a count older than 60 s, or on a count followed by a failed revoke, without
  checking again first.
- **Never:** keep a typed phrase across dialogs: each opening mounts a new form, so a reopen
  starts empty even while the last dialog still fades out.
- **Never:** render the list, the filters or the revoke for a viewer who isn't `ADMIN`, or after the
  API's `403` on the list; never treat the client's role check as the protection.
- **Never:** request or show the list while the URL email isn't a whole, valid address: it would
  show every account's keys under a filter that reads as one account's.
- **Never:** treat a revoke whose answer was lost as refused: refetch both lists and say the
  outcome is unknown, under the trigger and naming its target if the filter changed meanwhile.

### Failure & edge cases

| Case                                                                         | Expected behavior                                                                                                                                   | User sees                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A `USER` opens `/admin/api-keys`                                             | The list query isn't mounted; no request is made                                                                                                    | "You don't have access to this page."                                                                                                                                                                             |
| The token says `ADMIN`, the API answers `403` on the list                    | The whole content is replaced; no rows, filters or revoke                                                                                           | "You don't have access to this page."                                                                                                                                                                             |
| `403 FORBIDDEN` on the dry run / the revoke                                  | Not toasted; under the trigger / in the dialog, which stays open                                                                                    | "You don't have access to this page."                                                                                                                                                                             |
| `429 TOO_MANY_REQUESTS` with `Retry-After` (10 a minute)                     | Countdown; trigger and confirm ignore presses until it ends, then "You can try again now." is read out in an open dialog; never retried             | "Too many requests — try again in {n} s." / "… in {n} min" from 120 s                                                                                                                                             |
| `429` without `Retry-After`                                                  | Shown; nothing disabled                                                                                                                             | "Too many requests — try again shortly."                                                                                                                                                                          |
| `400 VALIDATION_FAILED` (an email the API refuses)                           | Shown; nothing revoked                                                                                                                              | "Some fields aren't valid."                                                                                                                                                                                       |
| Any other error on the dry run                                               | Toast from the entity hook; back to idle                                                                                                            | "Something went wrong. Reference: {requestId}"                                                                                                                                                                    |
| No answer, an unreadable answer (proxy HTML 502/504) or a 5xx, on the revoke | The revoke may have committed: `ADMIN_LIST` and `LIST` invalidated, so both lists refetch; the dialog stays open; the next press checks again first | "It isn't known whether these keys were revoked: Relay's answer didn't come through. …" and a toast ("Something went wrong. Reference: {requestId}" / "Can't reach Relay. Check your connection.")                |
| Email filter changed during "Revoking…", then the answer is lost             | Both lists refetch; a toast; the dialog closes and the warning moves under the trigger, naming the revoke's target, until the next press            | "It isn't known whether the keys of {email} were revoked: …" / "It isn't known whether every account's keys were revoked: …"                                                                                      |
| Any other refusal below 500 on the revoke                                    | Toast; nothing invalidated; the dialog stays open; the next press checks again first                                                                | "Something went wrong. Reference: {requestId}"                                                                                                                                                                    |
| Double click on the trigger or the confirm                                   | One request                                                                                                                                         | "Checking…" / "Revoking…"                                                                                                                                                                                         |
| Email filter changed while the dialog is open (Back, a bookmark)             | The dialog closes, nothing sent; the next trigger counts the new target. A status change leaves it open: the count never depends on status          | The new trigger label                                                                                                                                                                                             |
| Email filter changed while the dry run is on its way                         | Its answer opens no dialog                                                                                                                          | The new trigger label                                                                                                                                                                                             |
| Email filter cleared while one account is being confirmed                    | The dialog closes; it never becomes an every-account revoke                                                                                         | "Revoke every account's keys…"                                                                                                                                                                                    |
| Invalid email in the URL (a link, a bookmark, an edited address)             | No list request (`useGetAdminApiKeys(null)`); no rows; no revoke offered                                                                            | The field with "Enter a valid email address."; "The email filter needs a whole address" with **Clear filters** in place of the list; "The email filter isn’t a valid address. Fix it or clear it to revoke keys." |
| Dialog left open over a minute                                               | The press checks again first                                                                                                                        | The new count and "Keys may have changed since the first count, so it was checked again. …"                                                                                                                       |
| Keys made or revoked between the count and the revoke                        | The API revokes what is active at that moment; the outcome reports its own number                                                                   | "Revoked {n} keys … The check counted {m}: keys changed in between."                                                                                                                                              |
| Recheck finds 0                                                              | The dialog closes                                                                                                                                   | "… has no active keys." / "No account has an active key."                                                                                                                                                         |
| Wrong phrase, submitted with `Enter`                                         | Nothing sent; the field is left and focused again on each submit, so its error is read out with it each time                                        | "Type “revoke every key” exactly as shown."                                                                                                                                                                       |
| `Escape` or Cancel while the revoke runs                                     | Ignored until the answer, so a late answer can't reopen or contradict a closed dialog                                                               | "Revoking…"                                                                                                                                                                                                       |
| The session ends mid-request (`401`)                                         | The base query refreshes and resends once ([`session.md` §5](session.md#5-a-request-meets-a-401))                                                   | —                                                                                                                                                                                                                 |
| The admin's own key is among those revoked                                   | Expected: `{ApiKey,'LIST'}` is invalidated, so `/settings/api-keys` shows it revoked                                                                | —                                                                                                                                                                                                                 |

### Security & privacy

- **Authorization** is the API's: the role guard on both routes. The dashboard's role check only
  decides what to render; whatever the tab believes, the page treats the API's `403` as final.
- **Demotion lag.** The API reads the role from the access token, so taking the role away takes
  effect only when the admin's access token is next refreshed (up to 15 minutes); the dashboard
  can't shorten that.
- **Blast radius.** Every-account revokes need three steps: a trigger that names "every account",
  a dialog with the count, and the typed phrase, checked twice: by the form's Zod schema and by the
  run's `confirm`. The button never looks disabled for a wrong phrase: its press runs the check,
  which says what to type. A typo in the email filter never widens the target.
- **Rate limit.** 10 a minute per account on `POST /admin/api-keys/revoke`, dry runs included;
  `GET /admin/api-keys` shares the 300-a-minute budget of every `GET`.
- **Personal data.** The list shows other accounts' emails to the admin, as the API returns them.
  An email filter is kept in the URL, so it lands in the browser history and in this app's
  server request logs; it is never logged by the dashboard, and never put in a toast.
- **No secrets.** The admin routes return no key secret (the API keeps only a hash); the list
  shows the 12-character prefix.
- **Audit.** The API logs each real revoke with the admin's id and "one account" or "every
  account" (`relay-api/src/api-keys/api-keys.service.ts:252-254`), not the email.

### Implementation

- **Pages:** [`docs/pages/admin-api-keys.md`](../pages/admin-api-keys.md) (F9.3).
- **Code:**
  - `src/entities/api-key` — `getAdminApiKeys` (infinite; `GET /admin/api-keys` with
    `compactParams` of `email`, `status`, `cursor`; provides `{ApiKey,'ADMIN_LIST'}`),
    `revokeAdminApiKeys` (the body as given; invalidates `ADMIN_LIST` and `LIST` after a real
    revoke that succeeded or whose outcome is unknown, `isOutcomeUnknown` from `@/shared/api`,
    nothing after a dry run or a refusal below 500; a 30 s `timeout`, as `createApiKey`); `useGetAdminApiKeys` (skips on `null`),
    `useRevokeAdminApiKeys` (toasts unless the caller handles the code). Types: `model/get-admin-api-keys.ts`,
    `model/revoke-admin-api-keys.ts`.
  - `src/features/admin-revoke-api-keys` — `AdminRevokeApiKeys` (trigger, outcome line, dialog),
    `useAdminRevokeApiKeys` (the run: snapshot, freshness, one request at a time through
    `useSingleFlight`; handles `FORBIDDEN`,
    `TOO_MANY_REQUESTS`, `VALIDATION_FAILED`), `useAdminRevokeApiKeysForm` (the phrase, in
    `useState`, checked by the schema's `safeParse`: no react-hook-form on the admin route),
    `toRevokeRequest`, `COUNT_FRESH_MS`, `EVERY_ACCOUNT_PHRASE`.
  - `src/_pages/admin-api-keys` — the role gate, the URL filters (`useAdminApiKeysFilters`, which
    reads the email as raw text and yields `revokeTarget`), the list.
  - Tests: `src/features/admin-revoke-api-keys/**/*.test.ts(x)`,
    `src/entities/api-key/model/use-*-admin-api-keys.test.tsx`,
    `src/_pages/admin-api-keys/**/*.test.tsx`, `src/widgets/app-shell` (the nav entry).
- **API:** `GET /admin/api-keys`, `POST /admin/api-keys/revoke`
  ([`api.md` §8](../relay/api.md#8-admin-role-admin-only--not-in-the-openapi-document)), with the
  session's Bearer token. No `Idempotency-Key`. Retries: only the base query's resend after a
  refreshed `401`.

## Open questions

None.
