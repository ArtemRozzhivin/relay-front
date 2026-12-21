---
routes:
  - /admin/api-keys
page: admin-api-keys
status: real
---

# All API keys

## Purpose

Lets Relay's operator, signed in with an Admin account, see every account's API keys in one list
and revoke them in bulk: all the keys of one account, or the keys of every account after a leak.
It is not where a seller manages their own key: that is the [API keys](api-keys.md) page.

## Access

Admins only. The **All API keys** entry, under **Admin** in the navigation, shows only for an
Admin account. Anyone else who opens the address sees "You don't have access to this page." and no
keys, filters or buttons; Relay refuses them anyway. If Relay refuses the list although the
dashboard takes the account for an Admin, the page shows its title and the same message, and
nothing else.

An account becomes an Admin only when Relay's operator changes it in Relay's database. The change
shows here after the account's next sign-in or session refresh (within 15 minutes). Signed-out
visitors are sent to Sign in, and come back here afterwards.

## User flows

### See every account's keys

- **Starts from:** All API keys, under Admin in the navigation.
- **Goal:** see which keys exist, whose they are, what they may do and whether they are in use.
- **Steps:** open the page; the list loads; press **Load more** at the bottom for more.
- **Result:** every key of every account, newest first, revoked ones included, each with its
  owner's email. **Load more** adds the next ones under them and disappears after the last one.
  Screen readers hear how many came ("Loaded 20 more.", with "Nothing more to load." after the
  last ones); when it disappears, focus moves to the table.
- **Next:** filter the list, or revoke keys in bulk.
- **Blocked when:** the list can't load: the error shows with **Retry**.

### Filter by owner or status

- **Starts from:** **Owner email** and **Status** above the list.
- **Goal:** narrow the list to one account, or to active or revoked keys.
- **Steps:** type the owner's whole email address and press **Filter** (or `Enter`); pick
  **Any status**, **Active** or **Revoked**. **Clear filters** removes both. An empty email field
  with **Filter** removes the email filter.
- **Result:** the list starts again from the newest key that matches. **Active** means not revoked,
  as Relay filters it, so it also lists keys that are off on their owner's plan. The filters are
  kept in the page's address, so a filtered list survives a reload and can be bookmarked. The email
  filter also chooses what **Revoke in bulk** revokes (below).
- **Next:** revoke that account's keys, or clear the filters.
- **Blocked when:** the email isn't a whole, valid address. Typed in the field, **Filter** refuses
  it: "Enter a valid email address." shows under the field and the list keeps its last filter. In
  the page's address (a link, a bookmark, an edited address), no keys are listed at all: the field
  shows the address with the same error, "The email filter needs a whole address" replaces the
  list, and no revoke is offered until the address is fixed or the filters are cleared. The email
  is an exact match, not a search: `bob@` or `example.com` find nothing; capitals and spaces at the
  ends don't matter.

### Revoke one account's keys

- **Starts from:** **Revoke the keys of {email}…** under "Revoke in bulk", offered while the list
  is filtered by an email.
- **Goal:** stop every key of one account at once, for example when one may have leaked.
- **Steps:** press the button → it reads **Checking…** while Relay counts the account's active
  keys, keeping focus (closing the dialog gives focus back to it) → "Revoke {n} keys?" with
  "Every active key of {email} stops working on its next request. You can't undo this." →
  **Revoke {n} keys** (or **Cancel**).
- **Result:** "Revoked {n} keys of {email}." under the button; the list reloads and shows those
  keys as Revoked. Scripts using them fail from their very next request.
- **Next:** tell the account's owner to make a new key on their API keys page.
- **Blocked when:** the account has no active key: "{email} has no active keys." and no dialog;
  too many checks or revokes in the last minute (the wait shows, and the buttons look disabled and
  ignore presses until it ends).

### Revoke every account's keys

- **Starts from:** **Revoke every account's keys…** under "Revoke in bulk", offered while no email
  filter is set.
