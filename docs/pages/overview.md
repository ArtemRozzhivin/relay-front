---
routes:
  - /
page: overview
status: partial
---

# Overview

## Purpose

The first page a signed-in seller sees: a starting point to import a catalog or look at the products
Relay made from it. This doc also describes the frame every dashboard page shares (the navigation,
the connection badge and the user menu), since that frame has no page of its own.

## Access

Signed-in users, whatever their role. A signed-out visitor who opens it, or any other dashboard
page, is sent to Sign in, and comes back to the page they asked for after signing in.

## User flows

### Start an import

- **Starts from:** the overview.
- **Goal:** upload a product catalog.
- **Steps:** press **New import** under "Quick actions".
- **Result:** the New import page opens.
- **Next:** New import.
- **Blocked when:** —

### Browse the products

- **Starts from:** the overview.
- **Goal:** see the catalog Relay built.
- **Steps:** press **Products** under "Quick actions".
- **Result:** the Products page opens.
- **Next:** Products.
- **Blocked when:** —

### Move between screens

- **Starts from:** any dashboard page.
- **Goal:** reach another screen.
- **Steps:** pick an entry in the navigation: Overview, Jobs, New import, Failed jobs, Products,
  API keys or Account. The entry for the screen being shown is highlighted, also on a page below it
  (a single job highlights Jobs).
- **Result:** that screen opens.
- **Next:** —
- **Blocked when:** —

### Sign out of every device

- **Starts from:** the user menu (the email at the top right of every dashboard page).
- **Goal:** end the session here and everywhere else.
- **Steps:** open the menu, choose **Sign out (all devices)**. Under it the menu says "Ends your
  session here and on every other device. Other devices are signed out within 15 minutes."
- **Result:** this browser is signed out at once, every other tab of it too, and every other device
  can no longer renew its session.
- **Next:** Sign in.
- **Blocked when:** — (it always signs this browser out, even when nothing answers).

### Open the account

- **Starts from:** the user menu, or the Account entry in the navigation.
- **Goal:** see the account's details.
- **Steps:** choose **Account**.
- **Result:** the Account page opens.
- **Next:** Account.
- **Blocked when:** —

## What's on the page

The overview has a heading and a "Quick actions" block with two buttons, **New import** and
**Products**. Nothing else yet: no figures, charts or empty cards.

### App shell

Every dashboard page sits in the same frame:

- **Navigation** — on the left (across the top on narrow screens): the "Relay" name, which leads to
  the overview, then Overview, Jobs, New import, Failed jobs, Products, API keys and Account.
  Entries meant for administrators appear only for an account with the Admin role.
- **Connection badge** — at the top right, how the live updates are doing: **Live**,
  **Reconnecting…** or **Offline**. It shows nothing before the live updates have connected for the
  first time.
- **Theme toggle** — switches between the light and the dark look.
- **User menu** — the account's email; when opened, the email again with the role (User or Admin),
  **Account**, and **Sign out (all devices)** with its explanation.
- **Sign-out warning** — at the top of the page area, above the page, only when a sign-out in this
  tab couldn't finish and the tab came back signed in (for example, reloaded once the dashboard's
  server was reachable again): "We couldn't finish signing you out on this device. Reconnect and
  sign out again.", or the warning about the other devices. It shows once: if Sign in already
  showed it, it doesn't show here, and the next visit doesn't show it again.

## Fields, filters & statuses

| Name                     | Type   | Required | Rules / meaning                                                                                                                 |
| ------------------------ | ------ | -------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Connection: Live         | Status | —        | Live updates are connected: lists and pages change on their own as jobs move                                                    |
| Connection: Reconnecting | Status | —        | The connection dropped after having worked, and the dashboard is trying again. Pages stay as they were until it is back         |
| Connection: Offline      | Status | —        | The browser is offline, or reconnecting has failed for 30 seconds. Pages don't update on their own until it is back             |
| Connection: (nothing)    | Status | —        | Live updates haven't connected yet, or aren't running                                                                           |
| Role                     | Status | —        | User or Admin, as the account had it when this browser last renewed its session (at most 15 minutes ago)                        |
| Navigation entry         | —      | —        | Highlighted when its screen, or a page below it, is shown. When two entries fit (API keys under Account), the closer one is lit |

## States & messages

