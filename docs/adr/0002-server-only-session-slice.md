# 0002 · The session handlers live in a server-only slice, kept there by a lint rule

- **Status:** accepted
- **Date:** 2026-12-04
- **Decided by:** the lead (plan decision L1)
- **Spec:** [`docs/specs/session.md`](../specs/session.md) → The route handlers

## Context

[ADR 0001](0001-session-bff-and-memory-token.md) puts three route handlers on the Next server. Their
route files must stay thin and delegate to a slice's public API, as pages do (SESSION-07,
`docs/STRUCTURE.md:35`). That logic runs on Node.js, for every user, and must never pull in
browser code:

- `@/shared/api` holds the RTK Query `api`, the base query and the in-memory token holder: module
  state that belongs to one browser tab, and must never exist on a server that serves every user.
- `@/shared/ui` holds React client components; `@/shared/lib/hooks` holds client hooks (`CLAUDE.md`
  keeps them out of the server-imported `@/shared/lib` barrel for that reason).
- An entity's public API mixes types with client code (hooks, the slice).

The usual guard, the `server-only` package, isn't installed (a new dependency is a user decision),
and it guards the other direction: it stops client code from importing a server module, not a server
module from importing client code. FSD allows only the `ui`, `api`, `model`, `lib` and `config`
segments, so there is no `server` segment to put in an existing slice.

## Decision

- The handlers' logic is a feature slice, **`src/features/session-server`** (L1), with no `ui`
  segment:
  - `api/` — `relay-auth.ts`: plain `fetch` to the API's `/auth/*` routes with a timeout;
  - `lib/` — cookie options, the `Origin` check, the user decoded from an access token, envelope
    builders;
  - `config/` — the cookie name and the timeout;
  - `model/` — `handle-login.ts`, `handle-refresh.ts`, `handle-logout.ts`, each taking a
    `NextRequest` and returning a `NextResponse`.
- `app/api/session/{login,refresh,logout}/route.ts` only re-export a handler as `POST`. `proxy.ts`
  at the repo root may import from the slice (the cookie name) but declares `proxy` and its
  `config` itself, as Next 16.3 requires (F0.5).
- Its types come from `@/shared/types` (`SignedIn`, `AuthUser`, the envelope), which is why they
  live there and not in `@/shared/api` (C1). It may import `@/shared/config` and the server-safe
  `@/shared/lib` (e.g. `decodeJwtPayload`).
- **An ESLint override** on `src/features/session-server/**` (F1.11), with
  `@typescript-eslint/no-restricted-imports`, forbids `@/shared/api*`, `@/shared/ui*`,
  `@/shared/lib/hooks*`, and value imports from `@/entities/*` (`allowTypeImports: true`).

## Alternatives considered

- **Logic in the route files.** Three fat files, logic that can only be tested through Next's
  routing, and a broken SESSION-07.
- **A server file inside `entities/session`.** The entity's barrel is imported by client code; one
  public API mixing server and client exports invites the bundler to carry `next/server` into the
  browser or the token holder onto the server. And there is no `server` segment to put it in.
- **`src/shared/server` or `src/shared/api/session-server`.** `shared` is for code without business
  meaning, and the handlers are the session's business rules; `shared/api` is the browser's
  transport.
- **The `server-only` package.** A new dependency, and it doesn't stop the slice importing client
  modules.
- **A separate service** for the session. Another deployable for three small functions.

## Consequences

- Route files stay one line each; the handlers are plain functions, tested under
  `// @vitest-environment node` with a `NextRequest` built in the test (spike S2).
- `npm run lint`, in CI too (L17), fails when the slice imports browser code. The guard is a lint
  rule, not a bundler error: it holds only as long as lint runs.
- Two slices are named after the session: `features/session-server` (the Next server) and
  `entities/session` (the browser's state and hooks). Features can't import each other, and the
  server slice takes only types from entities, so neither leaks into the other.
- Shared types that both sides need must be server-safe and live in `@/shared/types`.
