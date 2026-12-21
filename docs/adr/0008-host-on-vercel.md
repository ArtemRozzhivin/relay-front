# 0008 · The dashboard is hosted on Vercel

- **Status:** accepted
- **Date:** 2026-12-16
- **Decided by:** the developer (U3)

## Context

The API runs on one EC2 server in Frankfurt (`eu-central-1`), behind Caddy over HTTPS, at
`https://relay-jobs.duckdns.org` ([integration.md §5](../relay/integration.md#5-deployment)). The
dashboard isn't a static site: the session route handlers (`app/api/session/*`,
[ADR 0001](0001-session-bff-and-memory-token.md)) hold the refresh cookie and call the API from the
server, and `proxy.ts` runs on every request. It must be served over HTTPS (the `Secure` cookie,
Web Locks), and the `NEXT_PUBLIC_*` values are built into the bundle.

## Decision

- Vercel builds the dashboard from this GitHub repository and serves it at
  `https://relay-front.vercel.app`. A push to `main` deploys to production; every pull request gets
  a preview build.
- Vercel holds one environment variable, `NEXT_PUBLIC_API_URL=https://relay-jobs.duckdns.org`, for
  Production and Preview: the build stops without it. `NEXT_PUBLIC_TEST_JOB_TYPES` stays unset, so
  the Playground is off.
- The functions run in Frankfurt (`fra1`), next to the API: every page load renews the session
  through them, and Vercel's default region is Washington, D.C. (`iad1`). The region is a project
  setting, since Next 16 deprecates the `preferredRegion` route option.
- relay-api's server names the dashboard in its `deploy/.env`:
  `CORS_ORIGINS=https://relay-front.vercel.app` and
  `BILLING_RETURN_URL=https://relay-front.vercel.app/settings/billing`. The prod bucket's CORS rule
  must allow the same origin.
- Nothing in the app is specific to Vercel. Its proxy sends `X-Forwarded-Proto: https` and
  `X-Forwarded-Host`, which the app already reads: HSTS is sent
  (`src/shared/config/security-headers.ts`), and the session handlers' `Origin` check compares with
  the public host (`src/features/session-server/lib/same-origin.ts`). Both were checked on the live
  site on 2026-12-16.
  - _Note, 2026-12-21:_ link previews read one of Vercel's system variables,
    `VERCEL_PROJECT_PRODUCTION_URL`, as the root layout's `metadataBase`, so canonical links and
    the preview image are absolute on Vercel, previews included (they point at production). On
    another host the variable is absent: canonical links stay relative and Next resolves the image
    against `localhost` with a build warning, until that host sets the same variable.

## Alternatives considered

- **The API's own server, behind its Caddy.** The session handlers would reach the API over the
  local network, and Caddy could pass each user's address on, which fixes the shared limits below.
  But the `t4g.small` already runs the API, the worker, Postgres and Redis, a Next server would
  compete with them for memory, and the `Dockerfile` it needs has never been built or tested here.
- **A container on another host** (Fly.io, Railway, Cloud Run): the same untested `Dockerfile`,
  plus TLS and a deploy pipeline to keep up, with nothing gained over Vercel at this size.
- **A static export** (S3, GitHub Pages): not possible; the session handlers and `proxy.ts` need a
  server.

## Consequences

- **Shared sign-in limits (U4).** The session handlers call the API from Vercel's servers, and
  Caddy counts each call against the address it comes from, so every user shares Vercel's
  addresses: 10 sign-ins and 60 session renewals a minute on each, and every page load is a
  renewal. A script can spend that budget on purpose and lock every user out of signing in and
  renewing. Vercel's outgoing addresses aren't fixed, so relay-api can't simply trust them to pass
  each user's address on. Accepted for now (2026-12-16). The fix needs relay-api's side, plus
  `postAuth` (`src/features/session-server/api/relay-auth.ts`) sending the user's address taken from
  a header Vercel sets itself, never the one the browser sent.
- **Builds.** A changed `NEXT_PUBLIC_*` value takes a redeploy. Vercel's build runs `next build`
  only: `npm run verify` and the e2e suite stay in GitHub Actions as the checks a pull request needs,
  and a merge goes live without waiting for `main`'s own run.
- **Previews can't reach the API.** Each preview has its own address, which `CORS_ORIGINS` doesn't
  list: it builds and shows the pages, but the browser's calls to the API fail. A preview catches
  build errors; behaviour is tested on the production address.
- **Docker isn't used.** The `Dockerfile` and `docker-compose.yml` stay as the template left them.
- **Still open:** a nonce-based script CSP, which would make every page render per request.
