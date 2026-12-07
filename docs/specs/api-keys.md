# API keys

## Summary

How a seller makes the one API key their own scripts use to call Relay, sees its secret exactly
once, and revokes it. It is sensitive twice over: the secret is a bearer credential that the API
returns in one answer only and never again, and revoking is irreversible and takes effect on the
very next request. An account holds at most one unrevoked key, so rotating means revoking first.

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
- `GET /api-keys` has answered: until it has, the dashboard doesn't know whether a key is active,
  and "New key" stays disabled.
- Copy needs the Clipboard API (a secure context: `localhost` or HTTPS); without it, Copy selects
  the secret for the user to copy by hand.

## Flow

### 1. Can a key be made?

"New key" is enabled only when **all** hold:

1. the key list has loaded (`useGetApiKeys().apiKeys` is defined);
2. no key in it is unrevoked (`hasActiveKey`);
3. this tab hasn't just made a key the list doesn't show yet (step 4);
4. no rate-limit wait is running (step 6).

Otherwise it is disabled. When 2 or 3 fails, the hint under it reads "Revoke your current key to
create a new one."; during a wait it reads the wait ("Too many requests — try again in 60 min.").
The hint is linked to the button with `aria-describedby`.

### 2. Fill in the form

"New key" opens the "New API key" dialog: a **name** (trimmed, 1–100 characters, the API's own
limit) and **scopes**, `Read` and/or `Write`, each with what it allows. No scope is pre-ticked: the
user chooses what the key may do. The form checks both before sending: "Enter a name.", "Use 100
characters or fewer.", "Choose at least one scope.".

### 3. Create

1. "Create key" sends `POST /api-keys` `{ name, scopes }` (the name trimmed, scopes in the order
   `read`, `write`) through `useCreateApiKey`. The button reads "Creating…" and is disabled until
   the answer, so one press makes one request. No `Idempotency-Key`: the route takes none.
2. **201** → the dialog swaps the form for the secret (step 4). The answer also invalidates the
   key list, which refetches and now shows the new key, without its secret.
