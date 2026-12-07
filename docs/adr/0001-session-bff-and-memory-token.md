# 0001 · Session route handlers own the refresh cookie; the access token stays in memory

- **Status:** accepted
- **Date:** 2026-12-04
- **Decided by:** the lead (plan decisions L1, L5–L9, L12), from `docs/relay/integration.md` §1
- **Spec:** [`docs/specs/session.md`](../specs/session.md)

## Context

The Relay API signs users in with two JWTs and no cookies:

- `POST /auth/login` returns `{ user, accessToken, refreshToken }` in the JSON body
  (`relay-api/src/auth/auth.service.ts:38-49`). The API never sets or reads a cookie, and its CORS
  doesn't allow credentials (`relay-api/src/configure-app.ts:47-50`; `docs/relay/api.md:52-56`).
- The access token lasts 15 minutes and the refresh token 30 days by default
  (`relay-api/src/config/env.schema.ts:101-102`).
- A refresh token works **once**: refresh spends it atomically and returns a new pair, so two
  refreshes with the same token get one success and one `401 INVALID_REFRESH_TOKEN`
  (`relay-api/src/auth/token.service.ts:49-77`). Refresh returns no user, and there is no
  `/auth/me` (`relay-api/src/auth/auth.service.ts:75-94`).
- Logout revokes every refresh token of the account (`relay-api/src/auth/token.service.ts:79-84`),
  but an access token stays valid until it expires: the API checks only its signature and expiry,
  and takes the user and role from its payload (`relay-api/src/auth/guards/jwt-auth.guard.ts:41-53`).

The dashboard is a client-rendered app: data is fetched in the browser with RTK Query (X-DATA-01).
It must survive a reload without a new sign-in, work in several tabs at once, and never leave a
token that outlives the tab where a script on the page can read it (SESSION-01). Adding a
dependency is a user decision (the hotspot table freezes `package.json`).

## Decision

1. **Three Next route handlers** under `/app/api/session/` — `login`, `refresh`, `logout` — are the
   only code that sees the refresh token. They call the API server-to-server and keep the token in
   an `HttpOnly`, `SameSite=Lax`, `Path=/` cookie, `relay_rt` (`__Host-relay_rt` and `Secure` in
   production). They answer success as a bare `{ accessToken, user }` and every error as a Relay
   envelope, so one error parser serves both (L6, DC11). They refuse any request whose `Origin`
   isn't the app's own.
2. **The access token lives in memory**, in a token holder in `@/shared/api`: never in storage, the
   Redux store, a URL or a log. Every other call goes from the browser straight to the API with
   `Authorization: Bearer`; the handlers proxy nothing else.
3. **One refresh at a time across tabs:** every refresh runs inside the `relay-refresh` Web Lock,
   and within a tab callers share one in-flight promise. Logout runs inside the same lock (L7).
   Without `navigator.locks` (an insecure context), a per-tab promise and a console warning (L9),
   and logout and refresh still wait for each other within the tab.
4. **Cross-tab sign-out:** the tab that signs out posts `signed-out` on
   `BroadcastChannel('relay-auth')`. The optional token broadcast is not built (L8).
5. **One start-up refresh per tab** decides signed in, signed out or "Can't reach Relay";
   `proxy.ts` only redirects to `/login` when the cookie is absent and never calls the API (L5).
6. The handlers' code lives in a server-only slice ([ADR 0002](0002-server-only-session-slice.md)).

## Alternatives considered

- **Both tokens in `localStorage` or `sessionStorage`.** The simplest, and survives a reload. Any
  script injected into the page could read a 30-day refresh token. Rejected (SESSION-01).
- **Both tokens in memory only.** Nothing for a script to steal after the tab closes, but every
  reload and every new tab means signing in again. Rejected: the dashboard is opened in several
  tabs all day.
- **A cookie the browser's JavaScript sets.** A cookie readable by script has the same exposure as
  `localStorage`, and only a server can set an `HttpOnly` one.
- **Proxy every API call through Next**, with the access token kept server-side too (a full
  backend-for-frontend, or a rewrite). The socket and the browser-to-S3 upload can't go through it
  (`docs/relay/integration.md:307-308`); every request would take two hops; and the per-address
  limit on register would then count every user against the Next server's address. Server-side
  fetching of Relay data is out of scope.
- **An auth library** (Auth.js, iron-session and the like). A new dependency, so a user decision;
  Auth.js centres on its own session and OAuth providers, and the single-use rotation across tabs
  would still be written by hand.
- **Ask the API to set the cookie itself.** `relay-api` isn't this repo's to change, and its CORS
  disallows credentials.
- **Broadcast each new access token to the other tabs** (SESSION-09's optional half). Fewer
  refreshes, but a token posted to every same-origin context, and every tab refreshes under the lock
  anyway. Not built (L8).

## Consequences

- A script on the page never sees a token that outlives the tab, and a reload keeps the session.
- Every page load costs one refresh per tab, since the access token exists only in memory.
- The API limits sign-in (10 a minute) and refresh (60 a minute) per address
  (`relay-api/src/auth/auth.controller.ts:31-32, 57-59`). Through the handlers that address is the
  Next server's: once deployed, every user shares those limits until the API trusts the
  dashboard's forwarded address (M11, U4). A handler's `429` or `503` therefore means "try again
  shortly", never "signed out".
- A deployed dashboard must be served over HTTPS: Web Locks and the `Secure` cookie need a secure
  context. The L9 fallback (dev over a LAN address) can let two tabs race for one token.
- `createdAt` is known only after a fresh sign-in; after a reload the user is decoded from the
  access token (M7). A role changed in the database reaches the dashboard, and the API's own
  checks, only with the next refresh, since both read it from the access token.
- "Sign out (all devices)" ends every refresh token, but other devices keep a working access token
  and socket until it expires, up to 15 minutes: the copy says so (DC15).
- A refresh answer lost after the API spent the old token ends that session (SESSION-20); the
  handlers' 10 s timeout keeps a hung API from holding the lock for every tab.
- The app gains a small server surface — three handlers and `proxy.ts` — with its own `Origin`
  check and tests in a Node environment.
