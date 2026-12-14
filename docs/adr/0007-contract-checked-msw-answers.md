# 0007 · Every mocked Relay exchange is checked against a committed OpenAPI snapshot

- **Status:** accepted
- **Date:** 2026-12-09; requests added 2026-12-11
- **Decided by:** the developer (#49, extended to requests in #60)

## Context

Unit and component tests answer for the Relay API with MSW (`server.use` and the envelope helpers in
`src/shared/api/msw`), and the fixtures in `src/__tests__/fixtures` are written by hand. TypeScript
checks that a fixture has the app's `Job` or `Pipeline` shape, but not that Relay would ever send
it: a non-UUID id, a missing field the app's type marks optional, a status the route never answers
with, or a query parameter Relay's strict schemas refuse all pass the type check. A test can then
pass against an exchange the real API never has, and the bug shows only against the running API.

Relay publishes an OpenAPI document at `/docs/openapi.json`. It covers every route the dashboard
calls except `/admin/*`, which Relay leaves out on purpose (`@ApiExcludeController`). The app's
types stay hand-written from [`docs/relay/api.md`](../relay/api.md), narrowed to what it reads
(`docs/PATTERNS.md` § Types).

## Decision

- A **snapshot** of the document is committed at `src/shared/api/msw/relay-openapi.json`.
  `npm run contract:update` (`scripts/update-relay-openapi.mjs`) refreshes it from the running API
  (`RELAY_API_URL`, default `http://localhost:3000`), formatted so `format:check` accepts it.
- The test setup (`src/__tests__/setup.ts`) watches MSW's server events (`watchRelayContract`):
  - **requests** (`request:match`): the route and method are published, path and query parameters
    match their schemas (an undeclared query parameter fails), a JSON body matches the route's body
    schema, and required headers such as `Idempotency-Key` are there;
  - **answers** (`response:mocked`): a success has a documented status, and a JSON body matches
    that status's schema (`default` for an error).
- Validation uses **Ajv** with **ajv-formats** (`uuid`, `date-time`, …), loaded lazily so a test
  file that calls no API doesn't pay for them. A mismatch fails the test in `afterEach`, with the
  method, the URL and what is wrong.
- A test that breaks the contract on purpose says why: `expectOffContractRequest(reason)` or
  `expectOffContractAnswer(reason)`. Each then fails the test if nothing on its side was off.

## Alternatives considered

- **Generate types or a client from the document** (openapi-typescript, orval). It would replace
  the hand-written, narrowed model and its discriminated unions on `type`, and it still checks
  nothing at run time: a fixture typed from the document can carry a value its schema refuses
  (a format, a range, an enum).
- **Fetch the document from the running API on every test run.** Every unit test run, local and in
  CI, would need the API stack, and a change in Relay would change test results without a reviewed
  diff.
- **Rely on the e2e suite.** It runs against the real API, but only the journeys; the unit tests
  mock hundreds of exchanges, including failures the API can't be made to give on demand.
- **No check.** Fixtures drift from the API silently, which is the problem.

## Consequences

- Two dev dependencies, `ajv` and `ajv-formats`, and a large committed JSON file.
- The snapshot moves only by hand: when Relay's routes, requests or answers change, run
  `npm run contract:update` against the API and commit the new snapshot in the same pull request as
  the tests it makes you fix. Nothing compares it with the live API automatically; the e2e suite
  (`e2e.yml`, against relay-api at a pinned commit) is the only check against the real thing.
- Not checked: the `/admin/*` routes, the app's own `/api/session/*` routes, other origins (the S3
  upload), requests no handler answers (they fail the test anyway), error bodies that aren't JSON,
  and the `Authorization` header.
- A test sending an off-contract exchange must name why, and is told when the opt-out has become
  unnecessary.