3. A failure keeps the form open with the copy in [Failure & edge cases](#failure--edge-cases).
   Nothing is retried on its own.

### 4. The secret, once

1. The dialog becomes "Your new API key", described as "Copy it now. You won't see this key again."
   It shows the whole secret (`relay_…`, 49 characters) in a monospace block, a **Copy key** button
   and "Keep it somewhere safe, such as your server's secret settings. If you lose it, revoke this
   key and create a new one.".
2. Copy writes the secret to the clipboard and announces "Copied". If the clipboard refuses (or
   doesn't exist), it selects the secret and announces "Couldn't copy. The text is selected: copy
   it by hand." (KEYS-10).
3. The dialog holds the secret in its own React state and nowhere else. The parent keeps only the
   new key's **id**, so that "New key" stays disabled until the refetched list contains that id,
   even if the dialog is closed before the refetch lands.

### 5. Close

"Done", the close button or `Escape` close the dialog; a click outside doesn't, so a stray click
can't lose the secret (the form step still closes on one). Closing **unmounts**
it: the secret leaves the DOM and the React tree, and no copy of it remains anywhere in the
dashboard. Reopening "New key" (only possible once that key is revoked) shows an empty form, never
the old secret. Reloading or leaving the page while the secret shows has the same effect.

### 6. Rate limit

`POST /api-keys` allows 10 an hour per account, and the request over the limit blocks the route for
a full hour ([`api.md`](../relay/api.md#rate-limits-and-429), AD1). A `429 TOO_MANY_REQUESTS` with
`Retry-After` starts a countdown owned by the "New key" control, not by the dialog, so it outlives
closing the dialog: the form's button and "New key" stay disabled, and the wait shows in seconds
under 120 s and in whole minutes from there. It is never retried on a timer. A reload forgets the
countdown; the next try gets the remaining block from the API.

### 7. Revoke

1. Each **unrevoked** key has a "Revoke" button (accessible name "Revoke {name}"); a revoked key
   has none.
2. It opens "Revoke this API key?": "Anything using {name} ({prefix}…) stops working on its very
   next request. You can't undo this.", with "Cancel" and "Revoke key". Nothing is sent until
   "Revoke key".
3. "Revoke key" sends `POST /api-keys/:id/revoke` through `useRevokeApiKey`; it reads "Revoking…"
   and is disabled until the answer.
4. **200** → the dialog closes, "API key revoked." is toasted, and the answer invalidates that key's
   tag, so the list refetches and shows it revoked. "New key" becomes enabled once the list shows
   no unrevoked key.
5. **404 `API_KEY_NOT_FOUND`** → "This key no longer exists." is toasted, the dialog closes, and the
   feature refetches the list itself: a refused revoke invalidates nothing.
6. Any other failure keeps the dialog open so the user can try again.

### 8. Rotate

Rotation is revoke, then create (the API refuses a second unrevoked key). Scripts using the old key
fail from the revoke until they get the new secret. The page explains it beside the list.

## States & transitions

| From                       | Event                                            | To                      | Side effects                                                         |
| -------------------------- | ------------------------------------------------ | ----------------------- | -------------------------------------------------------------------- |
| List unknown               | `GET /api-keys` answers                          | Can create / Can't      | "New key" enabled only with no unrevoked key                         |
| Can create                 | "New key"                                        | Form open               | —                                                                    |
| Form open                  | "Create key", 201                                | Secret shown            | List invalidated and refetched; the new key's id kept by the parent  |
| Form open                  | "Create key", 4xx/5xx/no answer                  | Form open               | Copy in the form or a toast; `TOO_MANY_API_KEYS` also refetches list |
| Form open                  | `429 TOO_MANY_REQUESTS` with `Retry-After`       | Form open, rate-limited | Countdown starts; form and "New key" disabled until it ends          |
| Form open / Secret shown   | Done, close, `Escape` (outside click: form only) | Closed                  | The dialog unmounts; the secret is gone                              |
| Closed, list not refetched | refetch lands with the new key                   | Can't create            | Hint "Revoke your current key to create a new one."                  |
| Key active                 | "Revoke" → "Revoke key", 200                     | Key revoked             | Toast "API key revoked."; key tag invalidated, list refetched        |
| Key active (stale row)     | "Revoke key", 404 `API_KEY_NOT_FOUND`            | Row gone                | Toast "This key no longer exists."; list refetched by the feature    |

## Rules & invariants

- The secret comes from the create's answer only. The dashboard puts it in the dialog's state and
  the rendered secret block, nothing else.
- "New key" is enabled only after the list has loaded and shows no unrevoked key, and not while
  this tab's new key is missing from the list or a rate-limit wait runs.
- Revoking always asks for confirmation first.
- Every create and revoke is one press, one request: both buttons are disabled while their request
  runs, and nothing is retried automatically.
- **Never:** store the secret — not in the Redux store, the RTK Query cache (the create runs
  untracked and refetches the list instead of upserting the answer), web storage, a cookie or the
  URL.
- **Never:** log or toast the secret, or put it in an error message.
- **Never:** re-show the secret after its dialog closes.
- **Never:** enable "New key" while an unrevoked key exists, or while the list is still unknown.
- **Never:** revoke without the confirmation.
- **Never:** use `apiKeyApi.useCreateApiKeyMutation` (a tracked mutation keeps its answer in the
  store); create only through `useCreateApiKey`.

### Copy

| Where                         | Copy                                                                                                                   |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Button                        | "New key"                                                                                                              |
| Hint, an unrevoked key exists | "Revoke your current key to create a new one."                                                                         |
| Form dialog                   | Title "New API key"; "A key lets your own scripts call Relay. You can hold one active key at a time."                  |
| Name                          | "Name"; hint "Where the key is used, for example “Shop sync”."; "Enter a name."; "Use 100 characters or fewer."        |
| Scopes                        | "Scopes"; "Read" — "Read jobs, pipelines and products (the GET requests)."                                             |
|                               | "Write" — "Start, cancel and retry jobs, start pipelines and get upload slips (the POST requests)."                    |
|                               | "Choose at least one scope."                                                                                           |
| Form buttons                  | "Cancel"; "Create key" / "Creating…"                                                                                   |
| Secret dialog                 | Title "Your new API key"; "Copy it now. You won't see this key again."; "Copy key"; "Done"                             |
| Under the secret              | "Keep it somewhere safe, such as your server's secret settings. If you lose it, revoke this key and create a new one." |
| Copy feedback (announced)     | "Copied"; "Couldn't copy. The text is selected: copy it by hand."                                                      |
| Revoke                        | "Revoke"; title "Revoke this API key?"; "Cancel"; "Revoke key" / "Revoking…"                                           |
| Revoke body                   | "Anything using {name} ({prefix}…) stops working on its very next request. You can't undo this."                       |
| Revoke done                   | Toast "API key revoked."                                                                                               |

## Failure & edge cases

| Case                                                                             | Expected behavior                                                                                                                                                    | User sees                                                                                    |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Name empty, blank, or over 100 characters; no scope                              | Not sent                                                                                                                                                             | "Enter a name." / "Use 100 characters or fewer." / "Choose at least one scope."              |
| `400 VALIDATION_FAILED`                                                          | Each `details` entry under its field (`name`, `scopes`, `scopes.N` → scopes); the rest above the buttons, or "Some fields aren't valid." when none came; not toasted | The API's message under the field; e.g. "must not contain a NUL character"                   |
| `403 API_KEYS_DISABLED`                                                          | In the form, not toasted; the list stays and isn't refetched; listing and revoking still work; "New key" stays enabled (M10)                                         | "API keys are turned off on this server."                                                    |
| `429 TOO_MANY_API_KEYS` (another tab made a key this list doesn't show)          | In the form, not toasted; the list refetches, so "New key" turns disabled                                                                                            | "Revoke your current key to create a new one."                                               |
| `429 TOO_MANY_REQUESTS` with `Retry-After` (10 an hour; a block up to an hour)   | Countdown; form and "New key" disabled; never retried                                                                                                                | "Too many requests — try again in {n} s." / "… in {n} min" from 120 s                        |
| `429 TOO_MANY_REQUESTS` without `Retry-After`                                    | In the form; nothing disabled                                                                                                                                        | "Too many requests — try again shortly."                                                     |
| Create, any other error                                                          | Toast from the entity hook; form stays open                                                                                                                          | "Something went wrong. Reference: {requestId}"                                               |
| Create, no answer                                                                | One toast from the error middleware; form stays open. If the key was made, the next create answers `TOO_MANY_API_KEYS` (above)                                       | "Can't reach Relay. Check your connection."                                                  |
| Double press on "Create key" / "Revoke key"                                      | The button is disabled from the first press until the answer                                                                                                         | "Creating…" / "Revoking…"                                                                    |
| Dialog closed before the list refetch lands                                      | "New key" stays disabled: the parent waits for the new key's id in the list                                                                                          | The hint about revoking                                                                      |
| The list refetch after a create fails                                            | The list keeps its last data; "New key" stays disabled (the safe side) until a later fetch shows the key                                                             | The page's list error state                                                                  |
| Secret dialog closed by mistake (`Escape`, the close button), reload, navigation | The secret is gone for good; the key stays active                                                                                                                    | Revoke it and create a new one                                                               |
| Clipboard refused or missing                                                     | The secret is selected for copying by hand                                                                                                                           | "Couldn't copy. The text is selected: copy it by hand."                                      |
| Revoke a key already revoked in another tab                                      | The API answers 200 with the first revoke's time (revoking twice is safe); the list refetches                                                                        | "API key revoked."                                                                           |
| Revoke a key that doesn't exist or isn't this account's                          | `404 API_KEY_NOT_FOUND`; toast; dialog closes; the feature refetches the list                                                                                        | "This key no longer exists."                                                                 |
| Revoke, any other error / no answer                                              | Toast; the dialog stays open to try again; the list isn't refetched                                                                                                  | "Something went wrong. Reference: {requestId}" / "Can't reach Relay. Check your connection." |
| Confirm dialog closed while the revoke runs                                      | The request completes; its toast still shows                                                                                                                         | "API key revoked."                                                                           |
| The session ends mid-create (`401`)                                              | The base query refreshes and resends once ([`session.md` §5](session.md#5-a-request-meets-a-401)); the refused first try made nothing                                | —                                                                                            |

`API_KEY_NOT_FOUND` is rare in practice: the API deletes keys only with their account, and there is
no route that deletes an account. A key revoked in another tab is answered 200, not 404.

## Security & privacy

- **Where the secret can be.** In the create's HTTP answer, in `useCreateApiKey`'s returned
  `Result` (handed straight to the dialog and not kept), in `CreateApiKeyDialog`'s state and in the
  rendered secret block. The tests check, after the dialog closes, that the DOM, every store state
  seen during the flow, the URL, `console` and every toast hold no trace of it.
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

- **Pages:** [`docs/pages/api-keys.md`](../pages/api-keys.md) (F7.3) renders `CreateApiKey` beside the
  list and `RevokeApiKey` in each row, and links this spec from "For developers".
- **Code:**
  - `src/entities/api-key` (F7.1) — `getApiKeys` (item tags + `LIST`), `createApiKey` (invalidates
    `LIST` on success, never upserts), `revokeApiKey` (invalidates `{ApiKey,id}` on success);
    `useGetApiKeys`, `useCreateApiKey` (runs the mutation with `track: false`), `useRevokeApiKey`;
    `hasActiveKey`, `isApiKeyActive`, `formatKeyPrefix`, the scope labels and descriptions.
  - `src/features/create-api-key` (F7.2) — `CreateApiKey` (the public API: "New key", its hint,
    the countdown, the created key's id, and the dialog mounted only while open);
    `CreateApiKeyDialog` (the secret's state), `CreateApiKeyForm`, `ApiKeySecret`;
    `createApiKeySchema` and `useCreateApiKeyForm` (handles `VALIDATION_FAILED`,
    `API_KEYS_DISABLED`, `TOO_MANY_API_KEYS`, `TOO_MANY_REQUESTS`; every other failure is the
    entity hook's toast).
  - `src/features/revoke-api-key` (F7.2) — `RevokeApiKey` (the public API: the button and the
    confirmation) and `useRevokeApiKeyConfirm` (the success toast; on `API_KEY_NOT_FOUND`, the list
    refetch).
  - Tests: `src/features/create-api-key/**/*.test.ts(x)`,
    `src/features/revoke-api-key/ui/revoke-api-key.test.tsx`.
- **API:** `GET /api-keys`, `POST /api-keys`, `POST /api-keys/:id/revoke`
  ([`api.md` §7](../relay/api.md#7-api-keys-for-the-sellers-own-scripts)), with the session's
  Bearer token. No `Idempotency-Key`. Retries: only the base query's resend after a refreshed `401`.

## Admin bulk revoke

Written by F9.3 when it builds the admin API keys page (SPEC-08, L24).

## Open questions

None.
