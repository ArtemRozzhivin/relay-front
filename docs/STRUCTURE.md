# Structure — Feature-Sliced Design

This project follows [Feature-Sliced Design v2.1](https://feature-sliced.design). Code is organized into **layers** (by responsibility), **slices** (by business domain), and **segments** (by technical purpose).

## Layers

Imports flow **strictly downward** — a module may only import from layers **below** it:

```
app  →  _pages  →  widgets  →  features  →  entities  →  shared
```

| Layer      | Path           | May import from                     | Purpose                                                                      |
| ---------- | -------------- | ----------------------------------- | ---------------------------------------------------------------------------- |
| `app`      | `src/app`      | everything below                    | Providers (session gate, realtime), Redux store, route guards, global styles |
| `_pages`   | `src/_pages`   | widgets, features, entities, shared | Route-level compositions (one slice per screen)                              |
| `widgets`  | `src/widgets`  | features, entities, shared          | Large, self-contained composite UI blocks                                    |
| `features` | `src/features` | entities, shared                    | Reusable user interactions with business value                               |
| `entities` | `src/entities` | shared (+ entities via `@x`)        | Core business domain models                                                  |
| `shared`   | `src/shared`   | shared                              | Reusable infrastructure — **no business logic**                              |

Alias: `@/*` → `src/*` (e.g. `@/features/sign-in`, `@/shared/ui`).

### Next.js integration

The installed Next.js is 16 (`next@16.3.0`). Its docs ship in `node_modules/next/dist/docs/`; read them before relying on older habits.

- **Next's App Router lives at the repo-root `/app`** and contains only thin route files that delegate to a `_pages` slice:
  ```tsx
  // app/(dashboard)/jobs/page.tsx
  import { JobsPage } from '@/_pages/jobs';
  export default function Page() {
  	return <JobsPage />;
  }
  ```
- **`params` and `searchParams` are Promises.** A dynamic route file awaits them and passes plain values down; client components below a page read the route with `useParams()`. The old synchronous shape (`{ params: { id: string } }`) still type-checks and builds, then reads `undefined` at runtime.
  ```tsx
  // app/(dashboard)/jobs/[id]/page.tsx
  import { JobDetailsPage } from '@/_pages/job-details';
  export default async function Page({
  	params,
  }: {
  	params: Promise<{ id: string }>;
  }) {
  	const { id } = await params;
  	return <JobDetailsPage id={id} />;
  }
  ```
- **A dynamic route has a `loading.tsx`** (`jobs/[id]`, `pipelines/[id]`) that renders its page's loading shell from the `_pages` slice (`JobDetailsLoading`, `PipelineLoading`). Without one, Next 16 never prefetches a dynamic route's links, and a click shows nothing until the server render returns; with one, links prefetch up to it and a click paints the skeleton at once.
- **The 404 is the root `app/not-found.tsx`; a dashboard page's `notFound()` is `app/(dashboard)/not-found.tsx`.** Next answers `404` only for an unmatched URL, which it renders as `/_not-found` under the root layout, outside every route group, so `NotFoundPage` (`@/_pages/not-found`) adds `AppShell` itself when the session is signed in, through `next/dynamic`: the root not-found's client code ships with every route's first load, the sign-in pages' too. A page's `notFound()`, or a catch-all route that calls it, can't answer `404`: `SessionGate` never renders a dashboard route's content on the server, so the server never sees the throw and answers `200`. In the browser, the throw is caught by the group's not-found, inside the group's layout, so `app/(dashboard)/not-found.tsx` renders `NotFoundContent` without a shell. A first-level route group with no `not-found.tsx` of its own gets the root's from Next's build (Turbopack), and the root's shell then sits inside the group's: keep the group's file. Don't add a catch-all in a route group: it turns every unknown address into a `200`. A page's `notFound()` also keeps the page's own `metadata`, so a route that can be a 404 titles itself `PAGE_TITLES.NOT_FOUND` when it is one.
- **The pages layer is `_pages`, not `pages`.** Next.js reserves `src/pages` for its legacy Pages Router and will try to route it. The underscore prefix (FSD's official Next.js recommendation) avoids the collision. `src/app` (the FSD app layer) is safe because the root `/app` takes precedence for the App Router.
- **Data is fetched on the client.** The API knows the user only by a token held in the browser's memory, so Server Components, route files, `proxy.ts` and render code never call it with the user's token: pages fetch with RTK Query in client components ([`docs/relay/integration.md`](relay/integration.md)).
- **The only server code that calls the API is the session slice, `src/features/session-server`.** Its handlers own the `relay_rt` (`__Host-relay_rt` in production) refresh-token cookie and call the API server-to-server ([`docs/relay/integration.md` §1](relay/integration.md#1-session), [`docs/specs/session.md`](specs/session.md)). The route files `app/api/session/{login,refresh,logout}/route.ts` only re-export a handler from the slice's public API, as a page file delegates to `_pages`. Handlers read `request.cookies` and write `response.cookies`; never `cookies()` from `next/headers`, which throws outside a request scope (as in tests).
- **`proxy.ts` sits at the repo root** (Next 16's name for `middleware.ts`; `src/proxy.ts` is ignored without an error). It exports `function proxy(request: NextRequest)` and an inline literal `export const config = { matcher }`: re-exporting `config`, or exporting `runtime`, fails the build. It only redirects a page load of a dashboard path to `/login` when the `relay_rt` (`__Host-relay_rt` in production) cookie is absent; the client router's RSC fetches pass (`Sec-Fetch-Mode` isn't `navigate`, or, where the browser sends none, `Accept` lacks `text/html`), since `RequireSession` guards client navigations. It never calls the API or refreshes, since that would spend the single-use refresh token. Its matcher skips `/opengraph-image`, which has no extension: link-preview crawlers fetch it with no cookie.
- **Link-preview metadata lives in the root layout.** `app/layout.tsx` sets `metadataBase` (`siteOrigin()` from `@/shared/config`: Vercel's `VERCEL_PROJECT_PRODUCTION_URL` over https; elsewhere none, so canonical links stay relative and the build warns that the image resolves against `localhost`), the site `description`, `openGraph.siteName`/`type` and `twitter.card`. `app/opengraph-image.tsx` draws the 1200×630 image every route inherits, at build time and offline: Satori with Next's bundled Geist, the light theme's tokens as hex. Next merges metadata one key deep, so a route that sets its own `openGraph` or `twitter` must repeat the root's fields.
- **No rewrite or proxy to the Relay API.** `next.config.ts` has no `rewrites()`, and nothing on the Next server forwards requests to Relay: the browser calls `NEXT_PUBLIC_API_URL` directly, under the API's CORS. The socket and the S3 upload can't go through a proxy, and registration would count every user against the Next server's address ([`docs/relay/integration.md` §5](relay/integration.md#5-deployment)). `NEXT_PUBLIC_API_URL` is built into the bundle, so it is set before `next build`; a deployed dashboard is served over HTTPS only (Web Locks, the `Secure` cookie, no mixed content).
- **URL readers render below `SessionGate`, or inside `<Suspense>`.** A client component that reads nuqs or `useSearchParams` makes a statically prerendered page fail `next build` ("Missing Suspense boundary with useSearchParams") unless it renders inside a `<Suspense>` boundary. `SessionGate` (`src/app/providers`) never renders a dashboard route's content on the server or before the start-up refresh settles, so every dashboard page below it is safe, and route files don't wrap their pages in `<Suspense>`. `/login` and `/register` are the exception: the gate passes them through (`passThrough`, set in `app-provider.tsx`), so their HTML holds `AuthShell`'s logo, title and panel, and `AuthShell` wraps the page's own content, which reads `next`, in `<Suspense>` and `RedirectIfSignedIn`. Anything rendered outside the gate — modal content (`ModalRenderer` sits outside it), the toaster, or `app/layout.tsx` — is wrapped in `<Suspense>`. `npm run dev` doesn't prerender, so only the build shows the error.

## Slices

A slice is a business-domain folder within a layer (`entities/job`, `features/cancel-job`, `_pages/jobs`). Rules:

- Slices on the same layer are **independent** — no direct imports between them (the one exception: entities via the `@x` API, below).
- A slice keeps **all code for its purpose together** (high cohesion).
- **Slice names are flat**: one folder directly under the layer, named for what it does (`features/cancel-job`, `features/sign-in`), never grouped by domain (`features/jobs/cancel`). ESLint `boundaries` treats each `src/features/*` folder as one slice whose only entry point is its `index.ts`, so a nested feature can't be imported.
- `shared` has **no slices** — it is organized directly into segments.

> **Pages First (v2.1):** keep code in the page/widget that uses it. Extract to `features`/`entities` only when a _second_ place needs it — don't abstract preemptively.

## Segments

Segments are the folders inside a slice, grouped by **technical purpose**:

| Segment  | Contents                                                                             |
| -------- | ------------------------------------------------------------------------------------ |
| `ui`     | Components, styles, presentational formatters (kebab-case files: `sign-in-form.tsx`) |
| `api`    | Backend interactions — RTK Query `injectEndpoints`, request/response types, mappers  |
| `model`  | Data model — types, stores, hooks, business logic, form schemas                      |
| `lib`    | Slice-internal utilities/helpers                                                     |
| `config` | Configuration, constants, feature flags                                              |

The segment set is **closed** — anything other than `ui / api / model / lib / config` (a `components/`, `hooks/`, `types/`, … folder) groups by _essence_ instead of _purpose_ and is the "desegmentation" anti-pattern. Reusable hooks → the slice's `model` or `shared/lib/hooks`; helpers → `lib`; constants → `config`.

Component files are **kebab-case** (`sign-in-form.tsx`, `orders-view.tsx`). Types are per-operation files, never a monolithic `types.ts`.

## Public API

Every slice exposes a public API through its root `index.ts` barrel. **Import a slice only through its public API**, never a deep file path:

```ts
import { SignInForm } from '@/features/sign-in'; // ✅
import { SignInForm } from '@/features/sign-in/ui/sign-in-form'; // ❌ (boundaries error)
```

`shared` is special — it has **per-segment** public APIs, so import from the segment:

```
@/shared/ui   @/shared/lib   @/shared/lib/hooks   @/shared/api   @/shared/config   @/shared/types
```

`@/shared/api` re-exports its `session` and `realtime` parts: import them from `@/shared/api`, not from a deeper path.

`package.json` declares `sideEffects`, so the bundler drops whatever a route doesn't use from a barrel. Only CSS, `src/app/**`, `src/shared/config/env.ts` and the test setup are kept for their side effects. A new module that must run just by being imported (one that registers something globally) needs its path in that list, or the production build drops it without an error.

## Cross-entity imports (`@x`)

When two entities have a genuine business relationship, the **producer** exposes a narrow, per-consumer API under `@x/`. Relay has three:

```
entities/job/@x/pipeline.ts   // what `pipeline` may use from `job`
entities/job/@x/product.ts    // what `product` may use from `job`
entities/pipeline/@x/job.ts   // what `job` may use from `pipeline`
```

```ts
// entities/product/model/…
import type { JobUpdatedEvent } from '@/entities/job/@x/product';
```

- An `@x` file re-exports from **leaf files** only (`../model/job-status`), never from the producer's `model/index.ts` or `api/`, which would load its endpoints and hooks into the consumer and create import cycles between two entities that lend each other types.
- The producer's root `index.ts` **never** re-exports `@x`. Regular cross-slice imports (without `@x`) remain forbidden: ESLint `boundaries` lets entities import entities only so `@x` works, and Steiger's `fsd/forbidden-imports` refuses any cross-entity import that skips `@x`.
- Details and examples: [`docs/PATTERNS.md`](PATTERNS.md#cross-entity-imports-x).

## Server code: `features/session-server`

`src/features/session-server` is the one slice that runs on the Next server: the session route handlers, the cookie, the `Origin` check and the user decoded from the access token. It has no `ui` segment, and it must not pull client code into the server bundle, so an ESLint override on the slice's source files (`src/features/session-server/**`, except its `*.test.*` files) refuses:

- `@/shared/api` (the RTK Query client, the in-memory token holder, the socket), `@/shared/ui` and `@/shared/lib/hooks`, even for types;
- value imports from `@/entities/*`; `import type { … }` is allowed.

It may import `@/shared/config`, `@/shared/lib` (the server-safe barrel), `@/shared/types` (where `AuthUser`, `SignedIn` and the envelope types live for this reason) and `next/server`. There is no `server-only` package: the lint guard replaces it (ADR 0002).

Its tests run in the node environment and never ship, so the guard skips them, as `boundaries` does: they import MSW from `@/shared/api/msw` (`server`, the envelope helpers) to answer for the API.

## The `app` layer

```
src/app/
  providers/   # app-provider: ThemeProvider › NuqsAdapter › ErrorBoundary › Redux ›
               #   ModalProvider › SessionGate › RealtimeProvider › children,
               #   with ModalRenderer and the Toaster outside SessionGate, which
               #   passes /login and /register through.
               # session-gate, require-session (+ session/): the start-up refresh
               #   and the dashboard's guard (the sign-in pages' guard is
               #   RedirectIfSignedIn, in widgets/auth-shell).
               # realtime-provider (+ realtime/): the one socket per tab and the
               #   invalidation batcher.
               # close-modals-on-session-change: closes every modal on sign-out or a
               #   change of account.
               # forget-product-batches-on-session-change: claims Products' per-tab
               #   record of sends for the signed-in account; clears it on a sign-out,
               #   keeps it across an expiry.
  store/       # makeStore(preloadedState?), root-reducer (api, session,
               #   socketStatus), typed useAppDispatch/useAppSelector for app only
  styles/      # globals.css (Tailwind v4 @theme tokens, status tones)
```

`app-provider.tsx` and the store were frozen at G1 while the dashboard was built, and the four provider slots (`session-gate.tsx`, `require-session.tsx`, `redirect-if-signed-in.tsx`, `realtime-provider.tsx`) were filled in place; the freeze ended with the build, and `redirect-if-signed-in.tsx` has since moved into `src/widgets/auth-shell`, so the sign-in pages can render their shell on the server. Redux slices are written by hand, and code below `app` reads them with `useSelector` and each slice's own selectors ([`docs/PATTERNS.md`](PATTERNS.md#redux-slices)).

## The `shared` layer

```
src/shared/
  ui/       # the UI kit — import from @/shared/ui: shadcn primitives (input, select,
            #   table, tabs, progress, …), Button, Text/H1–H6, Modal, Badge tones, CountBadge (a count
            #   beside a label, muted or failed),
            #   ErrorState, EmptyState, LoadMoreButton, CopyButton,
            #   CodeBlock (code in a bordered box, wrapping or scrolling, with its copy button),
            #   CopyableReference (a request id or reference with its copy button), toast,
            #   TextLink (an in-app link: underlined in text, on hover in tables), Notice (a muted or
            #   destructive message box), FilterSelect (an "Any …" filter), ClearFiltersButton (focus-rescued), TableColumnsHeader and TableSkeleton (a list table's header and
            #   its loading placeholder; rowActivation, what a click on a clickable row asks for),
            #   RelativeTime ("3 minutes ago" with the date in a tooltip,
            #   refreshed each minute),
            #   FactList and FactListSkeleton (labelled facts on a grid, one per row with
            #   layout="rows", or in a wrapping row of figures with layout="figures"), Figure (a
            #   number shown large, red when it is bad), DateTime (an instant as <time>),
            #   StatusBadge (a status badge with its detail as text under it, or read out with the
            #   label and shown on hover), PageShell and PageHeader (a dashboard page's <main>,
            #   padding, Container and its title, description, status and actions), Panel and its
            #   PanelHeader, PanelToolbar, PanelBody and PanelFooter (the one surface style),
            #   SectionCard (a page section in a card, named by its H2), Logo and LogoMark
            #   (the Relay mark and wordmark), laneBendPath (the mark's bend between the trunk
            #   and a lane, as the relay track and the sign-in panel draw it)
  api/      # client-side only: api (the RTK Query client, tagTypes), base-query
            #   (Bearer, requestId capture, one re-auth retry), api-error
            #   (getRelayError, getErrorMessage, isCapError, isNotFound),
            #   fetch-error-middleware, toast-request-failure (whether an entity
            #   hook toasts a failure);
            # session/: the in-memory token holder, refreshSession, withSessionLock,
            #   the cross-tab channel, sessionEnded;
            # realtime/: createRelaySocket, the socket-status slice, the
            #   invalidation batcher;
            # msw/: MSW server, default handlers, envelope helpers, and the check
            #   of every mocked answer against relay-openapi.json (tests only)
  lib/      # server-safe barrel: cn (utils), query (compactParams), auth (isAuthRole,
            #   readSignedIn: the session routes' `{ accessToken, user }` answer),
            #   guards (isRecord, isText, trimmedText: for reading unknown answers),
            #   form (applyServerFieldErrors, parseValidationDetails, and applyValidationFailure /
            #   applyRateLimitFailure: the form-level line after a 400 or a 429),
            #   validation/{email,password,uuid}, browser/random-uuid (randomUuid: a v4 UUID, also
            #   outside a secure context), browser/session-json (readSessionJson,
            #   writeSessionJson: one tab's JSON in sessionStorage; never throw, so private
            #   mode or a full quota reads as nothing and writes nothing),
            #   jwt (decodeJwtPayload, authUserFromToken, readNumericClaim),
            #   url (safeReturnPath, withReturnPath, withSafeReturnPath),
            #   money (formatMoney), text/format-number (formatCount, formatCappedCount ("100+"),
            #   formatShownCount), date (format-date, format-date-time, format-relative-time,
            #   format-duration); all
            #   format in DISPLAY_LOCALE (display-locale), with cached Intl formatters;
            #   text/without-hidden-characters (withoutHiddenCharacters: drops Tag, bidi and
            #   zero-width characters, so what is shown or copied is what the reader sees)
            # hooks/: client-only, imported from @/shared/lib/hooks —
            #   use-focus-first-invalid (a form's first invalid field, once its
            #   error renders), use-focus-rescue, use-return-focus (focus that
            #   would fall to the body), use-idempotency-key, use-retry-after-countdown,
            #   use-retry-after-wait, use-now (the time, moved on by one shared timer per interval),
            #   use-single-flight (one task at a time for a control left pressable while busy),
            #   use-debounced-callback
  config/   # env, api-routes (API_ROUTES), path-routes (ROUTING_PATH, and jobsHref for a link
            #   into Jobs with its filters), page-titles (PAGE_TITLES),
            #   session-routes (SESSION_ROUTES), http, api-error-codes, error-copy,
            #   messages, realtime (timings), public-api-url, fetch-query-error-status,
            #   security-headers
  types/    # api-response (the envelope, Page<T>, PageWithTotal<T>), Result<T>, RelayError,
            #   AuthUser, SignedIn; the unions RelayErrorKind and AuthRole
            #   are derived from the lists RELAY_ERROR_KINDS and AUTH_ROLES
  assets/   # icons/, images/ (imported by path; see assets/README.md)
```

> **RSC note:** modules that use React hooks (`useState`, `useEffect`, …) must carry the `'use client'` directive. Keep them out of barrels that server components import — client hooks live in `@/shared/lib/hooks`, not the top-level `@/shared/lib` barrel. `@/shared/lib`, `@/shared/config` and `@/shared/types` stay server-safe (`features/session-server` uses them); `@/shared/api` and `@/shared/ui` are client code.

## Enforcement

Boundaries are enforced by two complementary tools:

- **ESLint `boundaries`** (`npm run lint`) — downward-only imports + public-API-only entry points. Covers **all** layers, including `_pages`. A further override guards `features/session-server` (above).
- **Steiger** (`npm run lint:fsd`) — the official FSD linter for `app`, `widgets`, `features`, `entities`, `shared`. It doesn't recognize the renamed `_pages` layer, so ESLint boundaries is the source of truth there.

## Scaffolding

Use the generator instead of hand-creating folders — it emits the correct segments + barrels:

```bash
npm run g     # entity | feature | widget | page | shared-ui | hook | x | endpoint | test
```

Run it headlessly with arguments (`npx plop feature <name> false`, for a slice that doesn't exist yet); the full list is in [`.claude/skills/fsd/SKILL.md`](../.claude/skills/fsd/SKILL.md). Without a terminal, a missing argument fails at once instead of waiting for an answer. `page` writes `app/<name>/page.tsx`, or with a segment (`npx plop page <name> id`) `app/<name>/[id]/page.tsx` in the awaited-`params` shape above; move it into its route group (`app/(dashboard)/…`). Every generator lint-fixes and formats exactly the files it wrote, and marks what is left to finish with `// TODO(generated): …`.
