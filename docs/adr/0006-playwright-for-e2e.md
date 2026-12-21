# 0006 · Playwright replaces Cypress for end-to-end tests

- **Status:** accepted
- **Date:** 2026-12-09
- **Decided by:** the developer (plan task F10.1, PR37)

## Context

The template shipped Cypress with no specs. The end-to-end suite (F10.1) has to drive the real
dashboard against the real Relay API, and the flows that matter most are the ones that break in
browsers, not in jsdom:

- **Sessions across tabs and devices.** The refresh token is single-use and lives in an `HttpOnly`
  cookie; tabs share it through `BroadcastChannel('relay-auth')` and a Web Lock
  (`src/shared/api/session/`). A test needs two tabs of one session, and a second, independent
  browser for "Sign out (all devices)" ([ADR 0001](0001-session-bff-and-memory-token.md)).
- **Live updates.** Jobs move over a socket.io connection to the API's own origin
  ([ADR 0003](0003-socket-as-cache-hint.md)); the connection badge's Reconnecting… state needs that
  WebSocket dropped and blocked on demand.
- **Every engine.** Safari is a real target, and Web Locks, `BroadcastChannel` and the clipboard
  behave differently per engine.
- **Accessibility.** Every page is audited with axe against WCAG 2.2 AA, in the light and dark
  theme (X-A11Y-01).
- **Isolation.** Each test registers its own account and signs in on its own: a session restored
  from another test would spend someone else's refresh token.

## Decision

- **Playwright** (`@playwright/test`) runs the journeys in `e2e/`, in three projects: Chromium,
  Firefox and WebKit, all on every run. **`@axe-core/playwright`** audits every page in Chromium
  with the tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, in both colour schemes.
- Tests run against the real API and worker. A test-scoped fixture registers a fresh account
  through the API; the browser signs in through the app's own `/api/session/login` (with the app's
  `Origin`) in that test's context. `page.route` and `page.routeWebSocket` force only failures the
  API can't produce on demand: a 503 at start-up, a lost answer, the socket blocked.
- The API must run with `RATE_LIMITS=false`, since every test registers and signs in from one
  address, and must accept the playground's `MOCK` and `CHARGE` jobs (`TEST_JOB_TYPES=true` where
  the API has that switch), which most journeys start for their setup. The worker runs with
  `LLM_PROVIDER=fake`, so the import journey's AI enrichment costs nothing.
  - _Note, 2026-12-21:_ relay-api's `main` has had the switch since before the commit CI pins, so
    every API the suite runs against has it: set `TEST_JOB_TYPES=true`.
- Base URL, API URL and the opt-in switches are environment variables with local defaults, and
  `webServer` reuses a running app locally, so a later CI job can build and start the app itself.
- Cypress, its config and its support files are removed.

## Alternatives considered

- **Keep Cypress.** It runs inside one tab: no second tab or second browser context in a test, so
  the cross-tab sign-out and "all devices" journeys can't be written, and `cy.session()` restores a
  cookie whose refresh token is already spent. It can't drop or block a WebSocket (`cy.intercept`
  sees HTTP only), and it runs no WebKit outside the experimental support below.
- **Cypress with its experimental WebKit support.** Adds Safari's engine, but stays experimental,
  keeps the single-tab model and the WebSocket gap, and still leaves Firefox and WebKit runs as
  second-class.
- **Only Chromium in Playwright.** Faster, but the session and clipboard code depend on browser
  APIs whose behaviour differs per engine; a failure in one engine is exactly what the suite is for.

## Consequences

- Every journey runs three times; with the API's worker (5 jobs at once by default) the suite
  takes about two minutes locally without the import journey. In CI, `.github/workflows/e2e.yml`
  starts the API stack itself (`e2e/stack/`: relay-api's images at a pinned commit, Postgres,
  Redis, RustFS for S3), and WebKit runs there against a dev server, because it drops the
  production build's `Secure` refresh cookie on `http://localhost`.
- Browsers are installed per machine with `npx playwright install chromium firefox webkit`
  (Playwright doesn't download them on `npm ci`).
- A test that fails in one engine only is reported with its trace, never skipped silently;
  `test.fixme` with a one-line reason comes only after the report.
- The import journey (`E2E_RUN_IMPORT=1`) spends upload slips and writes to the S3 bucket, and the
  admin journey needs an account promoted by SQL (`E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`): both
  are opt-in.
- Axe findings fail their test; no rule is disabled or allow-listed.
