# Session

## Summary

How the dashboard signs a person in, keeps them signed in across reloads and tabs, and signs them
out of every device. The browser holds the short-lived access token in memory only; the
single-use refresh token lives in an `HttpOnly` cookie that only this app's three route handlers
read. It is the most failure-prone flow in the app: a refresh token works once, every tab shares
the one cookie, and the API limits sign-in and refresh per address
([`integration.md` §1](../relay/integration.md#1-session)).

What the API does is in [`api.md` §2](../relay/api.md#2-sessions) and
[`integration.md` §1](../relay/integration.md#1-session); this spec says what the dashboard does
about it. Why it is built this way: [ADR 0001](../adr/0001-session-bff-and-memory-token.md) (the
handlers and the in-memory token) and [ADR 0002](../adr/0002-server-only-session-slice.md) (where
the handlers' code lives). The socket's side of the session is in [`realtime.md`](realtime.md).

Covers SESSION-01..21, AUTH-01..12, SHELL-05, SHELL-07, RT-03 and RT-13
([`docs/requirements.md`](../requirements.md)).

## Actors & permissions

- **Visitor** (no session) — may open `/login` and `/register`. Any dashboard route sends them to
  `/login?next=<that route>`.
- **Signed-in user**, role `USER` or `ADMIN` — every dashboard route. The role is read from the
  access token and re-read on every refresh; in the dashboard it only decides what the navigation
  shows (SHELL-04). The API enforces it, from the same token: an admin route answers
  `403 FORBIDDEN` to a token whose role is `USER`.
- **Another tab of the same browser** — shares the cookie, so it takes part in the refresh lock and
  hears the `signed-out` broadcast.
- **Another device** — has its own refresh token. "Sign out (all devices)" revokes it, but its access
  token and socket keep working until the token expires (up to 15 minutes with the API's defaults,
  DC15).
- **The Next server** — runs the three route handlers and `proxy.ts`. It calls the API
  server-to-server for sign-in, refresh and sign-out only; nothing else on the server calls the API
  with a user's token (X-DATA-01).

## Preconditions

- `NEXT_PUBLIC_API_URL` names the API (required, L4); the handlers call it from the server, the
  browser for register and every other route.
- The app is served from `http://localhost` or over HTTPS. Web Locks and the `Secure` cookie need a
  secure context ([`integration.md` §1](../relay/integration.md#1-session), step 2); without locks, see the L9 fallback below.
- The browser accepts first-party cookies.
- For sign-in, the account exists (register first). Register itself needs nothing.

## Flow

### 1. Sign in (`/login`)

1. The user types an email and a password. The form trims and lower-cases the email (the API
   lower-cases it too since M6 closed) and requires at least 8 characters (AUTH-01).
2. The browser `POST`s `{ email, password }` to `/api/session/login` (`SESSION_ROUTES.LOGIN`), same
   origin. Never to the API directly. The request has a deadline, `REFRESH_CLIENT_TIMEOUT_MS`
   (15 s), above the handler's own 10 s on the API. No answer by then reads as no answer: "Can't
   reach Relay. Check your connection." The request runs inside the `relay-refresh` lock
   (`withSessionLockOrWithout`), waiting for it at most `SIGN_IN_LOCK_WAIT_MS` (15 s); past that,
   or if the lock manager refuses, it goes without the lock. _Why the lock: the refresh handler
   clears the cookie by name when the API answers `401`, so a refresh in another tab with a cookie
   revoked elsewhere, answered after this sign-in's `Set-Cookie`, would erase the new cookie. Why
   the bound: every holder gives the lock up within its own deadline (a refresh 15 s, a sign-out
   35 s), so only a stuck tab (paused in a debugger, its script hung) holds it longer, and a
   sign-in must not hang behind it._ The wait bounds only the cross-tab lock: without
   `navigator.locks` only this tab's own holders queue, each with its own deadline.
3. The handler checks `Origin`, calls API `POST /auth/login`, stores the refresh token in the
   refresh cookie and answers `200 { accessToken, user }` ([the handlers](#the-route-handlers)).
4. The browser puts the access token in the token holder and dispatches `signedIn` with the full
   `User` the API returned, `createdAt` included (SESSION-18). Then it goes to
   `safeReturnPath(next)`, which is `/` when `next` is absent or unsafe ([Return paths](#return-paths)).
5. The button is unavailable from the click until the answer: `aria-disabled`, not `disabled`, so it
   keeps keyboard focus, and the form ignores a press or an Enter meanwhile. A `429` keeps it so for
   `Retry-After` seconds, with a countdown (AUTH-04); when the wait ends, "You can try again now." is
   read out.

### 2. Register, then sign in automatically (`/register`)

1. Same field rules as sign-in. The browser calls API `POST /auth/register` directly through the base
   query: there is no handler, because register returns no tokens, and calling it from the browser
   counts each user's own address against its 5-an-hour limit ([`integration.md` §1](../relay/integration.md#1-session), step 1, rate limits).
   The request has the sign-in deadline, `REFRESH_CLIENT_TIMEOUT_MS` (15 s), as the endpoint's
   `timeout`: `fetchBaseQuery` sets none, and a hung API would leave the form disabled for good. No
   answer by then is a `TIMEOUT_ERROR`, which reads as no answer (step 4).
2. `201` → `emailRemembered(email)`, then sign-in steps 2–4 with the same credentials, still on the
   register page. `emailRemembered` also clears `endReason`, so `/login` never shows "Your session
   has ended" beside the notice of step 3.
3. If that sign-in fails (a `429`, a `503`, no answer), the account exists but nobody is signed in.
   Go to `/login?next=<next>` with the email prefilled from `rememberedEmail` and the notice "Your
   account is ready. Sign in to continue." The register page never retries the sign-in itself.
4. Register's own errors stay on `/register`: `409 EMAIL_ALREADY_REGISTERED` → copy with a link to
   `/login`; `429` → the wait in minutes when it is 120 s or more (a block can last the full hour,
   AD1, L25), never retried automatically; `400 VALIDATION_FAILED` → messages under the fields; no
   answer, the deadline's included → the one "Can't reach Relay. Check your connection." toast of
   `fetchErrorToastMiddleware`, nothing inline, and the form is usable again.

### 3. Start-up (every page load, once per tab)

1. `SessionGate` shows `PageLoading` while the status is `unknown`. It never renders a dashboard
   page on the server, nor before this step settles. `/login` and `/register` render at once, on
   the server too: their `AuthShell` shows the logo, the title and the brand panel, and keeps a
   loader in the form's place until this step settles (§9).
2. It calls `refreshSession()` once per tab. A module-level guard keeps it to one even when React
   Strict Mode runs the effect twice (a second call would spend a second refresh token, R4).
3. The answer decides the status:
   - **a session** → token holder set; `signedIn` with `{ id, email, role }` decoded from the token
     (no `createdAt`: M7); proactive refresh scheduled; the socket starts ([`realtime.md`](realtime.md)).
   - **`'signed-out'`** → `signedOut` with no reason: a dashboard route goes to `/login?next=…`,
     with no message (start-up can't tell "never signed in" from "session gone").
   - **`'unavailable'`** → `startupUnavailable`: a full page with the H1 "Can't reach Relay" (also
     the tab's title while it shows), "Can't reach Relay. Check your connection." and **Retry**,
     which calls `refreshSession()` again. When that fails too, the page comes back with focus on
     **Retry**. Never the sign-in page (SESSION-14): on `/login` and `/register` too, this page
     replaces the whole page.

The start-up refresh runs on `/login` and `/register` too: with no cookie the refresh handler
answers `401` without calling the API, so the form replaces its loader at once; with a live cookie
the user is signed in and sent on (AUTH-11).

### 4. Staying signed in

- **Proactive refresh** `PROACTIVE_REFRESH_LEAD_MS` (60 s) before the token expires, read from the
  token, never a hard-coded 15 minutes (SESSION-13). The lifetime is `(exp − iat) × 1000` ms, and
  the timer counts on this browser's clock from when the tab **received** the token (the moment
  the holder's `subscribe` reports it): `delay = max(lifetime − 60 s, lifetime / 2)`. The token
  counts as still valid until `received + lifetime`. Nothing compares `exp` with `Date.now()`.
  _Why from receipt: `iat` and `exp` are the API's clock (`relay-api/src/auth/auth.types.ts:3-9`,
  signed at `relay-api/src/auth/auth.service.ts:88`); a browser clock ahead of it by
  `lifetime − 60 s` or more would find every new token already due and refresh back to back, each
  spending the refresh limit every user shares once deployed (M11). Why the half-life floor: an API
  configured with a lifetime under two minutes doesn't refresh in a loop._
- Again on `visibilitychange` to visible when the timer's moment has passed: browsers throttle
  timers in hidden tabs.
- Again at once when a signed-in page is restored from the back/forward cache (`pageshow` with
  `persisted`): it kept the token and the cache it had when it was left, and another tab may have
  signed out since. A cleared cookie ends the session ([§8](#8-the-session-ends-while-signed-in)); a
  live one renews the token.
- **A session**, whichever caller started the refresh (this timer, the base query, the socket,
  Retry) → `refreshSession()` has put the new token in the holder. The gate learns of it through the
  holder's `subscribe` (SESSION-10), not from the caller: on every new token (a cleared holder is
  ignored) it dispatches `signedIn` with `{ id: sub, email, role }` decoded from the token
  (`decodeJwtPayload`), which keeps `createdAt` when the `id` is unchanged, and schedules the next
  timer from the new token's lifetime, received now. So the role and the timer follow every
  refresh, not only the proactive ones. A sign-in's own `signedIn`, with the full `User`, follows its token and wins.
- **`'unavailable'`** → still signed in; retry after `REFRESH_RETRY_MS` (15 s) while the token is
  still valid (before `received + lifetime`). After that, the next request's `401` refreshes
  ([§5](#5-a-request-meets-a-401)).
- **`'signed-out'`** → [§8](#8-the-session-ends-while-signed-in).

### 5. A request meets a 401

The re-auth in the base query (`src/shared/api/base-query.ts`, F1.7):

1. Before sending, if a refresh is in flight in this tab, wait for it, so the request carries the
   newest token.
2. An answer with status `401` **and** `error.code === 'UNAUTHORIZED'`:
   - if the holder is empty by then (the session ended meanwhile), the request fails with its `401`
     and nothing else happens;
   - if the session generation moved while it was out (a sign-in, or a token for another account
     arrived), it is **not** resent: it fails as `kind: 'aborted'`, which no hook toasts. A resend
     would act as the new session, with a request the old one made (Retry all picks its jobs by
     filter, so it would re-drive the other account's);
   - if the request went out with a token other than the holder's current one (a refresh settled
     while it was in flight), resend it once with the current token, as in step 3, and **don't**
     refresh: that token is new already;
   - otherwise → `refreshSession()`, shared with every other caller in the tab.
3. **A session** → if its token is another account's (the generation moved), the request fails as
   `kind: 'aborted'`, as in step 2, and is not resent. Otherwise resend the same request once: same
   URL, body and headers, `Idempotency-Key` included, with the new Bearer. The resend's answer is
   final and goes to the caller as it is. A `401 UNAUTHORIZED` on it is an ordinary error of that
   request: no second refresh, and the user stays signed in (the refresh just succeeded, so the
   cookie is good, and only the refresh handler's `401` ends a session).
4. **`'signed-out'`** → clear the token, dispatch `sessionEnded({ reason: 'expired' })`; the request
   fails.
5. **`'unavailable'`** → the request fails as a network-kind error ("Can't reach Relay. Check your
   connection."); the user stays signed in. For `REFRESH_RETRY_MS` (15 s) after any refresh
   answered `'unavailable'`, a `401` here doesn't refresh: `refreshSession({ backOff: true })`
   resolves `'unavailable'` at once, with no request, and the request fails the same way. A
   refresh in flight is still shared. The proactive timer, **Retry** and the socket keep their own
   schedules. _Why: live updates refetch about once a second, and a refresh per refetch would keep
   the refresh budget every user shares at `429`._
6. Never refresh on another code (`INVALID_CREDENTIALS`, `INVALID_REFRESH_TOKEN`,
   `API_KEY_NOT_ALLOWED`, …) or another status. The session routes don't go through the base query.

### 6. One refresh at a time, in every tab

`refreshSession()` (`src/shared/api/session/`, F1.7) returns `SignedIn | 'signed-out' |
'unavailable'` (SESSION-08):

- It runs inside `navigator.locks.request('relay-refresh', …)`, and within a tab every caller shares
  one in-flight promise.
- Inside the lock: `POST /api/session/refresh` (`SESSION_ROUTES.REFRESH`, same origin, so the
  browser sends the cookie; no `credentials` option). `200` → put the token in the holder, then
  resolve the `SignedIn` body. `401` → `'signed-out'`. Any other status, a `200` whose body isn't
  `SignedIn`, or no answer → `'unavailable'`. The request has its own deadline,
  `REFRESH_CLIENT_TIMEOUT_MS` (15 s, above the handler's 10 s): a stalled request reads as no
  answer and frees the lock every tab waits on.
- The lock is held until the answer, with its `Set-Cookie`, has arrived, so the next tab's refresh
  sends the new cookie, never the spent one.
- **No `navigator.locks`** (an insecure context, such as dev over a LAN address: L9, SESSION-19):
  a per-tab queue stands in for the lock, and one `console.warn` per tab. Callers of
  `refreshSession()` share the per-tab promise; `withSessionLock(fn)` first waits for this tab's
  in-flight refresh; and a refresh asked for while a `withSessionLock` callback runs starts only
  after it ends. So within a tab a refresh never settles after a sign-out began: it can't put a new
  token in the cleared holder and sign the tab back in. Tabs can still race ([edge
  cases](#failure--edge-cases)).
- Callers: start-up, the proactive timer, the base query, the socket's `connect_error
'unauthorized'` ([`realtime.md`](realtime.md)) and **Retry** on "Can't reach Relay". Sign-out
  and sign-in don't call it, but run inside the same lock ([§7](#7-sign-out-all-devices),
  [§1](#1-sign-in-login)).

```mermaid
sequenceDiagram
  participant A as Tab A
  participant B as Tab B
  participant L as Lock relay-refresh
  participant H as /api/session/refresh
  participant API as Relay API
  A->>L: request
  B->>L: request (waits)
  L-->>A: granted
  A->>H: POST, cookie T1
  H->>API: POST /auth/refresh { T1 }
  API-->>H: { accessToken a1, refreshToken T2 }
  H-->>A: 200 { accessToken, user }, Set-Cookie T2
  A->>L: release
  L-->>B: granted
  B->>H: POST, cookie T2
  H->>API: POST /auth/refresh { T2 }
  API-->>H: { accessToken b1, refreshToken T3 }
  H-->>B: 200 { accessToken, user }, Set-Cookie T3
  B->>L: release
```

### 7. Sign out (all devices)

Entry points: the user menu and the account page, both labelled "Sign out (all devices)" with the
explanation in [Copy](#copy) (AUTH-12, DC15). One sign-out runs at a time per tab: while it runs,
every sign-out control reads "Signing out…" and ignores clicks (the account page's button is
`aria-disabled`, so it keeps focus; the user menu's entry is disabled), and one live region in
the app shell reads "Signing out…" out once. _Why: a second one would wait on the lock, then send a
token-less logout after the first had cleared the cookie, and its `200 { revoked: false }` would
show a warning that isn't true._

Inside the same `relay-refresh` lock (L7), waiting for it at most `SIGN_OUT_LOCK_WAIT_MS` (15 s), or
without locks the per-tab queue of [§6](#6-one-refresh-at-a-time-in-every-tab):

1. `POST /api/session/logout` with the current `Authorization: Bearer <token>`, when there is one.
   The handler asks the API to revoke every refresh token of the account and clears the cookie. It
   answers `204` when the API confirmed the revocation, and `200 { revoked: false }` when it didn't:
   other devices may still be signed in ([the handlers](#logout)).
2. Clear the token holder.
3. Dispatch `signedOut` (no reason).
4. `api.util.resetApiState()`. It aborts every request still out; an aborted one is a
   `kind: 'aborted'` failure, which no hook toasts (`toastRequestFailure`).
5. The realtime provider sees the status leave `signed-in` and disconnects the socket (RT-13).
6. Post `{ type: 'signed-out' }` on `BroadcastChannel('relay-auth')`.

Then go to `/login`. Steps 2–6 run even when step 1 fails or never answers: this browser is signed
out either way (SESSION-16). The logout request has its own deadline, `SIGN_OUT_CLIENT_TIMEOUT_MS`
(35 s: three handler calls to the API, 10 s each, plus 5 s): the handler may call the API three
times in a row (logout, refresh, logout), and a request cut short never reads its `Set-Cookie`, so
the cookie would survive the sign-out. The token is read inside the lock, so a refresh that just
finished lends its new token. If the lock can't be had (the lock manager rejects before granting
it, or `SIGN_OUT_LOCK_WAIT_MS` passes first), the same steps run without it, the logout call
included: revoking without the lock is a smaller risk than leaving the cookie live
(`withSessionLockOrWithout`). _Why the bound: as for sign-in, a holder past a refresh's deadline is
stuck (a tab paused in a debugger), and "Signing out…" must not stay up behind it. Another tab's
sign-out may hold the lock longer; past the wait both logouts run, each revoking and clearing the
same cookie._ Once the steps have started under the lock they never run a second time, whatever
fails after that: the run's own outcome stands, or `endSession()` rejects with its error. A second
run would send a token-less logout and report a `revoked: false` that isn't true.

`endSession()` resolves `{ cookieCleared, revoked }`. `cookieCleared` is `true` only when the
logout handler answered `2xx`, which it does only after clearing the cookie. Another status, no
answer or the deadline give `false`: the cookie may still hold a live refresh token, and a reload
would sign the user in again. `revoked` is `true` only for the handler's `204`, the API's word that
every refresh token of the account is revoked; its `200 { revoked: false }` and every answer that
gives `cookieCleared: false` give `false`: other devices may still be signed in. The warning
shows `cookieCleared: false` first: "We couldn't finish signing you out on this device. Reconnect
and sign out again." Otherwise `revoked: false` shows "You're signed out here, but we couldn't sign
out your other devices. Sign in and sign out again to end them." ([Copy](#copy)).

**Where the warning waits.** The sign-out control records the outcome, and only its kind
(`'cookie'` or `'revocation'`, as JSON; a plain-text value an older build wrote is still read), in `sessionStorage` under `relay.incomplete-sign-out`: this tab
only, never the URL or the store, and no credential. The sign-out feature reads it when its code
loads and deletes it once shown. `IncompleteSignOutNotice` renders on `/login` and at the top of
the app shell's content, above the page; whichever mounts first shows it, once. _Why not memory:
when the Next server can't be reached, `router.replace('/login')` can't fetch the page's RSC payload
and Next falls back to a full page load, which loses a module variable. Once the server is back, a
reload signs the user straight in with the cookie that was never cleared, and lands in the shell:
exactly when "Reconnect and sign out again" applies._ If `sessionStorage` throws (private mode, a
full quota, blocked storage), the kind stays in the page's memory and shows unless the page reloads
first.

**Already signed out by another tab.** If, once the lock is granted, this tab holds no access
token and its status is `signed-out` with `endReason` `signed-out-elsewhere`, nothing runs: no
logout call, none of steps 2–6, no broadcast. `endSession()` resolves
`{ cookieCleared: true, revoked: true }`. This is a click that waited on the lock another tab's
sign-out held, whose broadcast landed before the grant. That tab reports its own outcome; a
token-less logout from here would find the cookie already cleared and get `200 { revoked: false }`,
a warning that isn't true. After an `expired` end the logout goes as usual, without a token, and
its `revoked: false` warning is true: nothing could be revoked.

**A newer session.** The click records the token holder's session generation, which moves on only
when a token arrives while none is held (a sign-in) or names another account (a refresh into the
account another tab signed in to), never with a refresh's rotation of the same account. If, once the
steps start, it has moved on, nothing runs either and `endSession()` resolves
`{ cookieCleared: true, revoked: true }`: a sign-in in this tab overtook the queued click after its
session ended, and the logout would revoke the session the user just started. With both waits at
15 s the click's wait ends first, so only a sign-in whose lock request fails can overtake it.

_Why the lock: a refresh that another tab ran during the logout could be answered with a refresh
token minted after the revocation, and its `Set-Cookie` could land after the cookie was cleared;
that tab would stay signed in._

### 8. The session ends while signed in

- **A refresh answered `'signed-out'`** (from the proactive timer, the base query or the socket):
  the cookie was revoked by a sign-out elsewhere, spent, expired, or the account is gone. Clear the
  token, `sessionEnded({ reason: 'expired' })`: the API cache is reset, the socket disconnects, and
  the dashboard goes to `/login?next=<current path>` with "Your session has ended. Please sign in
  again." (AUTH-10).
- **A `signed-out` message from another tab:** clear the token,
  `sessionEnded({ reason: 'signed-out-elsewhere' })`: reset, socket off, `/login?next=<current
path>`, no message (the user did it themselves).
- Messages on the channel other than `{ type: 'signed-out' }` are ignored. Only `signed-out` is ever
  posted; the optional token broadcast is not built (L8).

### 9. Guarding routes

- **`proxy.ts`** (repo root; Next 16 always runs it on Node.js): a page load of a matched path with
  no refresh cookie → `307` to `/login?next=<pathname + search>`, encoded. It checks only that the
  cookie exists, never calls the API and never refreshes: the cookie's token would be spent and the
  new one lost (SESSION-15). A page load is a request with `Sec-Fetch-Mode: navigate`. Without
  `Sec-Fetch-Mode` (browsers too old to send it, and origins that aren't potentially trustworthy,
  such as plain HTTP on a host other than `localhost`, which get no Fetch Metadata), it is one whose
  `Accept` includes `text/html`: the client router's RSC fetch sets no `Accept`, so it sends `*/*`.
  Anything else passes without the cookie, the client router's RSC fetches and prefetches included:
  `RequireSession` already guards client navigations, and RSC payloads carry no user data (Server
  Components never call the API).
  _Why: a tab still signed in from memory whose cookie is gone (another tab's refresh got `401`, the
  site's cookies were cleared, the browser refused the cookie) would otherwise have its RSC fetch
  redirected to `/login`, where `RedirectIfSignedIn` sends it back to the same address: a loader
  that never ends._ The proxy is no security boundary: any cookie value, or a hand-set header,
  passes it. Matcher:
  `'/((?!login(?:/|$)|register(?:/|$)|opengraph-image(?:/|$)|api/|_next/|samples/|.*\\..*).*)'` —
  every path except `/login`, `/register`, `/opengraph-image` (the link preview image, which has
  no extension and is fetched by link-preview crawlers with no cookie), `/api/*`, `/_next/*`,
  `/samples/*` and files.
- **`RequireSession`** (the dashboard layout): status `signed-out` →
  `router.replace(withReturnPath('/login', pathname + search))` (SHELL-07).
- **`RedirectIfSignedIn`** (`/login`, `/register`, inside `AuthShell`): once the start-up refresh
  has answered, status `signed-in` → `router.replace(safeReturnPath(next))` (AUTH-11), at once,
  with no refresh first; the form only for `signed-out`, the loader in its place otherwise. _Why no
  cookie check: a tab arrives there signed in only by a client navigation (Back, Forward, a link),
  since a page load starts the tab again and its start-up refresh has just proved the cookie. Even
  with the cookie gone, the router's fetch of `next` is no page load, so the proxy lets it through
  and can't send the tab back here._
- The real check is the start-up refresh: a cookie that exists but is dead passes the proxy and is
  caught in [§3](#3-start-up-every-page-load-once-per-tab). The refresh handler clears it, so the
  next visit is redirected by the proxy.

### Return paths

- `next` carries the path and query the user was sent away from: `proxy.ts` and `RequireSession` set
  it; the links between `/login` and `/register` keep it; the register flow passes it to `/login`.
  Every such URL comes from `withReturnPath(path, returnPath)` (`@/shared/lib`, server-safe), whose
  `RETURN_PATH_PARAM` is also the name the pages read; the links between the two pages use
  `withSafeReturnPath`, which drops a `next` that `safeReturnPath` would refuse, or `/`.
- After sign-in, and in `RedirectIfSignedIn`, the user goes to `safeReturnPath(next)` (C9). It
  returns `next` only when it is a same-origin relative path: it starts with exactly one `/`, the
  next character is neither `/` nor `\` (browsers read `/\host` as `//host`), it holds no control
  characters (browsers drop tab and newline, so `/<tab>/host` becomes `//host`), and it doesn't
  start with `/api/`. The same holds once dot segments are resolved, as the browser and Next's
  router resolve them before navigating (`/.//evil.com` → `//evil.com`, `/./api/x` → `/api/x`).
  Anything else gives `/`.
- After a user-initiated sign-out the user lands on `/login`. A `next` pointing at the page they left
  may be present (`RequireSession` reacts to the same status change); that is harmless.

### The route handlers

This repo's own API, under `/app/api/session/`. Each route file only re-exports a handler from
`@/features/session-server` (SESSION-07, ADR 0002).

**Common to all three:**

- `POST` only. First the `Origin` check: `Origin` must be present, and `Sec-Fetch-Site`, when the
  browser sends it, must be `same-origin`; without it, the `Origin`'s host must equal the host the
  browser asked for (the first `X-Forwarded-Host` value, else `Host`). Otherwise →
  `403 FORBIDDEN`, no API call (SESSION-06).
  Browsers send `Origin` on every `POST`, so refusing a missing one costs the app nothing.
- API calls: `fetch` to `NEXT_PUBLIC_API_URL` + the `/auth/*` path, `Content-Type:
application/json`, no cookies, aborted after 10 s (`AbortSignal.timeout`). The value,
  `RELAY_AUTH_TIMEOUT_MS`, lives in `src/shared/config/session-timeouts.ts` with the browser
  deadlines derived from it: each is the handler's worst case plus 5 s, so a responsive handler
  always answers before the browser gives up (a test fails if one drops below). _Why 10 s: long
  enough for an Argon2 check under load, short enough that a hung API doesn't hold the
  `relay-refresh` lock, and every tab with it._
- What an API error becomes is in each handler's own table, not shared: Login passes a Relay
  envelope through unchanged (status, body, and `Retry-After` when present: SESSION-02); Refresh
  passes `401` and `429` through and answers `503` for anything else; Logout passes no error on
  and answers `204` or `200 { revoked: false }`.
  In Login and Refresh, no answer, a timeout, or a body that isn't a Relay envelope (say, a reverse
  proxy's HTML `502`) → `503 SERVICE_UNAVAILABLE`.
- Errors the handler makes itself are envelopes:
  `{ success: false, error: { code, message }, requestId: crypto.randomUUID() }` (L6, DC11). Their
  `message` is for a developer reading the answer; the UI picks copy by `code`, and the server log
  gets only the code and `requestId` ([Security & privacy](#security--privacy)).
- Success bodies are bare `{ accessToken, user }` (`SignedIn` from `@/shared/types`), as
  [`integration.md` §1](../relay/integration.md#1-session) has them (step 1, bodies). The refresh token never appears in a body, in a header
  other than `Set-Cookie`, or in a log.
- Cookies are read from `request.cookies` and written on the response's `cookies`, never through
  `cookies()` from `next/headers` (it throws outside a request scope, as in tests: F0.5).

**The cookie** (SESSION-05): name `relay_rt`, `__Host-relay_rt` when `NODE_ENV === 'production'`
(the prefix makes browsers refuse a copy set with a `Domain`, so a sibling subdomain can't plant
one); value the refresh JWT; `HttpOnly`; `SameSite=Lax`; `Path=/`; `Secure` when
`NODE_ENV === 'production'`; `Max-Age` = the refresh JWT's `exp` minus now, in seconds (decode the
payload, don't verify it; the API does). If `exp` can't be read, the cookie is set without
`Max-Age`, so it lasts the browser session: the session goes on, and the API still refuses the
token once it expires. Clearing sets an empty value with `Max-Age=0` and the same `HttpOnly`,
`SameSite`, `Path` and `Secure`: Next's `cookies.delete` drops them unless they are passed (F0.5).

#### Login

`POST /api/session/login`, body `{ email, password }`. Only those two keys go to the API, which
refuses unknown keys.

| Situation                                                              | Handler answers                                                               | Cookie    |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------- | --------- |
| `Origin` missing or foreign                                            | `403 FORBIDDEN`, no API call                                                  | untouched |
| The body isn't JSON                                                    | `400 BAD_REQUEST`, no API call                                                | untouched |
| The body is over 60 000 bytes (the API's own limit)                    | `413 PAYLOAD_TOO_LARGE`, no API call                                          | untouched |
| API `200 { user, accessToken, refreshToken }`                          | `200 { accessToken, user }`, `user` as the API sent it (`createdAt` included) | set       |
| API error envelope (`400`, `401 INVALID_CREDENTIALS`, `429`, `500`, …) | the same status and body; `Retry-After` passed on                             | untouched |
| No answer, timeout, not an envelope, or a `200` without the tokens     | `503 SERVICE_UNAVAILABLE`                                                     | untouched |

#### Refresh

`POST /api/session/refresh`, no body. The API is sent `{ refreshToken: <cookie value> }`.

| Situation                                                            | Handler answers                                                                                                   | Cookie                              |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `Origin` missing or foreign                                          | `403 FORBIDDEN`, no API call                                                                                      | kept                                |
| No refresh cookie (or an empty one)                                  | `401 INVALID_REFRESH_TOKEN`, no API call                                                                          | —                                   |
| API `200 { accessToken, refreshToken }`                              | `200 { accessToken, user }`, `user = { id: sub, email, role }` decoded from the new access token (M7, SESSION-03) | set to the new token                |
| API `401`, any code (`INVALID_REFRESH_TOKEN`, `INVALID_CREDENTIALS`) | `401`, the API's body                                                                                             | cleared                             |
| API `429`                                                            | `429`, the API's body and `Retry-After`                                                                           | kept (SESSION-20)                   |
| API `5xx` or any other status, no answer, timeout, not an envelope   | `503 SERVICE_UNAVAILABLE`                                                                                         | kept: the session may still be good |

On a `200` the new cookie is set before anything else that can fail: the API has already spent the
old token. If the new access token can't be decoded (it never should be), the handler still sets the
cookie and answers `503`; the next refresh uses the new cookie.

#### Logout

`POST /api/session/logout`, no body, the browser's `Authorization` header (SESSION-04).

1. `Origin` missing or foreign → `403 FORBIDDEN`, no API call, cookie untouched. The browser signs
   itself out anyway ([§7](#7-sign-out-all-devices)).
2. API `POST /auth/logout` with the request's `Authorization` header. `204` → clear the cookie,
   `204`. No `Authorization` header → straight to step 3, as if the API had answered `401`.
3. API `401` (the access token expired, or none was sent) and a cookie is present → API
   `POST /auth/refresh` with the cookie's token → `200` with an access token → API
   `POST /auth/logout` with that new access token → `204` → clear the cookie, `204`. The refresh
   token that refresh returned is never set: the logout revokes it, and a failed logout leaves it
   unused.
4. Anything else → clear the cookie, `200 { revoked: false }`: the API didn't confirm the
   revocation, so other devices may still be signed in. That covers no `Authorization` and no
   cookie; a `401` with no cookie; a refresh that fails or answers without an access token; a
   retried logout that fails; any other answer to the first logout (`403`, `429`, `5xx`, not an
   envelope, none, a timeout); and an unexpected error.

Past the `Origin` check the cookie is always cleared: this browser is signed out either way. Only
the API's `204` to a logout gives `204`. The `{ revoked: false }` body is bare, as the other
handlers' success bodies are.

## States & transitions

The session slice's `status` (`src/entities/session/model/session.slice.ts`, F1.5), with `viewer`,
`endReason` and `rememberedEmail` beside it. The access token is never in the store.

```mermaid
stateDiagram-v2
  [*] --> unknown
  unknown --> signed_in: start-up refresh → session
  unknown --> signed_out: start-up refresh → signed-out
  unknown --> unavailable: start-up refresh → unavailable
  unavailable --> signed_in: Retry → session
  unavailable --> signed_out: Retry → signed-out
  signed_out --> signed_in: sign-in succeeds
  signed_in --> signed_in: refresh → session
  signed_in --> signed_out: sign-out, refresh → signed-out, broadcast
```

| From                      | Event                                        | To                                   | Side effects                                                                                                             |
| ------------------------- | -------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| —                         | page load                                    | `unknown`                            | full-page loader; one start-up refresh                                                                                   |
| `unknown`, `unavailable`  | refresh → session                            | `signed-in`                          | token set; viewer from the token; proactive refresh scheduled; socket created                                            |
| `unknown`, `unavailable`  | refresh → `'signed-out'`                     | `signed-out`, no `endReason`         | dashboard routes → `/login?next=…`, no message                                                                           |
| `unknown`, `unavailable`  | refresh → `'unavailable'`                    | `unavailable`                        | "Can't reach Relay" page with Retry                                                                                      |
| `signed-out`              | sign-in succeeds                             | `signed-in`                          | token set; viewer = the full `User`; `endReason` and `rememberedEmail` cleared; socket created; → `safeReturnPath(next)` |
| `signed-in`               | refresh → session, same user id (any caller) | `signed-in`                          | token replaced; viewer's `email` and `role` updated, `createdAt` kept; proactive timer rescheduled                       |
| `signed-in`               | refresh → session, **another** user id       | `signed-in`                          | `resetApiState()`; socket re-created; viewer replaced. Never one account's cached data under another                     |
| `signed-in`               | a new token whose user can't be read         | `signed-in`                          | `resetApiState()`: a token that names no user may be another account's. Viewer kept                                      |
| `signed-in`               | the next token after an unreadable one       | `signed-in`                          | `resetApiState()` even for the viewer's `id`: what the unreadable token fetched may be another account's                 |
| `signed-in`               | refresh → `'unavailable'`                    | `signed-in`                          | retry after 15 s while the token is valid; the failing request shows the network copy                                    |
| `signed-in`               | refresh → `'signed-out'`                     | `signed-out`, `expired`              | token cleared; `resetApiState()`; socket disconnected; → `/login?next=…` with the session-ended message                  |
| `signed-in`               | the user signs out                           | `signed-out`, no `endReason`         | the [§7](#7-sign-out-all-devices) sequence; → `/login`                                                                   |
| `signed-in`               | `signed-out` message from another tab        | `signed-out`, `signed-out-elsewhere` | token cleared; `resetApiState()`; socket disconnected; → `/login?next=…`, no message                                     |
| `signed-out`              | `sessionEnded` (any reason)                  | `signed-out`, unchanged              | none: the first reason stays                                                                                             |
| `signed-out`              | the user signs out                           | `signed-out`, no `endReason`         | an explicit sign-out wins over an end event that landed just before it (a refresh's `401` inside the same lock)          |
| `unknown`, `unavailable`  | `sessionEnded` (any reason)                  | `signed-out`, that reason            | as for `signed-in`                                                                                                       |
| `signed-in`, `signed-out` | start-up `'unavailable'`                     | unchanged                            | none: only the start-up refresh decides `unavailable` (SESSION-17)                                                       |
| `signed-out`              | register succeeds                            | `signed-out`                         | `rememberedEmail` set, `endReason` cleared (no "session ended" beside the account-ready notice); the sign-in follows     |

## Rules & invariants

- The access token lives only in the token holder's memory (`src/shared/api/session/`): not in the
  Redux store, `localStorage`, `sessionStorage`, IndexedDB, a URL or a log (SESSION-01).
- The refresh token lives only in the refresh cookie (`relay_rt`, `__Host-relay_rt` in production),
  and in a handler's memory during one call.
- Every refresh in the browser runs under the `relay-refresh` lock, and within a tab callers share
  one promise. Sign-out and sign-in run under it too, each waiting for it at most 15 s. The server-side refresh inside logout runs while the client holds the same lock.
- A handler that received a new refresh token from the API sets the cookie before any later step
  that can fail.
- Only a `401` from the refresh handler ends a session. Its `429` and `503` mean "try again
  shortly" (SESSION-17).
- Re-auth happens only on status `401` with code `UNAUTHORIZED`, at most one refresh and one resend
  per request; the resend is the same request, and only ever under the session that sent it.
- Sign-out always completes in the browser, whatever the network does, and says when the cookie may
  still be live (`cookieCleared: false`) or other devices weren't signed out (`revoked: false`).
- Every move to `signed-out` clears the token holder and the API cache before the next screen
  renders; the socket follows the status.
- Every return path goes through `safeReturnPath`.
- Proactive refresh time comes from the token's lifetime (`exp − iat`), counted from when this tab
  received it; never from comparing `exp` with the browser's clock.
- **Never:** let JavaScript read the refresh token, or put it in a response body.
- **Never:** spend one refresh token twice from this browser (the lock), or refresh in a Server
  Component, during render, or in `proxy.ts` (SESSION-15).
- **Never:** treat a `429`, a `503` or a network failure as signed out.
- **Never:** refresh on `INVALID_CREDENTIALS` or `INVALID_REFRESH_TOKEN`, or resend a request more
  than once.
- **Never:** send `credentials: 'include'` or a cookie to the API.
- **Never:** redirect to a path `safeReturnPath` refused, or to another origin.
- **Never:** show one account's cached data to another (a token that changes the user id, names no
  user, or follows one that named none resets the cache first).
- **Never:** say whether an email is registered on the sign-in form (one copy for both failures).

### Copy

Shared copy comes from C3 (`src/shared/config/{error-copy,messages}.ts`, F1.1); the rest belongs to
the feature that shows it.

| Where                                     | When                                                                     | Copy                                                                                                                                                                                                    |
| ----------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-in form                              | `401 INVALID_CREDENTIALS`                                                | "Email or password is incorrect."                                                                                                                                                                       |
| Sign-in and register forms                | `429 TOO_MANY_REQUESTS`, `Retry-After` under 120 s                       | "Too many requests — try again in {N} s." (button unavailable, counting down)                                                                                                                           |
| Sign-in and register forms                | `429 TOO_MANY_REQUESTS`, `Retry-After` of 120 s or more                  | "Too many requests — try again in {M} min." (whole minutes, L25)                                                                                                                                        |
| Sign-in and register forms                | the `Retry-After` wait ends                                              | "You can try again now." (read out only, from a status region mounted with the form)                                                                                                                    |
| Sign-in form                              | `503 SERVICE_UNAVAILABLE`, or no answer                                  | "Can't reach Relay. Check your connection."                                                                                                                                                             |
| Sign-in and register forms                | `400 VALIDATION_FAILED`                                                  | each `details` entry under its field, one naming no field of the form above the button; "Some fields aren't valid." when there are no details                                                           |
| Sign-in and register forms                | `403 FORBIDDEN`, `400 BAD_REQUEST`, `500 INTERNAL_ERROR`, any other code | "Something went wrong. Reference: {requestId}" (the generic copy, not the map's `FORBIDDEN` page copy)                                                                                                  |
| Register form                             | `409 EMAIL_ALREADY_REGISTERED`                                           | "An account with this email already exists. Sign in instead?" with "Sign in" linking to `/login`                                                                                                        |
| Register form                             | no answer, or none within `REFRESH_CLIENT_TIMEOUT_MS` (15 s)             | the toast "Can't reach Relay. Check your connection." (`fetchErrorToastMiddleware`); nothing inline                                                                                                     |
| `/login`, after register's sign-in failed | `rememberedEmail` is set (`endReason` was cleared with it)               | "Your account is ready. Sign in to continue." (new; owned by the sign-in feature, F2.4)                                                                                                                 |
| `/login`, after a session ended           | `endReason === 'expired'`                                                | "Your session has ended. Please sign in again."                                                                                                                                                         |
| `/login`, after a sign-out in another tab | `endReason === 'signed-out-elsewhere'`                                   | nothing                                                                                                                                                                                                 |
| Start-up                                  | `'unavailable'`                                                          | full page: the H1 and tab title "Can't reach Relay", "Can't reach Relay. Check your connection." and a **Retry** button                                                                                 |
| Any query or action, signed in            | refresh `'unavailable'`, or no answer                                    | "Can't reach Relay. Check your connection."                                                                                                                                                             |
| User menu, account page                   | the sign-out control                                                     | "Sign out (all devices)"                                                                                                                                                                                |
| User menu, account page                   | beside it (DC15)                                                         | "Ends your session here and on every other device. Other devices are signed out within 15 minutes."                                                                                                     |
| `/login` or the shell, after a sign-out   | `endSession()` resolved `{ cookieCleared: false }`                       | "We couldn't finish signing you out on this device. Reconnect and sign out again."                                                                                                                      |
| `/login` or the shell, after a sign-out   | `endSession()` resolved `{ cookieCleared: true, revoked: false }`        | "You're signed out here, but we couldn't sign out your other devices. Sign in and sign out again to end them." Never when another tab's sign-out already ended this one ([§7](#7-sign-out-all-devices)) |

## Failure & edge cases

| Case                                                                                                                                 | Expected behavior                                                                                                                                                                                                                                                                                             | User sees                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Two tabs start at once (reload all, restore a session)                                                                               | The lock runs the refreshes one after the other; each spends the cookie the previous one stored. Two refresh calls, both tabs signed in                                                                                                                                                                       | The loader, then the page, in both                                                                 |
| Two refreshes with one token (only possible without locks, L9)                                                                       | The API lets one win; the other gets `401 INVALID_REFRESH_TOKEN` and its handler clears the cookie, possibly after the winner set it, so the winner fails at its next refresh (SESSION-20)                                                                                                                    | The losing tab: the sign-in page; later the other: "Your session has ended. Please sign in again." |
| A refresh's answer is lost after the API spent the token (tab closed, network dropped)                                               | The cookie still holds the spent token; the next refresh gets `401` and the session is over (SESSION-20)                                                                                                                                                                                                      | Next start-up: the sign-in page. Mid-session: "Your session has ended. Please sign in again."      |
| The handler's 10 s timeout fires after the API spent the token                                                                       | `503`, cookie kept (it is spent): `'unavailable'` now, `'signed-out'` at the next refresh. Same as above                                                                                                                                                                                                      | "Can't reach Relay. Check your connection.", then the session-ended message                        |
| The tab holding the lock closes mid-refresh                                                                                          | The browser releases the lock; the next tab refreshes with whatever cookie the jar holds                                                                                                                                                                                                                      | Nothing, or the row above                                                                          |
| Sign-out with an expired access token                                                                                                | The logout handler gets `401`, refreshes with the cookie, logs out with the new token: every refresh token is revoked                                                                                                                                                                                         | `/login`                                                                                           |
| Sign-out while the API is down                                                                                                       | The cookie is cleared and the handler answers `200 { revoked: false }`; this browser is signed out, other devices' refresh tokens are **not** revoked                                                                                                                                                         | `/login`, with a warning that other devices weren't signed out                                     |
| The Next server can't be reached at sign-out                                                                                         | The tab signs out in memory, but the `relay_rt` cookie isn't cleared (JavaScript can't clear an HttpOnly cookie) and the API never revokes the token. `endSession()` resolves `{ cookieCleared: false }`; until the user signs out again, a reload once the server is back signs them in                      | `/login` and "We couldn't finish signing you out on this device. Reconnect and sign out again."    |
| The Next server can't be reached at sign-out, and `router.replace('/login')` becomes a full page load                                | The outcome waits in `sessionStorage`, which the page load keeps. Once the server is back, a reload signs the tab straight in with the cookie that was never cleared and lands in the app shell; if the session is gone by then, on `/login`. The first notice to mount shows the warning and deletes it      | The warning above the dashboard page, or on `/login`, once                                         |
| `sessionStorage` throws (private mode, a full quota, blocked storage)                                                                | The kind stays in the page's memory only; nothing is thrown                                                                                                                                                                                                                                                   | The warning, unless the page reloaded before it could show                                         |
| Two sign-out controls clicked at once (the user menu and the account page's button)                                                  | One sign-out per tab: the second click is ignored while the first runs, so no token-less logout follows the first                                                                                                                                                                                             | Both read "Signing out…"; one outcome, one warning at most                                         |
| The logout handler answers `200 { revoked: false }`: the API was down, refused or limited it, or the retry failed                    | This browser is signed out and its cookie cleared, but every other device keeps its refresh token. `endSession()` resolves `{ cookieCleared: true, revoked: false }`. Signing in and out again revokes them once the API answers                                                                              | `/login` and the `revoked: false` copy ([Copy](#copy))                                             |
| The lock manager rejects at sign-out before granting the lock                                                                        | The logout call and steps 2–6 run without the lock; `cookieCleared` and `revoked` follow the logout's answer. A refresh in another tab may race it                                                                                                                                                            | `/login`; the `cookieCleared: false` or `revoked: false` copy, as the answer says                  |
| The lock fails, or a step throws, after the sign-out started under the lock                                                          | Nothing runs again: no second logout, no second broadcast. A lock failure after the steps leaves their outcome as the result; a step that throws makes `endSession()` reject with its error                                                                                                                   | `/login`, with the outcome's copy, if any                                                          |
| Sign-out clicked in tab B while tab A runs one, and A's broadcast lands in B before B gets the lock                                  | B holds no token and is `signed-out-elsewhere`: nothing is sent and `endSession()` resolves `{ cookieCleared: true, revoked: true }`. A reports its own outcome. Had the grant landed first, or B's 15 s wait passed, B's logout carries its still-valid token and gets `204`                                 | In B, `/login` with no warning                                                                     |
| Sign-out queued in tab B; A's broadcast ends B's session and a sign-in in B finishes before B's sign-out starts                      | Nothing is sent: the session generation moved on with the sign-in, so the click was for the ended session. `endSession()` resolves `{ cookieCleared: true, revoked: true }`; the new session stays                                                                                                            | Signed in; the sign-out's move to `/login` sends the tab on to `/`                                 |
| Sign-out clicked while a refresh's `401` ends the session (`expired`) before the lock is granted                                     | The logout goes without a token; the cookie is already cleared, so the handler answers `200 { revoked: false }`. The warning is true: nothing was revoked                                                                                                                                                     | `/login` and the `revoked: false` copy                                                             |
| A refresh queued behind this tab's sign-out, and the logout never reached the server                                                 | Accepted. The refresh runs once the lock is free, finds the cookie live, and its token signs the tab back in. The `cookieCleared: false` copy has already told the user to sign out again                                                                                                                     | The copy, then signed in again                                                                     |
| Sign-in in tab B while tab A runs "Sign out (all devices)"                                                                           | Accepted. B's sign-in waits for A's sign-out under the lock, at most 15 s, so A's clearing `Set-Cookie` lands before B's login cookie unless A's logout runs longer. B may still end signed out by A's broadcast, or, past the wait, find no cookie at its next refresh                                       | In B, the sign-in page, now or at the next refresh. Sign in again                                  |
| Sign-in in tab B while tab A refreshes with a cookie revoked elsewhere                                                               | B's sign-in waits for A's refresh under the lock: A's `401` clears the old cookie first, then B's login sets the new one. A ends `expired`; B, and A after a reload, are signed in                                                                                                                            | In B, the page it signed in for                                                                    |
| Sign-in while a stuck tab holds the lock (paused in a debugger, its script hung)                                                     | After `SIGN_IN_LOCK_WAIT_MS` (15 s) the sign-in goes without the lock                                                                                                                                                                                                                                         | "Signing in…" up to 15 s longer, then signed in                                                    |
| Sign-in queued behind two refreshes from other tabs, the API taking more than 7.5 s each                                             | Accepted. The 15 s wait bounds the time behind every holder ahead, not each one, so the sign-in goes without the lock beside the second refresh, whose `401` could erase the new cookie. It needs two refreshes queued against an API that slow                                                               | "Signing in…" up to 15 s, then signed in; at worst signed out at the next refresh                  |
| Sign-out while a stuck tab holds the lock (paused in a debugger, its script hung)                                                    | After `SIGN_OUT_LOCK_WAIT_MS` (15 s) the steps run without the lock, the logout included. A refresh in another tab may race it                                                                                                                                                                                | "Signing out…" up to 15 s longer, then `/login`                                                    |
| API down at start-up, with a cookie                                                                                                  | `503` → `'unavailable'` → full page with Retry; Retry calls `refreshSession()` again                                                                                                                                                                                                                          | "Can't reach Relay. Check your connection." and Retry                                              |
| API down at start-up, no cookie                                                                                                      | The refresh handler answers `401` without calling the API: the form shows; signing in then gets `503`                                                                                                                                                                                                         | The sign-in page; on submit, "Can't reach Relay. Check your connection."                           |
| API down mid-session                                                                                                                 | Refreshes give `'unavailable'`; still signed in; proactive retry every 15 s while the token is valid; requests fail as network errors. A request's `401` within 15 s of the last `'unavailable'` fails at once, without a refresh, so refetches can't spend the refresh budget                                | "Can't reach Relay. Check your connection." in each failing view, with Retry                       |
| `429` from the refresh handler (60 a minute per address; deployed, every user shares the Next server's address: M11)                 | `'unavailable'`, never signed out                                                                                                                                                                                                                                                                             | At start-up the "Can't reach Relay" page; mid-session the network copy                             |
| `429` on sign-in (10 a minute per address)                                                                                           | The `Retry-After` countdown; the button ignores presses until it ends (AUTH-04)                                                                                                                                                                                                                               | "Too many requests — try again in {N} s."                                                          |
| Register `201`, then the sign-in gets `429` or `503`                                                                                 | `/login?next=…`, email prefilled; nothing retried automatically (AUTH-09)                                                                                                                                                                                                                                     | "Your account is ready. Sign in to continue."                                                      |
| Register `429` (5 an hour; the block can last the hour, AD1)                                                                         | The wait in minutes; never retried automatically                                                                                                                                                                                                                                                              | "Too many requests — try again in 60 min."                                                         |
| Register gets no answer (the API hangs)                                                                                              | The request is aborted at `REFRESH_CLIENT_TIMEOUT_MS` (15 s): `TIMEOUT_ERROR`, a network-kind error. No sign-in follows, nothing is remembered                                                                                                                                                                | The toast "Can't reach Relay. Check your connection."; the button is enabled again                 |
| Register `201` after a session ended in this tab (`expired` or `signed-out-elsewhere`), then the sign-in fails                       | `emailRemembered` clears `endReason`                                                                                                                                                                                                                                                                          | Only "Your account is ready. Sign in to continue."                                                 |
| No `navigator.locks` (dev over a LAN address)                                                                                        | The per-tab queue and one `console.warn`; cross-tab races (rows above) possible. Within a tab, a sign-out waits for the in-flight refresh and a refresh waits for the sign-out, as under the lock. A deployed dashboard is HTTPS, so it always has locks                                                      | Usually nothing                                                                                    |
| No `BroadcastChannel`                                                                                                                | Other tabs learn at their next refresh (`401` → `'signed-out'`), up to their token's life; they keep their data meanwhile                                                                                                                                                                                     | Later, in those tabs: "Your session has ended. Please sign in again."                              |
| The role changes in the database                                                                                                     | The next refresh's token carries it (the API re-reads the account); the viewer's role is updated and the navigation re-filtered. Until then the API, too, goes by the role in the current access token: a demoted user keeps admin access and a promoted one gets `403 FORBIDDEN`, for up to the token's life | Admin entries appear or disappear after the next refresh (within 15 minutes)                       |
| A refresh answers another user id than the viewer's (a different account signed in from a tab that missed the broadcast)             | Handled as a new sign-in: `resetApiState()`, socket re-created, viewer replaced                                                                                                                                                                                                                               | The new account's data only                                                                        |
| A new token whose user can't be read arrives while a viewer is shown                                                                 | `resetApiState()` all the same: the token may be another account's. The viewer stays until a token names one                                                                                                                                                                                                  | Views load their data again                                                                        |
| A token for the viewer shown follows one whose user couldn't be read                                                                 | `resetApiState()` again: the viewer was kept, so its id can't tell whose data the unreadable token fetched. The token after that keeps the cache                                                                                                                                                              | Views load their data again                                                                        |
| The account is deleted                                                                                                               | The next refresh gets `401 INVALID_CREDENTIALS` → `'signed-out'`                                                                                                                                                                                                                                              | "Your session has ended. Please sign in again."                                                    |
| Several requests in one tab get `401 UNAUTHORIZED` together                                                                          | One refresh. A `401` that arrives while it is in flight shares it; one that arrives after it settled went out with the old token, so it is resent with the current one without a refresh ([§5](#5-a-request-meets-a-401) step 2). Each request is resent once                                                 | Nothing                                                                                            |
| The resent request gets `401 UNAUTHORIZED` again                                                                                     | No second refresh; that request fails with the API's error; still signed in                                                                                                                                                                                                                                   | That view's error state, with the copy C3 gives `UNAUTHORIZED`                                     |
| A request meets `401` and the refresh, or one that settled meanwhile, brings another account's token                                 | Not resent: the session generation moved since it was sent, so it fails as `kind: 'aborted'` (no toast). The new token is kept and the cache reset as for any account change                                                                                                                                  | The new account's data only                                                                        |
| `401 INVALID_CREDENTIALS` on sign-in                                                                                                 | No refresh; the form shows its copy                                                                                                                                                                                                                                                                           | "Email or password is incorrect."                                                                  |
| Double click on Sign in                                                                                                              | The form ignores presses from the first click until the answer. If two requests still go, each mints a refresh token; the later `Set-Cookie` wins, the other expires or is revoked at the next sign-out                                                                                                       | One sign-in                                                                                        |
| React Strict Mode, or two gates mounted                                                                                              | One start-up refresh per tab (module guard and the shared promise)                                                                                                                                                                                                                                            | Nothing                                                                                            |
| A gate mounts after the token changed (Fast Refresh in dev)                                                                          | The new runtime adopts the held token when it starts and when the start-up answer settles, taking that moment as receipt, so its timer follows the newest token                                                                                                                                               | Nothing                                                                                            |
| A signed-in page is restored from the back/forward cache after a sign-out in another tab                                             | `pageshow` with `persisted` → the refresh runs at once: the cookie was cleared, so `401` → `'signed-out'` → `sessionEnded({ reason: 'expired' })`. With a live cookie the token is renewed                                                                                                                    | "Your session has ended. Please sign in again.", or nothing                                        |
| A modal is open when the session ends                                                                                                | `ModalRenderer` sits outside `SessionGate`, so the page's unmount leaves the modal. `CloseModalsOnSessionChange` closes every modal when the status becomes `signed-out`                                                                                                                                      | The modal closes; `/login`                                                                         |
| Another account's token arrives without a sign-out (a tab missed the broadcast)                                                      | The runtime resets the cache, as for any change of user; `RequireSession` keys the page by the viewer's id, so it mounts again with nothing of the last account's state; `CloseModalsOnSessionChange` closes every modal                                                                                      | The new account's page, no modal                                                                   |
| Products' per-tab record of sends when the session ends or another account's replaces it                                             | `ForgetProductBatchesOnSessionChange` clears every `relay.product-batches.*` key on a sign-out, here or in another tab, and when another account claims the tab. An expiry keeps them for the same account ([product-actions.md](product-actions.md#rules--invariants))                                       | Nothing                                                                                            |
| A hidden tab passes its refresh time                                                                                                 | The timer may fire late; on becoming visible the overdue refresh runs; a request before that meets `401` and refreshes                                                                                                                                                                                        | Nothing                                                                                            |
| The API's access-token lifetime is two minutes or less                                                                               | Refresh half the lifetime after receipt instead of 60 s before its end                                                                                                                                                                                                                                        | Nothing                                                                                            |
| The browser's clock is off from the API's, ahead or behind, by any amount                                                            | No effect: timers and "still valid" count the token's lifetime from its receipt on this clock, and never compare `exp` with it. One refresh per lifetime, as usual                                                                                                                                            | Nothing                                                                                            |
| A dead cookie (revoked or expired) on a dashboard URL                                                                                | The proxy lets it through; start-up gets `'signed-out'`; the handler cleared the cookie, so the next visit is redirected by the proxy                                                                                                                                                                         | The loader, then the sign-in page                                                                  |
| The cookie is gone while a tab is still signed in from memory (another tab's refresh got `401`, site cookies cleared)                | A click inside the app is a client navigation: its RSC fetch isn't a page load, so the proxy lets it through and `RequireSession` keeps the page. Requests work with the token in memory until the next refresh finds no cookie (`401` → `expired`). A reload is a page load, sent to `/login`                | The page; at the next refresh "Your session has ended. Please sign in again."                      |
| A tab signed in from memory, its cookie gone, comes back to `/login?next=…` (Back, Forward)                                          | `RedirectIfSignedIn` replaces to `next` at once, with no refresh; the router's fetch is no page load, so the proxy lets it through. Requests work with the token in memory until the next refresh finds no cookie (`401` → `expired`)                                                                         | The page; at the next refresh "Your session has ended. Please sign in again."                      |
| `next=//evil.com`, `next=/\evil.com`, `next=/%09/evil.com`, `next=https://evil.com`, `next=/api/session/logout`, `next=/.//evil.com` | `safeReturnPath` gives `/`                                                                                                                                                                                                                                                                                    | The overview after sign-in                                                                         |
| `Origin` missing or foreign on a handler                                                                                             | `403 FORBIDDEN`, no API call. The app's own pages never trigger it                                                                                                                                                                                                                                            | Sign-in: "Something went wrong. Reference: {requestId}"                                            |
| A production build served over plain HTTP on a host other than `localhost`                                                           | The `Secure` cookie is refused and Web Locks are missing: signed in until the next reload. No `Sec-Fetch-Mode` is sent, so the proxy goes by `Accept` and lets the router's fetch pass. Deployed means HTTPS ([`integration.md` §5](../relay/integration.md#5-deployment))                                    | The sign-in page after every reload                                                                |
| A production build (`npm run start`) opened in Safari at `http://localhost`                                                          | Safari refuses the `Secure` `__Host-relay_rt` cookie on plain HTTP even on `localhost`: signed in until the next reload. Check a production build in Chrome or Firefox, or over HTTPS                                                                                                                         | The sign-in page after every reload                                                                |
| The browser blocks cookies                                                                                                           | Sign-in works until the next reload; the refresh handler then finds no cookie                                                                                                                                                                                                                                 | The sign-in page after a reload                                                                    |
| Back button after sign-out                                                                                                           | `RequireSession` sends the user to `/login`; the API cache was reset, so no data of the old session shows                                                                                                                                                                                                     | The sign-in page                                                                                   |
| A refresh waiting for the lock while another tab signs out                                                                           | It runs after the cookie was cleared: `401` without an API call → `'signed-out'`. The broadcast and the lock grant are separate tasks, so either can land first, and the first reason stays: the broadcast first → `signed-out-elsewhere`; the refresh first → `expired`                                      | `/login`: no message, or "Your session has ended. Please sign in again.", whichever landed first   |
| Signed out on another device                                                                                                         | This browser's refresh token is revoked; its access token and socket work until the token expires; the next refresh gets `401`                                                                                                                                                                                | Within 15 minutes: "Your session has ended. Please sign in again."                                 |

## Security & privacy

- **Token storage.** The refresh token is in an `HttpOnly` cookie, so a script injected into the
  page can't read it, and the access token, which a script could use, dies with the tab within 15
  minutes. Review grep: no `localStorage`, `sessionStorage` or `credentials: 'include'` in session
  code. The one `sessionStorage` key in session code is the sign-out warning's
  ([§7](#7-sign-out-all-devices)): a kind string, never a token. Two other features keep data in
  the tab's `sessionStorage`, never a token: the Playground's kept request
  (`relay.test-job-intent.<type>`), and Products' per-tab record of sends
  (`relay.product-batches.*`: the account's SKUs, job ids, Idempotency-Keys and its user id),
  cleared on a sign-out or another account's session and kept across an expiry the same account
  signs back into ([product-actions.md](product-actions.md#rules--invariants)).
- **Cross-site requests.** `SameSite=Lax` keeps the cookie off cross-site `POST`s, and every handler
  refuses an `Origin` that isn't the app's own, a missing one included.
- **JWT decoding.** The handlers and the browser decode token payloads without verifying them: the
  tokens come straight from the API, which verifies every use. The decoded user is display data;
  every authorization decision is the API's.
- **Logging.** The handlers never log a request body (it holds the password), a token, a cookie or
  an email. Each error is logged on the Next server with `console.warn`, as its code and `requestId`
  only (an envelope's `message` and `details` are free text that can echo what was sent): every
  error envelope Relay answers a handler as `Relay auth error`, with Relay's own `requestId`, which
  finds the API's log line, also when the handler doesn't pass that error on (Refresh's `503` for a
  Relay `5xx`, a refused logout); every error a handler answers itself as `Session route error`,
  with the `requestId` it answered. No answer, a timeout or a body that isn't an envelope has no
  code: in Login and Refresh it shows only as the `503` it becomes; in Logout, which answers no
  error, it leaves no line. No `console.log` in session code.
- **Rate limits.** The API counts sign-in (10 a minute) and refresh (60 a minute) per address
  (`relay-api/src/auth/auth.controller.ts:31-32, 61-63`; tracker:
  `relay-api/src/common/rate-limit/rate-limit.ts:36-38`). Through the handlers that address is the
  Next server's, shared by every user once deployed (M11, U4); one start-up refresh per tab keeps
  the cost down. Register is called from the browser, so it counts each user's own address
  (`relay-api/src/auth/auth.controller.ts:44-46`). The `Origin` check stops only browsers. One
  anonymous client can spend that shared budget on purpose and lock every user out of sign-in and
  renewal; accepted while the dashboard runs locally (U3), closed by F10.4 (U4).
- **Sign out of all devices.** The API revokes every refresh token of the account
  (`relay-api/src/auth/auth.service.ts:96-98`, `relay-api/src/auth/token.service.ts:79-84`). Access
  tokens are checked by signature and expiry only (`relay-api/src/auth/guards/jwt-auth.guard.ts:41-53`),
  and a socket only at its handshake (`relay-api/src/events/events.gateway.ts:44-65`), so other
  devices keep working until their access token expires: the copy says so (DC15). This browser
  drops its token and socket itself.
- **Account discovery.** Sign-in shows one copy for an unknown email and a wrong password, as the API
  answers both with the same error (`relay-api/src/auth/auth.service.ts:22-36`). Register's `409`
  does reveal that an email is registered (`relay-api/src/auth/auth.service.ts:67-70`): that is the
  API's design, limited to 5 tries an hour per address (`relay-api/src/auth/auth.controller.ts:44-46`).
- **Open redirects.** Only paths `safeReturnPath` accepts are followed ([Return paths](#return-paths)).
- `rememberedEmail` lives in the store's memory only and is cleared by the next sign-in.

API facts this spec relies on, each opened in `relay-api` at `b6d0d8d` (`main`, 2026-12-11), the
commit the line numbers below point into:

- Login answers `{ user, accessToken, refreshToken }`, the user without its password hash
  (`relay-api/src/auth/auth.service.ts:38-49`): `id`, `email`, `role`, `createdAt`, `updatedAt`
  (`relay-api/prisma/schema.prisma:16-23`). Register answers the user and no tokens
  (`relay-api/src/auth/auth.service.ts:52-73`).
- Login and register bodies are strict `{ email, password }`, the password 8 or more characters, the
  email lower-cased by the schema (`relay-api/src/common/validation/email.ts`), so M6 is closed.
  Refresh takes a strict, non-empty `{ refreshToken }` (`relay-api/src/auth/auth.schema.ts`).
- Refresh spends the token atomically, so two refreshes with one token get one success and one
  `INVALID_REFRESH_TOKEN` (`relay-api/src/auth/token.service.ts:49-77`); it re-reads the account, so
  the new access token carries the current role, answers `INVALID_CREDENTIALS` when the account is
  gone (after the old token is spent), and returns no user (`relay-api/src/auth/auth.service.ts:75-94`).
- The refresh JWT carries `sub`, `jti` and `exp` (`relay-api/src/auth/token.service.ts:27-36`); the
  access token `sub`, `email`, `role`, `iat`, `exp` (`relay-api/src/auth/auth.types.ts:3-9`), with
  default lifetimes of 15 minutes and 30 days (`relay-api/src/config/env.schema.ts:102-103`).
- A missing, bad or expired access token is `401` with code `UNAUTHORIZED`
  (`relay-api/src/auth/guards/jwt-auth.guard.ts:32-34, 50-52`, mapped at
  `relay-api/src/common/filters/domain-exception.filter.ts:96-113`). The guard is global
  (`relay-api/src/app.module.ts:71-77`), so logout, which isn't `@Public`, needs one
  (`relay-api/src/auth/auth.controller.ts:75-82`).
- The user, role included, comes from the access token's payload, not the database
  (`relay-api/src/auth/guards/jwt-auth.guard.ts:41-49`), and the roles guard reads that role
  (`relay-api/src/auth/guards/roles.guard.ts:22-25`, run last: `relay-api/src/app.module.ts:88-93`).
- Every error is an envelope with a top-level `requestId`
  (`relay-api/src/common/filters/domain-exception.filter.ts:45-55`); a rate-limited answer carries
  `Retry-After` (`relay-api/node_modules/@nestjs/throttler/dist/throttler.guard.js:130`).
- No cookies: CORS is enabled without credentials (`relay-api/src/configure-app.ts:47-50`), and
  nothing under `src/` sets or reads one (the logger only redacts the header,
  `relay-api/src/common/logging/logger.params.ts:27`).

## Implementation

- **Pages:** [`docs/pages/login.md`](../pages/login.md) (F2.4), [`docs/pages/register.md`](../pages/register.md) (F2.5), [`docs/pages/overview.md`](../pages/overview.md)
  → App shell (F2.7: loader, "Can't reach Relay", the user menu), [`docs/pages/account.md`](../pages/account.md) (F7.4). Each links
  this spec from "For developers".
- **Code:**
  - `src/shared/types` — `AuthUser`, `SignedIn` (C1, F1.2); server-safe, so the handlers use them.
  - `src/shared/config/session-routes.ts` — `SESSION_ROUTES` (C2, F1.1, L12);
    `src/shared/config/realtime.ts` — `PROACTIVE_REFRESH_LEAD_MS`, `REFRESH_RETRY_MS` (C3, F1.1);
    `src/shared/config/session-timeouts.ts` — the handlers' `RELAY_AUTH_TIMEOUT_MS` (10 s) and the
    browser deadlines derived from it, `REFRESH_CLIENT_TIMEOUT_MS` (15 s, sign-in, refresh and
    register) and `SIGN_OUT_CLIENT_TIMEOUT_MS` (35 s); `SIGN_IN_LOCK_WAIT_MS` and
    `SIGN_OUT_LOCK_WAIT_MS` (15 s), the longest a sign-in or a sign-out waits for the lock.
  - `src/shared/api/session/**` — the token holder (and `getSessionGeneration`, which moves on when
    a token arrives while none is held), `refreshSession`, `withSessionLock`, the channel,
    `sessionEnded`, `endSessionHere` (clear the holder, then `sessionEnded`), `RefreshResult` (C7,
    F1.2, F1.7); `src/shared/api/base-query.ts` — Bearer and
    re-auth (C4, F1.7).
  - `src/shared/lib/{url,jwt,validation}` — `safeReturnPath`, `withReturnPath`, `withSafeReturnPath`,
    `decodeJwtPayload`, `emailSchema`, `passwordSchema` (C9, F1.2); `jwt/claims.ts` — `authUserFromToken` (`{ id: sub, email, role }`,
    or `null` when a claim is missing or the role isn't `USER` or `ADMIN`) and `readNumericClaim`,
    used by the browser's runtime and the refresh handler alike; `auth/signed-in.ts` — `readSignedIn`,
    the one reader of a `{ accessToken, user }` body (the role checked with `isAuthRole`, the user
    kept as sent), used by `refreshSession`, the sign-in client and the login handler.
  - `src/entities/session` — the slice (F1.5); `api/session.ts` (`register`),
    `api/session-route-client.ts` (`requestSignIn`, `requestSignOut`),
    `model/use-{sign-in,register,end-session}.ts` (`useSignIn`, `useRegister`, `useEndSession`)
    (F2.2); `model/credentials.ts`: `credentialsSchema`, the one email-and-password shape behind
    both forms and both requests, and `credentialsFailureMessage`, the failures both forms show
    alike (a `429` wait, `VALIDATION_FAILED` under the fields).
  - `src/features/session-server` — the handlers' logic (F2.1, ADR 0002);
    `app/api/session/{login,refresh,logout}/route.ts`; `proxy.ts` at the repo root.
  - `src/app/providers/{session-gate,require-session}.tsx` and
    `src/app/providers/session/**` — start-up, timers, the channel listener, the guards (F2.3);
    `src/entities/session/model/startup-settled.ts` — whether the start-up refresh has answered,
    which the gate provides; `src/widgets/auth-shell/ui/redirect-if-signed-in.tsx` — the guard of
    `/login` and `/register`.
  - `src/features/{sign-in,register,sign-out}` — the forms, the sign-out controls (`SignOutButton`,
    `useSignOut`, one sign-out per tab) and `IncompleteSignOutNotice`, which `/login` and the app
    shell render; the first to mount shows this tab's pending warning, once (F2.4–F2.6).
- **API:** `POST /auth/register` from the browser; `POST /auth/login`, `/auth/refresh`, `/auth/logout`
  from the handlers only ([`api.md` §2](../relay/api.md#2-sessions)). No `Idempotency-Key`. Retries:
  the re-auth resend only ([§5](#5-a-request-meets-a-401)).

### Route handlers and proxy

Built by F2.1. This is the app's own HTTP API; the tables in
[The route handlers](#the-route-handlers) are its contract, and the list below adds only what they
leave open.

**Files.**

| File                                              | Holds                                                                                                                                                                                                                                                 |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/api/session/{login,refresh,logout}/route.ts` | One line each: `export { handleLogin as POST } from '@/features/session-server'` (and `handleRefresh`, `handleLogout`)                                                                                                                                |
| `proxy.ts` (repo root)                            | `export function proxy(request: NextRequest)`, which returns `handleProxy(request)`, and the inline literal `export const config = { matcher }` of [§9](#9-guarding-routes)                                                                           |
| `src/features/session-server/index.ts`            | The public API: `handleLogin`, `handleRefresh`, `handleLogout`, `handleProxy`, each `(request: NextRequest) => NextResponse` (the first three async)                                                                                                  |
| `src/features/session-server/model/handle-*.ts`   | The four functions above                                                                                                                                                                                                                              |
| `src/features/session-server/api/relay-auth.ts`   | `relayLogin`, `relayRefresh`, `relayLogout`: `fetch` to `NEXT_PUBLIC_API_URL` + `API_ROUTES.AUTH.*`, aborted by `AbortSignal.timeout(10 s)`; each answers `success`, `failure` (an API error envelope, its status and `Retry-After`) or `unavailable` |
| `src/features/session-server/lib/*.ts`            | The cookie (`readRefreshCookie`, `setRefreshCookie`, `clearRefreshCookie`), `readBodyText`, `isSameOrigin`, the response builders and `logSessionError` (the refresh handler reads its user with `authUserFromToken` from `@/shared/lib`)             |
| `src/features/session-server/config/*.ts`         | `REFRESH_COOKIE_NAME` (`relay_rt`), `SECURE_REFRESH_COOKIE_NAME` (`__Host-relay_rt`), `LOGIN_BODY_MAX_BYTES` (60 000). `RELAY_AUTH_TIMEOUT_MS` (10 000) is in `@/shared/config`, beside the browser deadlines that must outlast it                    |

**Where the build differs from the tables above** (both from the F2.1 security review):

- **The cookie is `__Host-relay_rt` in production**, with the `Secure`, `Path=/` and no `Domain` the
  prefix requires. Browsers refuse a `__Host-` cookie that names a `Domain`, so a host on a sibling
  subdomain can't plant one; a plain `relay_rt` it plants with `Domain=<parent>` would otherwise win,
  since Next keeps the last of two cookies with one name. In production the handlers and the proxy
  ignore a plain `relay_rt` (it counts as no cookie). Outside production the name stays `relay_rt`,
  as `Secure` does: Safari refuses `Secure` cookies on `http://localhost`.
- **Login reads at most 60 000 bytes** of body, the API's own limit, counting bytes as they arrive,
  so a chunked body with no `Content-Length` is cut off too. A larger body → `413
PAYLOAD_TOO_LARGE`, no API call, cookie untouched. Next sets no body limit on route handlers, and
  the proxy doesn't run on `/api/*`.

**What the tables leave open, as built:**

- **A Relay envelope**, for "not an envelope": an error answer counts only with `success: false`, a
  non-empty string `error.code`, a string `error.message` and a string `requestId`; a `2xx` only with
  `success: true`. Anything else, an empty or non-JSON body included, is "not an envelope".
- **Passed through** means the API's status and its parsed envelope as JSON, plus its `Retry-After`
  when it sent one. No other API header is copied: the body already carries `requestId`.
- **Every handler answer** carries `Cache-Control: no-store`.
- **API calls** send `Content-Type: application/json` only with a body (login, refresh); logout has
  none. They never send a cookie.
- **Login.** A body that isn't a JSON object (an array, a string, `null`, an empty body) is
  `400 BAD_REQUEST` too. A `200` counts as "without the tokens" unless it holds non-empty
  `accessToken` and `refreshToken` and a `user` with non-empty `id` and `email`, a role of `USER`
  or `ADMIN` and, when present, a non-empty `createdAt` (`readSignedIn`, the browser's own reader);
  the `user` is then answered as sent (`createdAt` and `updatedAt` included).
- **Refresh.** An empty cookie counts as absent. The `401` without an API call writes no
  `Set-Cookie`: clearing a cookie the request didn't carry could erase one another tab's sign-in has
  just set. A `200` without a `refreshToken` stores nothing and answers `503`; a `200` whose
  `accessToken` is missing, isn't a JWT, or lacks `sub`, `email` or a known role stores the new
  cookie and answers `503`.
- **Logout.** Besides a missing `Authorization`, only an API `401` on the forwarded token leads to
  the refresh-and-retry. The API's `204` (as built, any `2xx` with an empty body or a
  `success: true` envelope) goes straight to "clear, `204`"; any other answer
  (`403 API_KEY_NOT_ALLOWED`, `429`, `5xx`, not an envelope, none) to "clear,
  `200 { revoked: false }`", and so does an unexpected error in the API calls. The API answers its
  logout only after it revoked every token (`relay-api/src/auth/auth.controller.ts:75-82`), so that
  answer is the only proof of revocation.
- **The cookie's `Max-Age`** is left out when `exp` is unreadable **or** already past by the Next
  server's clock (a clock far ahead of the API's): `Max-Age=0` would delete the cookie the API just
  issued.
- **The `Origin` check** (`lib/same-origin.ts`) trusts `Sec-Fetch-Site` first: the browser
  computes it from both origins, scheme and port included, a script can't set it, and no proxy
  rewrites it. Only browsers that don't send it (Safari before 16.4, Firefox before 90) fall back to
  comparing the `Origin`'s host with the first `X-Forwarded-Host` value, else `Host`, as Next's own
  Server Actions check does. `request.nextUrl.origin` won't do: Next builds it from the address the
  server listens on (`localhost`, `0.0.0.0`), so a LAN address, a container or any proxied host
  would get `403`. A cross-site page can't set either header: the browser writes `Host`, and a custom
  header like `X-Forwarded-Host` makes a cross-origin `fetch` send a preflight these handlers never
  allow. The fallback ignores the scheme, so in those old browsers an `http://` page on the
  dashboard's own host passes: deployed, the dashboard sends HSTS (`next.config.ts`, on requests
  its proxy marks `X-Forwarded-Proto: https`). DNS rebinding passes too
  and gains nothing: the cookie is host-only, so a rebound host never carries it. Opened at
  `127.0.0.1` the handlers pass, but the API's CORS allows only `http://localhost:3001`. Never ship
  `Referrer-Policy: no-referrer`: browsers then send `Origin: null` on same-origin `POST`s.
- **The proxy** treats an empty cookie as absent, builds `next` with `withReturnPath`
  (`/jobs?status=FAILED` → `/login?next=%2Fjobs%3Fstatus%3DFAILED`), and redirects `/` too
  (`next=%2F`). With the cookie, or on a request that isn't a page load, it answers
  `NextResponse.next()` and writes nothing. Next strips the router's own headers (`RSC`,
  `Next-Router-Prefetch`) from the request the proxy sees, so `Sec-Fetch-Mode`, which the browser
  sets, is what tells a page load from the router's fetch; where the browser sends none, `Accept`
  does, which Next passes on: a page load asks for `text/html`, the router's fetch for `*/*`.

**Tests** (`// @vitest-environment node`, a real `NextRequest`, MSW at `NEXT_PUBLIC_API_URL`), beside
each handler in `src/features/session-server/model/`:

- `lib/same-origin.test.ts` — a request built on `http://localhost:3001`, as Next builds it, passes
  with its own `Origin` from `localhost`, a LAN address, `127.0.0.1`, a proxy that keeps `Host` and
  one that sends `X-Forwarded-Host`; a missing, foreign, API, `null` or sibling-subdomain `Origin`,
  a later `X-Forwarded-Host` value and an upstream `Host` beside `X-Forwarded-Host` are refused;
  `Sec-Fetch-Site` decides when sent (`same-origin` passes behind a `Host`-rewriting proxy;
  `same-site`, `cross-site`, `none` and an `http://` page on the same host are refused).
- `handle-login.test.ts` — the `200` body without the refresh token; every cookie attribute, `Secure`
  and the name `__Host-relay_rt` with no `Domain` under `NODE_ENV=production`, no `Max-Age` without
  a readable `exp`; only `email` and `password` reach the API; `401`, `429` (with `Retry-After`) and
  `400` (with `details`) pass through; a missing, foreign, API or `null` `Origin` → `403` with no API
  call; a non-object body → `400` with no API call; a 60 001-byte body and an endless chunked body →
  `413` with no API call, the stream cancelled; a 60 000-byte body is read; no answer, HTML `502`, a
  `200` without tokens or with an unknown role, a bare `200` → `503`; a stalled API is aborted at
  10 s → `503`. Logging: a refused sign-in logs Relay's code and `requestId`, a `503` its own, and
  neither holds the email or password; a sign-in logs nothing.
- `handle-refresh.test.ts` — the `200` body with the user decoded from the token and the new cookie;
  the API gets `{ refreshToken }` from the cookie; no or empty cookie → `401 INVALID_REFRESH_TOKEN`,
  no call, no `Set-Cookie`; a bad `Origin` → `403`, no call; API `401` of three codes → `401`, cookie
  cleared with every attribute (`Secure` and `__Host-relay_rt` in production); `429` → passed
  through, cookie kept; `500`, `503`, `400`, no answer, HTML, a `200` without a refresh token, a
  timeout → `503`, cookie kept; an undecodable access token → new cookie stored, `503`. In
  production: the token read from and stored in `__Host-relay_rt`; a planted plain `relay_rt` beside
  it never reaches the API; a plain `relay_rt` alone → `401`, no call. Logging: an API `500` logs
  Relay's code and `requestId`, then the `503`'s, and no token; the no-cookie `401` is logged; a
  renewal logs nothing.
- `handle-logout.test.ts` — `Authorization` forwarded, `204`, cookie cleared; an expired token →
  refresh with the cookie, logout with the new token, `204`, the minted refresh token never set; no
  `Authorization` → the same; in production the retry reads and clears `__Host-relay_rt`. Each of
  these clears the cookie and answers `200 { revoked: false }`: an expired token and no cookie →
  no refresh; no `Authorization` and no cookie → no API call; a refused, rate-limited, `503`,
  unanswered or token-less refresh → one logout only; the retried logout answering `401`, `429`,
  `503` or nothing; the first logout unanswered, `500`, `503`, HTML, `403` or `429` → no refresh;
  the first logout stalled past 10 s; in production, `__Host-relay_rt` cleared. A bad `Origin` →
  `403`, no call, cookie untouched. Logging: a refused logout logs Relay's code and `requestId`,
  never the access token or the cookie; a logout that succeeds logs nothing.
- `handle-proxy.test.ts` — no cookie → `307` to the encoded `next`, `/` included; an empty cookie
  counts as none; a cookie → passes, nothing written; no cookie with `Sec-Fetch-Mode` `cors`,
  `no-cors` or `same-origin` → passes, nothing written; no cookie with `navigate`, or with no
  `Sec-Fetch-Mode` and an `Accept` that includes `text/html` → `307`; no cookie, no
  `Sec-Fetch-Mode` and `Accept: */*` or none → passes; in production a plain `relay_rt` → `307`,
  `__Host-relay_rt` → passes; the root `proxy` delegates; the matcher
  (`unstable_doesMiddlewareMatch` on the root `config`) runs on `/`, `/jobs`, a query, a job page,
  `/settings/api-keys`, `/login-help`, `/registered`, and skips `/login`, `/login/`, `/register`,
  `/opengraph-image` (its query too), `/api/*`, `/_next/*`, `/samples/*` and `/favicon.ico`.

### Gate and guards

Built by F2.3, in `src/app/providers/`:

| File                                           | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `session-gate.tsx`                             | `SessionGate`: `PageLoading` until the start-up refresh settles (and during a Retry), the "Can't reach Relay" page on `unavailable`, otherwise `children`. With `passThrough` (`app-provider.tsx` sets it on `/login` and `/register`), `children` from the first render, the server's included, except on `unavailable`. Its children read `useStartupSettled()`: `true` once the start-up refresh has settled, `false` before and during a Retry. Private to `app-provider.tsx` |
| `session/use-session-runtime.ts`               | Starts the runtime on mount, stops it on unmount; settles the start-up answer into the slice; `retry` for the Retry button                                                                                                                                                                                                                                                                                                                                                        |
| `session/startup-refresh.ts`                   | The module-level start-up guard: `refreshOnStartup()` returns the tab's one start-up promise, its answer kept without the token; `retryStartupRefresh()` replaces it                                                                                                                                                                                                                                                                                                              |
| `session/session-runtime.ts`                   | `startSessionRuntime(store)`: holder subscriber, proactive timer, `visibilitychange`, `pageshow`, channel listener and the reaction to every move to `signed-out`. Plain TypeScript, no React                                                                                                                                                                                                                                                                                     |
| `session/proactive-refresh-delay.ts`           | `max(lifetime − PROACTIVE_REFRESH_LEAD_MS, lifetime / 2)`, capped at 2³¹ − 1 ms (a longer `setTimeout` fires at once, which would refresh in a loop)                                                                                                                                                                                                                                                                                                                              |
| `session/startup-unavailable.tsx`              | The full page: `ErrorState` with the H1 "Can't reach Relay", `NETWORK_ERROR_MESSAGE` and **Retry**; sets the tab's title; focuses Retry when it returns after one                                                                                                                                                                                                                                                                                                                 |
| `require-session.tsx`                          | `RequireSession`: `children` only when `signed-in`; on `signed-out`, `router.replace(withReturnPath('/login', pathname + search))`, read from `window.location` at that moment                                                                                                                                                                                                                                                                                                    |
| `redirect-if-signed-in.tsx`                    | Now in `src/widgets/auth-shell/ui/`. `RedirectIfSignedIn`: the loader in the form's place until the start-up refresh has settled; then `children` when `signed-out`, and on `signed-in` `router.replace(safeReturnPath(next))` at once, with no refresh, `next` read with nuqs. `AuthShell` wraps every sign-in page's content in it                                                                                                                                              |
| `close-modals-on-session-change.tsx`           | `CloseModalsOnSessionChange`: inside `ModalProvider`, calls `closeAllModals()` when the status becomes `signed-out` or the viewer's id changes. Private to `app-provider.tsx`                                                                                                                                                                                                                                                                                                     |
| `forget-product-batches-on-session-change.tsx` | `ForgetProductBatchesOnSessionChange`: claims Products' per-tab record of sends for the signed-in viewer (another account's record is cleared), clears it on a sign-out, keeps it across an expiry. Private to `app-provider.tsx`                                                                                                                                                                                                                                                 |

**No session-dependent content on the server.** On a dashboard route `SessionGate` renders
`PageLoading` during SSR and static prerendering, and on the client until the start-up refresh has
settled: its phase starts as `pending` and only the start-up answer moves it on, in an effect,
which never runs on the server. On `/login` and `/register` it renders its children from the
start, so their HTML holds `AuthShell`'s logo, title and panel, which are the same for everyone;
`RedirectIfSignedIn` keeps the loader in the form's place until the answer, from a `<Suspense>`
fallback in the built HTML (it reads `next`, which a static page can't know) and then from its own
check on the client, so no form shows that could be sent before the session is known.
_Why: the session exists only in this tab's memory (the access token) and an `HttpOnly` cookie
that only the refresh handler may spend. The server can't refresh without spending the cookie the
browser is about to use (SESSION-15), so whatever it rendered below the gate would be a guess: the
dashboard flashed to a signed-out visitor, or the sign-in form to a signed-in one. Rendering
nothing below the gate on the server also keeps every nuqs and `useSearchParams` reader under it out
of static prerendering, which would otherwise fail `next build` without a `<Suspense>` boundary
(`docs/STRUCTURE.md` → Next.js integration)._ `RequireSession` relies on it: it renders below the
gate, so it never runs on the server either; `RedirectIfSignedIn`, which does, sits inside
`<Suspense>` and waits for `useStartupSettled()`, never for the status alone, which a token or a
broadcast can set before the start-up answer.

**Start-up.** The gate's effect calls `refreshOnStartup()`. The promise lives at module scope, so
Strict Mode's second mount, or any later gate in the tab, gets the same one and sends nothing; the
first mount's runtime is stopped and its answer ignored (R4). The answer settles as §3 says:
`unavailable` → `startupUnavailable`; `'signed-out'` → `signedOut` while the status is still
`unknown` or `unavailable` (a broadcast that landed first keeps its reason); a session → the holder
subscriber has already signed in (below). Whatever the answer, the runtime then adopts the token the
holder has at that moment, as it does when it starts, and takes that moment as receipt: a gate
mounted after the token changed (Fast Refresh in dev) times its refresh from the newest token, not
the start-up one. If a token is held and the runtime still couldn't sign in from it (its user can't
be read), the answer's `user` signs in. The guard keeps that answer without the access token
(`'signed-out'`, `'unavailable'` or `{ user }`): the token lives in the holder only. **Retry** shows
the loader and calls `retryStartupRefresh()`, which calls `refreshSession()` again.

**The runtime** (`startSessionRuntime`), one per mounted gate:

- **When it starts**, the runtime adopts the token the holder already has, as if it had just
  arrived.
- **Every new token** in the holder (`subscribeAccessToken`, from any caller): decode the viewer; if
  the slice holds a viewer and the token names another `id`, no readable user at all, or follows a
  token that named none, `api.util.resetApiState()` first: a token that can't be attributed may be
  another account's, and so may what was fetched with it (the viewer stays in the slice past such a
  token, so its `id` can't tell). Then,
  when the token names a user, `signedIn`, which keeps `createdAt` for the same `id`. Then
  `received = Date.now()`, `validUntil = received + lifetime`, and the timer is set to `proactiveRefreshDelay(lifetime)`,
  replacing any earlier one. A token without `iat` or `exp` gets no timer (the next `401`
  refreshes). A cleared holder cancels the timer and forgets that the last token named no user:
  every cleared token comes with a move to `signed-out`, which resets the cache.
- **The timer fires** → `refreshSession()`. A session → nothing more: its token reaches the
  subscriber, which sets the next timer. `'signed-out'` → `clearAccessToken()`,
  `sessionEnded({ reason: 'expired' })`. `'unavailable'` → another try after `REFRESH_RETRY_MS`
  while `now + REFRESH_RETRY_MS < validUntil`; after that, the next request's `401` refreshes.
- **`visibilitychange` to visible** with the timer's moment passed → the refresh runs at once.
- **`pageshow` with `persisted`** (a page restored from the back/forward cache) while `signed-in` →
  the refresh runs at once, as for `visibilitychange`. The listener goes when the runtime stops.
- **A `signed-out` broadcast** → `clearAccessToken()`,
  `sessionEnded({ reason: 'signed-out-elsewhere' })`.
- **Any move to `signed-out`**, whoever dispatched it (the base query, the socket, this runtime,
  `useEndSession`): a store subscriber clears the holder and dispatches `api.util.resetApiState()`.
  It runs right after the dispatch, before React re-renders, so no screen renders with the old cache.

`useEndSession` neither navigates nor disconnects the socket: `RequireSession` sends the user to
`/login` when the status changes (F2.6 also navigates), and the realtime provider follows the status.
It resolves `{ cookieCleared, revoked }` for the warning shown on `/login` or in the app shell
after this tab's sign-out ([§7](#7-sign-out-all-devices)), and sends nothing when another tab's
sign-out already ended this one.

**Modals.** `ModalRenderer` sits outside `SessionGate`, so a page that unmounts when the session ends
or changes account would leave its modals open. `CloseModalsOnSessionChange`, inside `ModalProvider`,
closes them all when the status becomes `signed-out` or the viewer's id changes. `RequireSession`
keys its children by the viewer's id, so a dashboard page never carries one account's state into
another's. `ForgetProductBatchesOnSessionChange`, beside it, does the same for Products' per-tab
record of sends, which outlives the page: cleared on a sign-out or another account's claim, kept
across an expiry.

**Tests** (`src/app/providers/*.test.tsx`, `session/*.test.ts`): the loader while the refresh is
pending; a session → the page, signed in as the token's user; `401` → signed out with no reason;
`503` → "Can't reach Relay" with Retry, Retry → a second request, and a session, a `401` or another
`503`; Strict Mode at the root → one request; a second gate after the first settled → no request;
`renderToString` → the loader only and no request; a broadcast → token dropped,
`signed-out-elsewhere`, cache reset; another message ignored; a role change keeps `createdAt` and the
cache; another user id resets the cache, and so does a token whose user can't be read, and the
next token after it even for the same viewer, but not the one after that; a page
restored from the back/forward cache → one refresh at once, `401` → `expired` and the cache reset,
nothing without `persisted`, when signed out or after the gate unmounted; with fake timers: the
refresh exactly `lifetime − 60 s` after receipt, three in a row with the browser clock 20 minutes
ahead of the API (one per lifetime), the half-life floor, `401` → `expired` and the cache reset,
`503` → retries at 15 s steps until the token's end, an overdue refresh on `visibilitychange`, none
after the session ended, a gate mounted after the token changed refreshes that token
`lifetime − 60 s` after it mounted; the start-up guard sends one request and keeps the user without
the token, after a retry too; a modal open under `RequireSession` closes when the session ends;
`RequireSession`'s encoded `next`, also after the start-up refresh answers `401`;
`RedirectIfSignedIn` to a safe `next` at once with no refresh, to `/` for unsafe ones, and after a
sign-in on the page; nothing but the loader and no redirect before the start-up answer, whatever
the status, then the form for `signed-out` or the redirect for `signed-in`. With `passThrough`:
the page at once, told the answer isn't in until it is, the "Can't reach Relay" page on `503`, the
page again during a Retry, and `renderToString` → the page, no loader and no request;
`AppProvider` passes `/login` and `/register` through and no other address; every route page the
gate passes through (`app/pass-through-pages.test.tsx`) shows the loader and no form, input or
button before the start-up answer; `AuthShell` on the server → the title, the statement and the
facts, with the loader in place of the page.

## Open questions

- Once deployed (U3, F10.4): the reverse proxy must keep `Host` or send `X-Forwarded-Host`, or
  browsers without `Sec-Fetch-Site` get `403`; and it must send `X-Forwarded-Proto: https`, the
  only sign of HTTPS the dashboard sends HSTS on, or in those browsers an `http://` page on its host
  passes the `Origin` check.