- **Goal:** after a leak, stop every key of every account at once.
- **Steps:** press the button → Relay counts every active key → "Revoke {n} keys?" with "Every
  active key of every account, yours included, stops working on its next request: every script
  that uses one fails until its owner makes a new key. You can't undo this." → type
  `revoke every key` in "Type “revoke every key” to confirm" → **Revoke {n} keys**.
- **Result:** "Revoked {n} keys across every account."; the list reloads. Every seller has to make
  a new key, and so does the Admin.
- **Next:** tell the sellers.
- **Blocked when:** the typed phrase isn't exactly `revoke every key`: pressing **Revoke {n} keys**
  or `Enter` shows and reads out "Type “revoke every key” exactly as shown." and revokes nothing.
  Capitals matter; spaces at the ends don't. No account has an active key: "No account has an
  active key." and no dialog.

### When the count may be out of date

- **Starts from:** **Revoke {n} keys** in the dialog.
- **Goal:** never revoke on a number that no longer holds.
- **Steps:** if the dialog has been open for more than a minute, or the last try failed, the press
  counts again first instead of revoking: the
  dialog shows the new number and "Keys may have changed since the first count, so it was checked
  again. Check the number, then revoke." Press again to revoke.
- **Result:** the revoke goes out only after a count less than a minute old. If keys were made or
  revoked between the count and the revoke, the outcome says both numbers: "Revoked {n} keys of
  {email}. The check counted {m}: keys changed in between."