| State                        | When                                                                                                                                                       | What the user sees                                                                                                                                                                                           |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Loading                      | any dashboard page opens or is reloaded, until the session is known                                                                                        | "Loading..." with a spinner over the whole page                                                                                                                                                              |
| Error                        | the page opens and Relay, or the dashboard's own server, doesn't answer                                                                                    | a full page "Can't reach Relay. Check your connection." with a **Retry** button, which tries again; never the Sign in page                                                                                   |
| Signed out                   | no session, or it has ended                                                                                                                                | "Loading..." briefly, then Sign in; after signing in, back to the page that was asked for                                                                                                                    |
| Signing out                  | from choosing **Sign out (all devices)** until it is done: at most 45 s, after any session renewal or sign-out already running in another tab has finished | the menu stays open and the entry reads "Signing out…", disabled, as does every other sign-out button in the tab; then Sign in                                                                               |
| Sign-out not finished        | this browser signed out, but the dashboard's own server didn't confirm it                                                                                  | Sign in, with "We couldn't finish signing you out on this device. Reconnect and sign out again." If a reload signs the tab back in, the same warning shows above the dashboard page instead. Once either way |
| Other devices not signed out | this browser signed out, but Relay didn't confirm that the other devices were                                                                              | Sign in, with "You're signed out here, but we couldn't sign out your other devices. Sign in and sign out again to end them." Once                                                                            |
| Signed out elsewhere         | the user signed out in another tab of this browser                                                                                                         | Sign in, with no message                                                                                                                                                                                     |
| Session ended                | the session could no longer be renewed (expired, or signed out on another device)                                                                          | Sign in, with "Your session has ended. Please sign in again."                                                                                                                                                |

## Known limitations

- The overview shows only the quick actions. The current import, recent activity and the count of
  failed jobs are not built yet.
- Relay has no statistics, so the overview never shows jobs in the last 24 hours, a success rate,
  average durations, AI spend, a throughput chart or queue depth.
- The connection badge stays empty until the live updates are built: nothing connects yet.
- Jobs, New import, Failed jobs, Products, API keys and Account open a "not found" page until each
  of those screens is built.
- Signing out reaches other devices within 15 minutes, not at once: a device that already has a
  session keeps it until it would next renew it.
- If Relay is down while signing out, this browser is still signed out, but other devices are not.
  Sign in says so; signing in and out again once Relay answers ends them.
- If the dashboard's own server can't be reached, or fails, while signing out, a reload once it is
  back signs the user in again. A warning says so, on Sign in or at the top of the dashboard after
  that reload; signing out again fixes it.
- A role changed in Relay shows here, and in what the navigation offers, only after the next
  renewal (within 15 minutes).

## For developers

- **Code:** `src/_pages/overview` (the quick actions). Route file `app/(dashboard)/page.tsx`;
  `app/(dashboard)/layout.tsx` wraps every dashboard route in `RequireSession` (`src/app/providers`)
  and `AppShell` (`src/widgets/app-shell`).
- **App shell:** `AppNav` reads `config/nav-items.ts` (`ROUTING_PATH`), filters entries by
  `roles` against the viewer's role and marks the active one with `aria-current` (`page` on its own
  route, `true` below it; the longest matching `href` wins). `ConnectionBadge` reads
  `selectSocketStatus` inside a `role="status"` region that stays mounted while empty. `UserMenu`
  reads `selectViewer` and signs out with `useSignOut` from `src/features/sign-out`, the same hook
  as `SignOutButton` (the account page). The hook's in-flight flag is module-level, read through
  `useSyncExternalStore`: one sign-out per tab, and every control shows "Signing out…" while it
  runs. `AppShell` renders `IncompleteSignOutNotice` in a `Container` between the header and the
  page; with nothing pending it renders nothing.
- **Data:** no API call on the overview yet. The shell reads the session and socket-status slices.
  Sign-out: `useEndSession` (`src/entities/session`) → `POST /api/session/logout`, then
  `router.replace('/login')`. When it resolves `{ cookieCleared: false }` ("We couldn't finish
  signing you out on this device…") or `{ cookieCleared: true, revoked: false }` ("…we couldn't
  sign out your other devices…"), the kind alone is kept in `sessionStorage` (this tab only, never
  the URL or the store), so it survives the full page load Next falls back to when its server is
  down. `IncompleteSignOutNotice`, on `/login` and in the shell, shows it: the first to mount takes
  it, once.
- **Spec:** [`docs/specs/session.md`](../specs/session.md) — §3 Start-up, §7 Sign out, §9 Guarding
  routes, Copy. Live updates and the badge: [`docs/specs/realtime.md`](../specs/realtime.md).
- **Gotchas:**
  - The navigation entry list is frozen: a new screen adds its entry through a one-line change
    request (`roles: ['ADMIN']` for an admin screen).
  - On sign-out `RequireSession` sees the status change and sends the user to `/login?next=…`
    while the sign-out control sends them to `/login`; either way they land on Sign in.
  - The loader and "Can't reach Relay" come from `SessionGate` in `src/app/providers`, which never
    renders a page on the server.
