---
routes:
  - /settings
page: account
status: partial
---

# Account

## Purpose

Shows a signed-in seller which account they are using (its email and role) and lets them sign out
of the dashboard everywhere at once.

## Access

Signed-in users, whatever their role. A signed-out visitor who opens it is sent to Sign in, and
comes back to Account after signing in.

## User flows

### Check the account's details

- **Starts from:** **Account** in the user menu, or the Account entry in the navigation.
- **Goal:** see which account is signed in, and with which role.
- **Steps:** open the page.
- **Result:** the email and the role (User or Admin) show under "Your details", with "Member
  since" and the date the account was created when the dashboard knows it (see Known limitations).
- **Next:** —
- **Blocked when:** —

### Sign out of every device

- **Starts from:** the "Sign out" section of the page.
- **Goal:** end the session here and everywhere else.
- **Steps:** press **Sign out (all devices)**. Under the button the page says "Ends your session
  here and on every other device. Other devices are signed out within 15 minutes."
- **Result:** this browser is signed out at once, every other tab of it too, and every other device
  can no longer renew its session.
- **Next:** Sign in.
- **Blocked when:** — (it always signs this browser out, even when nothing answers).

### See a new role

- **Starts from:** an administrator changing the account's role in Relay.
- **Goal:** see the new role, and the screens it opens or closes.
- **Steps:** nothing to do: wait for the session to renew, or sign out and in again. The page says
  "A new role shows here within 15 minutes, or the next time you sign in."
- **Result:** Role shows the new role, and the navigation shows or hides the administrators'
  entries to match.
- **Next:** —
- **Blocked when:** —

## What's on the page

The title "Account", with "The account you’re signed in with.", then one panel of two sections.
Each has its title and a short line of help on the left, and its content on the right (under them
on a narrow screen):

- **Your details**, with "A new role shows here within 15 minutes, or the next time you sign in.":
  the account's initial in a circle, as in the user menu, then the email, the role, and "Member
  since" with the account's creation date when it is known, side by side.
- **Sign out**, with "Use it after signing in on a shared computer, or if you lose a device.": the
  **Sign out (all devices)** button with its explanation underneath.

There is nothing to edit: no password, email or deletion controls.

The browser tab reads "Account · Relay".

## Fields, filters & statuses

| Name         | Type   | Required    | Rules / meaning                                                                                                                 |
| ------------ | ------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Email        | Status | Always      | The address the account signs in with                                                                                           |
| Role         | Status | Always      | User or Admin, as the account had it when this browser last renewed its session (at most 15 minutes ago) or signed in           |
| Member since | Status | Conditional | The day the account was created, for example "Nov 20, 2026", in the browser's time zone. Only right after a sign-in in this tab |

## States & messages

| State                        | When                                                                                                                           | What the user sees                                                                                                                                                           |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading                      | the page opens or is reloaded, until the session is known                                                                      | "Loading..." with a spinner over the whole page                                                                                                                              |
| Error                        | the page opens and Relay, or the dashboard's own server, doesn't answer                                                        | a full page "Can't reach Relay. Check your connection." with a **Retry** button                                                                                              |
| Success                      | signed in                                                                                                                      | the email, the role, "Member since" when known, and **Sign out (all devices)**                                                                                               |
| Signing out                  | from pressing **Sign out (all devices)** until it is done (at most 35 seconds, after a renewal already running in another tab) | the button reads "Signing out…", keeps focus and ignores presses, and the sign-out entry of the user menu is disabled; screen readers hear "Signing out…" once; then Sign in |
| Sign-out not finished        | this browser signed out, but the dashboard's own server didn't confirm it                                                      | Sign in, with "We couldn't finish signing you out on this device. Reconnect and sign out again."                                                                             |
| Other devices not signed out | this browser signed out, but Relay didn't confirm that the other devices were                                                  | Sign in, with "You're signed out here, but we couldn't sign out your other devices. Sign in and sign out again to end them."                                                 |
| Session ended                | the session could no longer be renewed (expired, or signed out on another device)                                              | Sign in, with "Your session has ended. Please sign in again."                                                                                                                |

## Known limitations

- "Member since" shows only in the tab where the user just signed in. After a reload, in a new tab
  or once the dashboard renews the session on start-up, it is left out: Relay gives the account's
  creation date only in its answer to signing in, and has no way to look the account up later.
- No password change or reset, no email change and no account deletion: Relay doesn't offer them,
  so the page has no controls for them.
- A role changed in Relay shows here, and in what the navigation offers, only after the next
  renewal (within 15 minutes) or the next sign-in.
- Signing out reaches other devices within 15 minutes, not at once: a device that already has a
  session keeps it until it would next renew it.
- If Relay is down while signing out, this browser is still signed out, but other devices are not.
  Sign in says so; signing in and out again once Relay answers ends them.

## For developers

- **Code:** `src/_pages/account` reads `selectViewer`, `ROLE_LABELS` and `ViewerAvatar` (the
  initial in a circle, shared with the user menu) from `src/entities/session` and renders `SignOutButton` from `src/features/sign-out` (the button
  carries the label, the DC15 explanation and the one-sign-out-per-tab flag it shares with the user
  menu). The page is one `Panel` of two labelled sections (`SettingsRow`, local to the page: an
  `H2` and help on the left, the content on the right from `md`). Route file
  `app/(dashboard)/settings/page.tsx`; the dashboard layout wraps it in `RequireSession` and
  `AppShell`.
- **Data:** no API call of its own. The viewer is `{ id, email, role }` decoded from the access token
  on start-up and on every refresh; `createdAt` comes only from the login answer's `user`, and
  `signedIn` keeps it while the user id stays the same. There is no `GET /auth/me` and
  `POST /auth/refresh` answers tokens only ([`api.md` §2](../relay/api.md#2-sessions)), so after a
  reload `createdAt` is `undefined` and the row isn't rendered. Sign-out: `useSignOut` →
  `useEndSession` → `POST /api/session/logout`, then `router.replace('/login')`.
- **Spec:** [`docs/specs/session.md`](../specs/session.md) — §4 Staying signed in (the role on
  every refresh), §7 Sign out (all devices), Copy.
- **Gotchas:**
  - The page renders nothing while there is no viewer. That happens only for the moment between the
    sign-out's `signedOut` and `RequireSession` swapping the page for the loader.
  - `ROLE_LABELS` lives in the session entity so the user menu and this page read one map.
  - "Member since" is `formatDate` (`en-US`, the browser's time zone) inside a `<time>` carrying
    the ISO value.