- **Next:** —
- **Blocked when:** the new count is 0: the dialog closes with "… has no active keys." (or "No
  account has an active key.").

### When Relay's answer to a revoke is lost

- **Starts from:** **Revoke {n} keys**, when the connection drops or Relay (or something between)
  fails before its answer arrives.
- **Goal:** never take a lost answer for "nothing was revoked".
- **Steps:** the dialog stays open and says "It isn't known whether these keys were revoked:
  Relay's answer didn't come through. The list reloads to show where they stand, and the next press
  counts again before revoking." The list and your own API keys page reload meanwhile. If the email
  filter changed while the revoke ran (for example with the browser's Back button), or changes
  while this shows, the dialog closes and the warning moves under the button instead, naming whose
  keys the revoke was for: "It isn't known whether the keys of {email} were revoked: …" (or
  "… whether every account's keys were revoked: …"). It stays until the button is pressed again.
- **Result:** the list shows which keys are now Revoked. The next press counts the keys still
  active; 0 closes the dialog with "… has no active keys."
- **Next:** press again to revoke what is left, or **Cancel**.
- **Blocked when:** —

If the email filter changes while the dialog is open (for example with the browser's Back button),
the dialog closes and nothing is revoked: a count is only ever used for the email it was made for.
A status change leaves the dialog open, since the count doesn't depend on status. A revoke already
on its way keeps the dialog on **Revoking…** until Relay answers, and its outcome names the email
it was sent for, even when the answer is lost.

## What's on the page

The title "All API keys", with "Every account's API keys, newest first. Revoke one account's
keys, or every account's after a leak." Below it, one panel holds the rest. Along its top, the
filters: **Owner email** with **Filter**, the hint "The whole address: an exact match, not a
search." and any error right under them, then **Status**, and **Clear filters** while a filter is
set (on a narrow screen these two go on a line of their own, below the hint). Under them,
**Revoke in bulk**: one line saying what the button revokes, the button, and the outcome of the
last revoke under it. Then the list of keys, a table that runs the panel's width, each row led by
the owner's email in full-strength text, with the day it was made and when it was last used in
the muted tone; **Load more** sits in the panel's foot. The empty, no-match, invalid-address and
error states take the table's place inside the panel.

The page never shows a key's secret: Relay doesn't keep it. The list shows each key's first 12
characters only.

The browser tab reads "All API keys · Relay".

## Fields, filters & statuses

| Name         | Type   | Required                    | Rules / meaning                                                                                                                                                                                           |
| ------------ | ------ | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Owner email  | Filter | Optional                    | One whole, valid address; an exact match. Spaces at the ends are dropped and capitals ignored. Kept in the page's address. Also picks the account **Revoke in bulk** revokes.                             |
| Status       | Filter | Optional                    | **Any status**, **Active** (not revoked: keys that are off on their plan included) or **Revoked**. Kept in the page's address. Doesn't change what **Revoke in bulk** revokes: always the unrevoked keys. |
| Typed phrase | Field  | Conditional (every account) | Must read exactly `revoke every key` (capitals matter, spaces at the ends don't). Asked only when no email filter is set. Empty each time the dialog opens.                                               |
| Owner        | Column | —                           | The email of the account the key belongs to.                                                                                                                                                              |
| Name         | Column | —                           | The name the owner gave the key.                                                                                                                                                                          |
| Key          | Column | —                           | The key's first 12 characters, then "…", e.g. `relay_AbC123…`. Not secret.                                                                                                                                |
| Scopes       | Column | —                           | **Read**, **Write** or both.                                                                                                                                                                              |
| Created      | Column | —                           | The day the key was made.                                                                                                                                                                                 |
| Last used    | Column | —                           | How long ago a script last used it, moving on each minute, or "Never". Relay updates it at most once a minute.                                                                                            |
| Status       | Status | —                           | **Active**; **Off on your plan**: a downgrade of the owner's plan switched it off, and Relay refuses it (no upgrade link: the plan isn't the admin's); or **Revoked** with the day.                       |

## States & messages

| State                           | When                                                                                       | What the user sees                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| No access                       | The account isn't an Admin, or Relay refuses the list                                      | The title, then "You don't have access to this page." in a panel, and nothing else                                                                                                                                                                                                                                                                                                   |
| Loading                         | The list hasn't loaded yet                                                                 | Placeholder rows; screen readers hear "Loading API keys…"                                                                                                                                                                                                                                                                                                                            |
| Empty                           | No account has ever made a key                                                             | "No API keys yet" — "No account has made an API key."                                                                                                                                                                                                                                                                                                                                |
| No match                        | The filters match no key                                                                   | "No keys match these filters" — "Check the email, or clear the filters." **Clear filters**                                                                                                                                                                                                                                                                                           |
| Error                           | The list can't load                                                                        | "Something went wrong. Please try again." (or "Can't reach Relay. Check your connection."), "Reference: …" with a copy button, **Retry**                                                                                                                                                                                                                                             |
| Error, too many requests        | The list is asked for too often                                                            | "Too many requests — try again in {n} s." (in minutes from 2 minutes: "… in {n} min"), counting down, "Reference: …" and **Retry**, which can't be pressed until the wait ends; then "Too many requests — try again shortly."                                                                                                                                                        |
| Error, list already shown       | Loading more fails                                                                         | The keys stay; the same error and **Retry** show under them; after too many requests, **Load more** can't be pressed until the wait ends, then screen readers hear "You can try again now."                                                                                                                                                                                          |
| Refreshing the list             | A revoke changed keys, so the list is asked again                                          | **Load more** shows a spinner; a press meanwhile loads more keys as soon as the list is in                                                                                                                                                                                                                                                                                           |
| Email not valid, typed          | **Filter** with a partial address                                                          | "Enter a valid email address." under the field; the list keeps its last filter                                                                                                                                                                                                                                                                                                       |
| Email not valid, in the address | The page's address holds a partial address                                                 | The field shows it with "Enter a valid email address."; "The email filter needs a whole address" — "No keys are listed until the owner email above is a whole, valid address. Fix it, or clear the filters." **Clear filters** replaces the list; "The email filter isn’t a valid address. Fix it or clear it to revoke keys." replaces the revoke button; nothing is asked of Relay |
| Checking                        | Relay is counting the keys a revoke would take                                             | The button reads **Checking…**, keeps focus and ignores presses                                                                                                                                                                                                                                                                                                                      |
| Confirm, one account            | The count found keys                                                                       | "Revoke {n} keys?" (or "Revoke 1 key?") — "Every active key of {email} stops working on its next request. You can't undo this." **Cancel** / **Revoke {n} keys**                                                                                                                                                                                                                     |
| Confirm, every account          | The count found keys and no email filter is set                                            | "Revoke {n} keys?" — the every-account warning, "Type “revoke every key” to confirm", **Cancel** / **Revoke {n} keys**                                                                                                                                                                                                                                                               |
| Wrong phrase                    | **Revoke {n} keys** or `Enter` with a phrase that doesn't match                            | "Type “revoke every key” exactly as shown." under the field, read out on every press; nothing is revoked                                                                                                                                                                                                                                                                             |
| Checked again                   | The count was over a minute old, or the last try failed                                    | The new number in the title and "Keys may have changed since the first count, so it was checked again. Check the number, then revoke."                                                                                                                                                                                                                                               |
| Revoking                        | The revoke is running                                                                      | **Revoking…**, keeps focus and ignores presses; **Cancel** keeps focus too, and it and `Escape` wait for the answer                                                                                                                                                                                                                                                                  |
| Nothing to revoke               | The count is 0                                                                             | "{email} has no active keys." or "No account has an active key."                                                                                                                                                                                                                                                                                                                     |
| Revoked                         | The revoke worked                                                                          | "Revoked {n} keys of {email}." or "Revoked {n} keys across every account."; the list reloads                                                                                                                                                                                                                                                                                         |
| Revoked, count changed          | Relay revoked another number than it counted                                               | "… The check counted {m}: keys changed in between."                                                                                                                                                                                                                                                                                                                                  |
| Too many requests, with a wait  | More than 10 checks and revokes in a minute                                                | "Too many requests — try again in {n} s." (in minutes from 2 minutes: "… in {n} min"), counting down; the buttons look disabled and ignore presses until it ends                                                                                                                                                                                                                     |
| Wait over                       | The countdown ends with the dialog open                                                    | The message goes; a screen reader hears "You can try again now."                                                                                                                                                                                                                                                                                                                     |
| Too many requests, no wait      | Relay refuses without saying how long to wait                                              | "Too many requests — try again shortly."                                                                                                                                                                                                                                                                                                                                             |
| Not an Admin, on revoke         | Relay refuses the count or the revoke                                                      | "You don't have access to this page." under the button, or in the dialog                                                                                                                                                                                                                                                                                                             |
| Email refused by Relay          | Relay refuses the email                                                                    | "Some fields aren't valid."                                                                                                                                                                                                                                                                                                                                                          |
| Outcome unknown                 | The answer to a revoke is lost: no answer, an answer that isn't Relay's, or a server error | In the dialog: "It isn't known whether these keys were revoked: Relay's answer didn't come through. The list reloads to show where they stand, and the next press counts again before revoking."; also a notification ("Something went wrong. Reference: {reference}" or "Can't reach Relay. Check your connection."); the list reloads                                              |
| Outcome unknown, filter changed | The email filter changes while a revoke runs, or while its lost answer shows               | The dialog closes and the warning shows under the button instead: "It isn't known whether the keys of {email} were revoked: …" (or "… whether every account's keys were revoked: …"), until the button is pressed again; also the notification; the list reloads                                                                                                                     |
| Unexpected failure              | The count fails for another reason, or Relay refuses the revoke in another way             | A notification: "Something went wrong. Reference: {reference}" (or "Can't reach Relay. Check your connection."); after a failed revoke the dialog stays open, and the next press counts again first                                                                                                                                                                                  |

The table is announced to screen readers as "API keys of every account", and the keyboard can
reach it to scroll it sideways. After a filter change, what the list now shows is read out to
screen readers once it loads ("1 key shown.", "No keys to show.").

## Known limitations

- The email filter is an exact match on one whole address: there is no search, and no filter by
  key name, prefix or date. Relay offers none.
- No filter for keys that are off on their plan: Relay's status filter knows only active (not
  revoked) and revoked, so **Active** lists them along with the keys that work.
- No total: the list loads 20 keys at a time. The only count is the one a revoke makes, of the
  active keys it would take.
- One key of another account can't be revoked on its own, and a revoke can't be limited to some
  keys: Relay revokes every active key of one account, or of every account.
- The list doesn't update on its own: keys made or revoked elsewhere show after a reload, a filter
  change or a revoke here.
- The count and the revoke are two requests: a key made in between is revoked too, and the outcome
  says so.
- Checks and revokes share one limit of 10 a minute: every check counts.
- A role change shows only after the account's next sign-in or session refresh.
- An email filter stays in the page's address, and so in the browser's history.

## For developers

- **Code:** `src/_pages/admin-api-keys` — `AdminApiKeysPage` shows the content only to a viewer
  whose role is `ADMIN` (the list query isn't even mounted for anyone else);
  `AdminApiKeysContent` reads the URL filters (`useAdminApiKeysFilters`, nuqs), calls
  `useGetAdminApiKeys` once and composes, in one `Panel`, `AdminApiKeysFilterBar` (in its
  `PanelToolbar`), `AdminRevokeApiKeys` (`features/admin-revoke-api-keys`) and `AdminApiKeysTable`
  (the owner, then the key's cells from `ApiKeyCells` under the `API_KEY_COLUMNS` headers, shared
  with the API keys page, without its upgrade link and with `muteTimes`; Load more in a
  `PanelFooter`). The status filter's values are `API_KEY_STATUS_FILTERS`, Relay's `status`
  query, not the three display statuses of `API_KEY_STATUSES`.
  Route file: `app/(dashboard)/admin/api-keys/page.tsx`. Nav entry:
  `src/widgets/app-shell/config/nav-items.ts`, `roles: ['ADMIN']`.
- **Data:** `GET /admin/api-keys` through `useGetAdminApiKeys` (an infinite query, one cache entry
  per filter set, providing `{ApiKey,'ADMIN_LIST'}`); `POST /admin/api-keys/revoke` through
  `useRevokeAdminApiKeys`, a dry run first, then the real revoke, which invalidates
  `{ApiKey,'ADMIN_LIST'}` and `{ApiKey,'LIST'}` (the Admin's own keys are among them) when it
  succeeds and when its outcome is unknown (`isOutcomeUnknown`: no answer, an unreadable answer,
  an abort or a 5xx), never after a refusal below 500. While the URL email is invalid,
  `useGetAdminApiKeys(null)` skips the request. The types
  are hand-written in `entities/api-key/model` (the admin routes aren't in the OpenAPI document).
- **Spec:** [`docs/specs/api-keys.md` → Admin bulk revoke](../specs/api-keys.md#admin-bulk-revoke)
  — the dry run, the typed phrase, the count's freshness and every refusal.
- **Gotchas:**
  - The role check is for the screen only; the API's `403 FORBIDDEN` is what protects the data.
    A `403` on the list replaces the whole content, the description included, with the title and
    the access copy: `AdminApiKeysForbidden` and `AdminApiKeysContent` each render the page title.
  - The URL email is read as raw text (`parseAsString`) and validated in the hook, not dropped by
    a nuqs parser: a bad address must hold the list and block the revoke, never turn into "every
    account". The hook and **Filter** share one rule, `parseEmailFilter` (`lib`): blank is no
    filter, anything else must pass `emailSchema`.
  - The revoke body is never passed through `compactParams`: it would drop an empty `email` and
    widen the revoke to every account.
  - While revoking or waiting, **Revoke {n} keys** is `aria-disabled`, never `disabled`, so
    keyboard focus stays on it after a failed attempt and through the wait; `Button` ignores a
    press or an `Enter` then, and the form's `onSubmit` one that lands before that render. A wrong
    phrase never makes it `aria-disabled`: its press must reach validation. The end of a wait is
    read from a `StatusAnnouncer` mounted with the form, inside the dialog: Radix hides the rest of
    the page from screen readers while it is open.
