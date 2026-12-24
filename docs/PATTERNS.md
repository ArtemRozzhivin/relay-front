# Code Patterns & Syntax Rules

Conventions enforced across this project. Follow these exactly when adding new
code. Where code goes (layers, slices, the Next.js route files, the server-only
session slice) is in [`docs/STRUCTURE.md`](STRUCTURE.md). What the Relay API
answers is in [`docs/relay/`](relay/README.md), and it wins over any example
here.

> **Scaffold, don't hand-roll.** `npm run g` (alias for `npm run plop`) generates
> `entity` / `feature` / `widget` / `page` / `shared-ui` slices with the
> segments they need (`ui`, `api`, `model`) and public-API barrels already
> wired to these patterns; add `lib` and `config` by hand when a slice needs
> them. Hand-finish points are marked `// TODO(generated): …`, and none may
> survive review. The segment set is closed — any
> folder other than those five is the "desegmentation" anti-pattern (see
> `docs/STRUCTURE.md`). Component files are **kebab-case** (`sign-in-form.tsx`).

The templates below use `X` or a made-up entity (`order`, `project`) on purpose:
they show a shape, not Relay's names. Relay's real names (routes, error codes,
copy, types) live in `src/shared/**` and the entity slices; read them there.

---

## API Layer

### Location

```
src/entities/<entity>/api/<entity>.ts
src/entities/<entity>/api/index.ts   ← re-exports
```

### Rules

- Import the shared `api` instance from `@/shared/api`. Its base query already
  adds `Authorization: Bearer <token>` from the in-memory token holder, sets a
  JSON `Content-Type` for object bodies only, never sends cookies
  (`credentials`), refreshes and retries once on `401 UNAUTHORIZED`, and turns
  every failure into an error carrying the `requestId` (from the body, else the
  `X-Request-Id` header) and `retryAfterSeconds`. Don't repeat any of that in an
  endpoint, and never create a second client. A same-origin `fetch` outside it
  (the session routes) reads those headers through `HTTP_HEADERS` and
  `parseRetryAfter` from `@/shared/api`, never its own copy.
- Always import `API_ROUTES` and `HTTP_METHODS` from `@/shared/config` — never a
  path string or a bare `'GET'`.
- Import response/request types from the entity's own model: the specific
  per-operation file (`../model/create-x`) or `../model`.
- **Tags** follow the tag contract in
  [`docs/specs/realtime.md`](specs/realtime.md): a single item is
  `{ type, id }`, a list is `{ type, id: LIST_TAG_ID }` (`'LIST'`). `tagTypes` in
  `src/shared/api/api.ts` is already `['Job', 'Pipeline', 'Product', 'ApiKey']`,
  and `LIST_TAG_ID` sits beside it, in `@/shared/api`: never write `'LIST'`
  yourself, since the realtime batcher sizes a list's window by that id.
  A cursor list provides only its list tag (`LIST`; the admin key list
  `ADMIN_LIST`; the dead letters `DEAD_LETTERS_TAG` from `@/entities/job`, whose
  own window the batcher sizes too), never one per row: invalidating
  `{ type: 'Job', id }` would otherwise refetch every loaded page of every list
  holding that job.
- Use `transformResponse` to unwrap `.data` (extract a mapper into `lib/` when
  you also rename or restructure).
- **Query parameters** go through `compactParams` from `@/shared/lib`, which
  drops `undefined`, `null` and `''`. `fetchBaseQuery` drops only `undefined`
  and would send `cursor=null`, and the API's strict schemas refuse an empty or
  unknown parameter with a `400`. No cache-busters.
- **Several values for one parameter** are an array in `params`: the base
  query's `paramsSerializer` (`serializeParams`, `@/shared/lib`) repeats the
  parameter once per value (`enrichment=READY&enrichment=FAILED`), which is how
  Relay takes them; it refuses the comma list `URLSearchParams` makes of an
  array. Never build the query string by hand in an endpoint.
- **`Idempotency-Key`** goes only on `POST /jobs` and `POST /pipelines`; nothing
  else takes it. The endpoint receives the key in its argument and sets the
  header; the caller makes the key with `useIdempotencyKey` (see Forms).
- **Use the answer.** A mutation that returns the resource writes it into the
  cache (`api.util.upsertQueryData` or `updateQueryData` in `onQueryStarted`)
  instead of invalidating the single-item query: every `GET` spends a
  300-a-minute counter shared by all tabs.
- **Keep the generator markers.** `// plop:endpoint` and `// plop:hook` stay in
  `api/<entity>.ts`, and `// plop:model` stays the last line of
  `model/index.ts`: `npx plop endpoint` injects at them and fails without them.
- **The backend is the Relay API** — its contract is in
  [`docs/relay/api.md`](relay/api.md), and it wins over any example here. Every
  answer is `{ success: true, data, requestId }` (no `message`, no `meta`); a
  failure is `{ success: false, error: { code, message, details? }, requestId }`.
  Ids are UUID **strings**, paths have **no `/api` prefix**, and a list is
  `Page<T> = { items: T[]; nextCursor: string | null }`, paged by cursor
  ([Cursor lists](#cursor-lists-infinite-queries)).

### Template

```typescript
import { api, LIST_TAG_ID } from '@/shared/api';
import { API_ROUTES, HTTP_METHODS } from '@/shared/config';

import type { CreateXRequest, CreateXResponse } from '../model/create-x';
import type { GetXResponse } from '../model/get-x';
import type { X } from '../model/x';

export const xApi = api.injectEndpoints({
	endpoints: (build) => ({
		getX: build.query<X, string>({
			query: (id) => ({
				url: API_ROUTES.X.BY_ID(id),
				method: HTTP_METHODS.GET,
			}),
			transformResponse: (response: GetXResponse) => response.data,
			providesTags: (_result, _error, id) => [{ type: 'X', id }],
		}),
		createX: build.mutation<X, CreateXRequest>({
			// Only POST /jobs and POST /pipelines take an Idempotency-Key.
			query: ({ idempotencyKey, ...body }) => ({
				url: API_ROUTES.X.CREATE,
				method: HTTP_METHODS.POST,
				headers: { 'Idempotency-Key': idempotencyKey },
				body,
			}),
			transformResponse: (response: CreateXResponse) => response.data,
			// A refused create must not refetch every loaded list page.
			invalidatesTags: (created) =>
				created ? [{ type: 'X', id: LIST_TAG_ID }] : [],
			async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
				try {
					const { data } = await queryFulfilled;
					dispatch(xApi.util.upsertQueryData('getX', data.id, data));
				} catch {
					// The caller gets the failure from the mutation's own result.
				}
			},
		}),
		// plop:endpoint
	}),
});

export const { useGetXQuery, useCreateXMutation } = xApi;
// plop:hook
```

---

## Errors: inline for queries, toasts for mutations

One rule everywhere (it settles Task 0's "query failures" item): a failed
**query** shows inline, where its data would be; a failed **mutation** shows a
toast, unless the caller handles that error code itself.

| What failed                                                                | Where it shows                                                               | How                                                                                                                                                                             |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A query (a list, a record)                                                 | `ErrorState` from `@/shared/ui`, in place of the data                        | `error.message` from the query hook (`getRelayError(e).message`), with `requestId` passed to `ErrorState` for "Reference: {requestId}" and a copy button; Retry calls `refetch` |
| A record that doesn't exist (`isNotFound`), or a URL id that isn't a UUID  | `ErrorState`'s not-found variant, without Retry                              | The copy from the code → copy map; a non-UUID id (`isUuid`) sends no request                                                                                                    |
| A query per row of a list (a row's own lookup)                             | `ErrorState size="compact"` in the row's cell                                | No icon, small type, and no `role="alert"`: one alert per failed row would drown the page; the rest as for a query                                                              |
| A mutation                                                                 | A toast from the entity mutation hook                                        | `getErrorMessage`; the hook returns `Result<T>`, it never throws                                                                                                                |
| A mutation error its caller handles (`handledCodes`)                       | Inline, by the caller: field errors, a countdown, a refetch                  | The entity hook doesn't toast those codes                                                                                                                                       |
| No answer at all (offline, CORS, DNS): a `RelayError` of `kind: 'network'` | Queries: inline `ErrorState`. Mutations: one toast from the error middleware | "Can't reach Relay. Check your connection."                                                                                                                                     |
| A request aborted when the session ended: `kind: 'aborted'`                | Nowhere                                                                      | `resetApiState` aborts every running request when the session ends, and the base query drops a re-auth resend once another session began; the page that sent it is gone         |

- **Query hooks never toast.** They return `error: RelayError | null` and
  `refetch`, and the component renders `ErrorState`. A toast would fire again
  on every remount and refetch, and it can't hold the Reference or a Retry
  button. A lazy query a user action fires counts as a mutation here (below),
  except that it toasts a `kind: 'network'` failure itself: the middleware
  sees only mutations.
- **Mutation hooks never throw.** They return `Promise<Result<T>>`: the data on
  success, the `RelayError` on failure. They leave the toast to
  `toastRequestFailure(error, { handledCodes })` (`@/shared/api`): it toasts a
  failure unless its `code` is in `handledCodes`, never a `kind: 'aborted'` one
  (a sign-out aborted it, on a page already left), and never a
  `kind: 'network'` one: `fetchErrorToastMiddleware` (`@/shared/api`) already
  did. A lazy query passes `toastNetworkFailure: true`. Error toasts stay
  until closed, except that one: the middleware dismisses it at the next
  answer from Relay (data or an API error, to a query or a mutation).
- `getRelayError(e)` (`@/shared/api`) reads any caught error into a
  `RelayError`: `kind`, `status`, `code`, `message`, `details`, `requestId`,
  `retryAfterSeconds`, `receivedAt` (when the answer came, stamped by the base
  query; `null` without one), `isCap`. It never throws, and returns a
  `RelayError` it is given as is. `Result<T>` and `RelayError` are types from
  `@/shared/types`:
  `Result<T> = { ok: true; data: T } | { ok: false; error: RelayError }`.
  `RelayError.code` is always a string: the API's code for `kind: 'api'`,
  `'NETWORK_ERROR'` for `network`, `'UNKNOWN_ERROR'` for `unknown` and
  `'ABORTED'` for `aborted` (`CLIENT_ERROR_CODES`, `@/shared/api`), so `handledCodes.includes(error.code)`
  works for every kind. A flow that shows every failure itself passes `EVERY_ERROR_CODE`
  (`@/shared/api`), never a list of its own. `RelayError.message` is the shared copy **without** the
  "Reference: …" line: show it beside the `requestId`, as `ErrorState` does. A
  rate limit's message names no seconds either ("Too many requests — try again
  shortly."): a number stored with it would never count down.
- `getErrorMessage(e, options?)` (`@/shared/api`) gives one line with the
  reference folded in, for a toast or a form. Both options are optional:
  `copy` overrides the wording per code (a string, or `(error) => string`);
  `fallback` replaces the generic "Something went wrong. Reference:
  {requestId}" for anything unexpected (an `unknown` error, a code whose
  `ERROR_COPY` rule is `reference`, a code the map doesn't know), so pass it
  only where you show the `requestId` yourself.
- **Branch on `error.code`** (`API_ERROR_CODES` from `@/shared/config`), never on
  the message or on the status alone. User copy comes from the code → copy map
  (`ERROR_COPY`) through `getErrorMessage`, which never shows a framework
  error's raw message (Nest's "Cannot GET /x"); show `error.message` only where
  [`docs/relay/domain.md`](relay/domain.md) says to.
- **`429`.** `TOO_MANY_REQUESTS` is the rate limit: with `retryAfterSeconds`,
  disable the action that hit it with `useRetryAfterCountdown`
  (`@/shared/lib/hooks`). A query's error holds its Retry the same way: pass
  `retryAfterSeconds={rateLimitWait(error)}` to `ErrorState`. `rateLimitWait`
  gives the wait still left, counted from `receivedAt`, so an error shown again
  after a remount carries on with its wait instead of starting it over. The
  four cap codes (`CAP_ERROR_CODES`, `@/shared/config`) set `isCap`: an account
  cap, sent without a wait; show the copy or `error.message` and **never retry
  on a timer**. A `429` never means signed out.
- **`401 UNAUTHORIZED`** is handled by the base query (refresh, retry once,
  or end the session) before any hook sees it. A hook never refreshes or signs
  out on its own.
- Show the `requestId` as "Reference: …" for anything unexpected (a `5xx`, an
  unknown code).

---

## Entity Model Hooks

### Location

```
src/entities/<entity>/model/use-<action>.ts   ← consumer hook, kebab-case
src/entities/<entity>/model/index.ts           ← re-exports
```

### Rules

- Import the raw RTK hook directly from the api file (`../api/<entity>`), not
  from the entity's public `index.ts`, to avoid circular dependencies.
- Never expose raw RTK state (`data`, `isError`, `isSuccess`) — shape the return
  to what callers actually need.
- **Query hooks** return their data (the generator names it `data`; rename it
  for what it is, e.g. `job`), `isLoading`, `error: RelayError | null` and
  `refetch` ([Cursor lists](#cursor-lists-infinite-queries) add `hasMore`,
  `loadMore`, `isLoadingMore`). No toast, no `useEffect` watching `isError`.
  They read `currentData`, not `data`, with
  `isLoading: currentData === undefined && isFetching`: after an argument
  change RTK's `data` keeps the previous argument's result while its
  `isLoading` stays false, so the old rows would show. Wrap `refetch` and
  `loadMore` as `() => { void refetch(); }`: RTK's return a promise, which
  floats when handed to `onClick` or `act()`.
  The one exception: a caller that must know when a refetch has finished (the
  products page spacing its image-expiry refetches) gets `refetch: () =>
Promise<void>` that awaits RTK's refetch and never rejects (`useProducts`).
- **Named exception to "currentData, not data": the products search.**
  `useProducts` keeps the previous search's rows on screen while the next
  search's first page loads, and says so with `isReplacing`; the page dims
  them, marks the list `aria-busy` and reads out "Loading products…". A
  skeleton would remove the row a keyboard user has just tabbed to, dropping
  focus to the body, and blink the list on every search. It keeps them only
  under the same `limit`, only while the next search is being fetched (a
  failed one shows no rows) and only when they hold a product; `total` still
  comes from `currentData`. It keeps its own copy rather than RTK's `data`,
  which carries an older list across a failed search. Every other hook follows
  the rule.
- **Mutation hooks** take `{ handledCodes }`, `.unwrap()` inside a `try/catch`,
  wrap the call in `useCallback`, and return `Promise<Result<T>>`. They toast
  failures outside `handledCodes`; success copy belongs to the caller (the
  envelope has no `message`).
- A lazy query fired by a user action (such as the error-report link) is shaped
  like a mutation hook: it returns `Promise<Result<T>>`, takes `handledCodes`,
  and toasts what the caller doesn't handle.
- Import `getRelayError` and `toastRequestFailure` from `@/shared/api`.
- Name query hooks `useGet<Entity>` / `useGet<Entity>ById`, or a plain domain
  name when the plan gives one (`useJobs`, `useJob`, `useDeadLetters`).
- Name mutation hooks after the action: `useCreate<Entity>`, `useUpdate<Entity>`,
  `useDelete<Entity>` (file `use-create-<entity>.ts`, etc.).

### Query hook template

```typescript
'use client';

import { getRelayError } from '@/shared/api';
import type { RelayError } from '@/shared/types';

import { useGetXQuery } from '../api/x';
import type { X } from './x';

interface UseGetXReturn {
	x: X | undefined;
	isLoading: boolean;
	error: RelayError | null;
	refetch: () => void;
}

export function useGetX(id: string): UseGetXReturn {
	const { currentData, isFetching, error, refetch } = useGetXQuery(id);

	return {
		// currentData, not data: when the id changes, the previous x must not show as this one.
		x: currentData, // transformResponse already unwrapped `.data`
		isLoading: currentData === undefined && isFetching,
		error: error ? getRelayError(error) : null,
		refetch: () => {
			void refetch();
		},
	};
}
```

The component renders, in order: a skeleton while `isLoading`; `ErrorState`
when `error` is set (its not-found variant when `isNotFound(error)`); the empty
state; the data.

### Mutation hook template

```typescript
'use client';

import { useCallback } from 'react';

import { getRelayError, toastRequestFailure } from '@/shared/api';
import type { Result } from '@/shared/types';

import { useCreateXMutation } from '../api/x';
import type { CreateXRequest } from './create-x';
import type { X } from './x';

const NO_HANDLED_CODES: readonly string[] = [];

interface UseCreateXOptions {
	handledCodes?: readonly string[];
}

interface UseCreateXReturn {
	createX: (payload: CreateXRequest) => Promise<Result<X>>;
	isLoading: boolean;
}

export function useCreateX({
	handledCodes = NO_HANDLED_CODES,
}: UseCreateXOptions = {}): UseCreateXReturn {
	const [mutate, { isLoading }] = useCreateXMutation();

	const createX = useCallback(
		async (payload: CreateXRequest): Promise<Result<X>> => {
			try {
				return { ok: true, data: await mutate(payload).unwrap() };
			} catch (caught) {
				const error = getRelayError(caught);
				toastRequestFailure(error, { handledCodes });
				return { ok: false, error };
			}
		},
		[mutate, handledCodes],
	);

	return { createX, isLoading };
}
```

---

## Summary: Two-Layer Rule

| Layer | File                    | Responsibility                                                                                                                  |
| ----- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| API   | `api/<entity>.ts`       | RTK Query declarations only — routes, params, headers, tags, cache writes from answers. No UX logic                             |
| Hook  | `model/use-<action>.ts` | Consumer-facing wrapper — shaped return; queries expose `error` for an inline `ErrorState`; mutations toast and return `Result` |

### Why this separation exists

The API file is a pure data contract — it describes what endpoints exist and how
to call them. Keeping it free of side effects means it stays stable and reusable
regardless of where it is consumed.

The hook is where product behaviour lives. By isolating side actions (toast
notifications, redirects, analytics events, optimistic updates, callbacks) inside
the hook, we get one clear place to add, change, or remove that behaviour without
touching the API declaration or the component that calls the hook. If a mutation
needs to show a different success message in a new context, we create a new hook
— the API file never changes. This prevents side-effect logic from leaking into
components or being duplicated across features.

Returning `Result<T>` instead of throwing lets a form put a `VALIDATION_FAILED`
answer under its fields while every other caller still gets the generic toast:
the caller states which codes it handles, and nothing is shown twice.

---

## Cursor lists (infinite queries)

Every Relay list paged by cursor (`GET /jobs`, `GET /jobs/dead-letters`,
`GET /products`, the admin key list) is an RTK Query **infinite query**
([ADR 0004](adr/0004-infinite-queries-for-cursor-lists.md)). `GET /api-keys`
is a plain array and a plain query. Scaffold one with
`npx plop endpoint <entity> <name> infinite`.

### Rules

- `build.infiniteQuery<Page<T>, Args, string | null>` with
  `initialPageParam: null` and
  `getNextPageParam: (lastPage) => lastPage.nextCursor`. RTK's `hasNextPage`
  tests `!= null`, so the last page's `nextCursor: null` ends the list.
- `query` receives `{ queryArg, pageParam }`; send `cursor: pageParam` through
  `compactParams`, so the first page sends no cursor.
- The filters (and `limit`) are the query argument, so **each filter set is its
  own cache entry**, and changing a filter starts a new chain without a cursor.
  A list that wants the largest page sets its `limit` from `API_MAX_PAGE_LIMIT`
  (`@/shared/config`, 100; Relay answers `400` to more), never a number of its own.
  The API only shape-checks a cursor and would page a foreign one from its
  position, so a cursor never crosses filters.
- Provide only the list tag the tag contract names, `{ type, id: LIST_TAG_ID }`
  (`{ type: 'ApiKey', id: 'ADMIN_LIST' }` for the admin key list, so creating
  a key doesn't refetch its pages; `DEAD_LETTERS_TAG` for the dead letters, so
  a job changing status refetches them only when it joins or leaves them),
  never a per-row tag.
- **One invalidation costs one request per loaded page**: a 3-page list
  refetches 3 pages in sequence from the first, keeps the old pages on screen
  until all succeed, and keeps them if one fails. Socket-driven invalidations
  of a list therefore go through the invalidation batcher, whose window for a
  `LIST` tag grows with the loaded pages (`max(1 s, pages × 1 s)`,
  [`docs/specs/realtime.md`](specs/realtime.md)).
- No `maxPages`: it drops the newest page and needs a backward cursor the API
  doesn't have.
- Patch a loaded row with `api.util.updateQueryData(endpoint, args, updater)`:
  the draft is `{ pages, pageParams }`, rows sit in `draft.pages[i].items`.
  `api.util.selectCachedArgsForQuery(state, endpoint)` lists the argument sets
  in the cache.
- The shaped hook returns
  `{ items, hasMore, loadMore, isLoading, isLoadingMore, isRefreshing, error, refetch }`.
  The UI shows "Load more" with `LoadMoreButton`, which takes `hasMore`,
  `isLoadingMore`, `isRefreshing` and `onLoadMore={loadMore}` (hidden when
  there is no next page). No page numbers or "showing 20 of N", and no total
  unless the API answers one (`GET /products` does: `total`).
- `isRefreshing` (`isFetching && !isFetchingNextPage`) is required: RTK drops
  a `fetchNextPage()` while the loaded pages are being asked again (a socket
  invalidation), so `LoadMoreButton` shows busy meanwhile and sends a press
  made then once the refresh settles.
- Pass the list's rate limit too, as for `ErrorState`:
  `retryAfterSeconds={rateLimitWait(error)}` and `requestId={error?.requestId}`.
  `LoadMoreButton` then ignores presses until the wait ends (a press would only
  restart it), drops a press queued behind a refresh that ended in one, and reads
  out "You can try again now." when it is over.

### Template

```typescript
// api/x.ts — inside injectEndpoints
getXs: build.infiniteQuery<Page<X>, GetXsArgs, string | null>({
	infiniteQueryOptions: {
		initialPageParam: null,
		getNextPageParam: (lastPage) => lastPage.nextCursor,
	},
	query: ({ queryArg, pageParam }) => ({
		url: API_ROUTES.X.LIST,
		method: HTTP_METHODS.GET,
		params: compactParams({ ...queryArg, cursor: pageParam }),
	}),
	transformResponse: (response: GetXsResponse) => response.data,
	providesTags: [{ type: 'X', id: LIST_TAG_ID }],
}),
```

```typescript
// model/use-get-xs.ts
export function useGetXs(args: GetXsArgs): UseGetXsReturn {
	const {
		currentData,
		hasNextPage,
		fetchNextPage,
		isFetching,
		isFetchingNextPage,
		error,
		refetch,
	} = useGetXsInfiniteQuery(args);

	const items = useMemo(
		() => currentData?.pages.flatMap((page) => page.items) ?? [],
		[currentData],
	);

	return {
		items,
		hasMore: hasNextPage,
		loadMore: () => {
			void fetchNextPage();
		},
		// currentData, not data: after an argument change the old argument's rows must not pass for the new one's.
		isLoading: currentData === undefined && isFetching,
		isLoadingMore: isFetchingNextPage,
		isRefreshing: isFetching && !isFetchingNextPage,
		error: error ? getRelayError(error) : null,
		refetch: () => {
			void refetch();
		},
	};
}
```

---

## Socket reactions return tags

The socket is a hint and `GET` is the truth
([`docs/relay/integration.md` §2](relay/integration.md#2-realtime)). The cache
rules (R1–R9), the connection states and the tag contract are in
[`docs/specs/realtime.md`](specs/realtime.md). The code splits three ways:

- **Transport**, in `@/shared/api` (its realtime part): `createRelaySocket`, the
  socket-status slice, `createInvalidationBatcher`.
- **Reactions**, in the entity whose cache they touch (`entities/<e>/model/`):
  `applyJobEvent` (job), `refreshUnfinishedPipelines` (pipeline),
  `refreshProductsOnJobEvent` (product). A reaction takes the event, plus what
  it needs from the store, and **returns the tags** to invalidate. It may patch
  caches (`applyJobEvent` is a thunk for that), but it never dispatches
  `invalidateTags`, never starts a request and never `GET`s a job because an
  event named it.
- **The provider owns the batcher.** `src/app/providers/realtime/**` listens to
  `job.updated`, calls every reaction and schedules the union of their tags into
  the one batcher, which dedupes them and invalidates each tag at most once per
  window. Only mounted queries refetch.

_Why:_ one batcher is the only place the rate budget is enforced (`GET /jobs`
has one 300-a-minute counter shared by every tab), and a reaction that returns
its tags is tested on a real store, without a socket or timers.

---

## Redux slices

Server data lives in the RTK Query cache; a Redux slice holds only client state
(the session, the socket's connection status).

- Write slices **by hand** with `createSlice`, in the slice that owns the state:
  `entities/session/model/session.slice.ts`,
  `shared/api/realtime/socket-status.slice.ts`. There is no generator for
  them.
- Register the reducer in `src/app/store/root-reducer.ts` by hand.
- Export selectors beside the slice, typed on the slice's own key —
  `(state: { session: SessionState }) => state.session.viewer` — so they need
  no `RootState`, which lives in `app`.
- Below `app`, read state with `useSelector(selector)` from `react-redux` and
  dispatch with `useDispatch`. The typed `useAppSelector` / `useAppDispatch`
  (`@/app/store`) are for `src/app` only: lower layers can't import upward.

---

## Types

### Location

```
src/entities/<entity>/model/<operation>.ts   ← one file per endpoint operation
src/entities/<entity>/model/<entity>.ts      ← shared domain model
src/entities/<entity>/model/<leaf>.ts        ← a union or constant another entity needs
src/entities/<entity>/model/index.ts         ← re-exports everything
```

### Rules

- **One file per endpoint operation**, named after the action: `create-<entity>.ts`,
  `get-<entity>.ts`, `update-<entity>.ts`, `delete-<entity>.ts`.
- Each file contains the request type and the data shape specific to that operation.
- Use `ApiSuccessResponse<T>`, `ApiErrorResponse` and `Page<T>` from
  `@/shared/types` — never define a local response envelope. Their shapes are
  Relay's ([`docs/relay/api.md` §1](relay/api.md#the-envelope)). `Result<T>`,
  `RelayError`, `AuthUser` and `SignedIn` come from there too; that folder
  imports nothing from the client, so server code may use it.
- Write the types by hand from [`docs/relay/api.md`](relay/api.md); don't
  generate them from the API's OpenAPI document. A job's `payload` and `result`
  are discriminated unions on `type`.
- If the same domain model is referenced by more than one operation file, extract
  it into `<entity>.ts` and import from there.
- A union or constant that another entity needs (a status, a type) lives in its
  own **leaf file** that imports no `api` and no hook, so `@x` can re-export it
  alone ([Cross-Entity Imports](#cross-entity-imports-x)).
- Never put all endpoint types into a single file (e.g. a monolithic `types.ts`
  or `<entity>-responses.ts`).

### Why this separation exists

Each operation file is a self-contained contract for one endpoint. When the
response shape of a single endpoint changes, only one file needs to be touched. A
monolithic types file grows unbounded and makes it hard to see at a glance which
types belong to which endpoint. Using `ApiSuccessResponse<T>` from `@/shared/types`
guarantees a single source of truth for the API envelope — re-defining it locally
leads to drift and duplication.

### Template

```typescript
// src/entities/order/model/create-order.ts
import type { ApiErrorResponse, ApiSuccessResponse } from '@/shared/types';

import type { Order } from './order'; // shared domain model

export type CreateOrderRequest = {
	cartId: string;
};

export type CreateOrderResponse = ApiSuccessResponse<Order>;
export type CreateOrderErrorResponse = ApiErrorResponse;
```

```typescript
// src/entities/order/model/order.ts  (shared domain model)
export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED';

export interface Order {
	id: string; // ids are UUID strings
	status: OrderStatus;
	totalCents: number;
	createdAt: string; // ISO-8601, UTC
}
```

(`order` is only an illustration; Relay's entities are jobs, pipelines,
products, API keys, uploads and the session.)

---

## Cross-Entity Imports (`@x`)

Slices on the same layer must **not** import each other directly — `entities/pipeline`
reaching into `@/entities/job` is forbidden. When one entity genuinely needs
a type or value from another, the **producing** entity exposes a dedicated,
per-consumer public API under `@x/`, and the consumer imports from there.

### Location

```
src/entities/<producer>/@x/<consumer>.ts   ← one file per consuming entity
```

The file is named after the **consumer**, not the producer. It lives inside the
producer and re-exports only what that one consumer is allowed to use.

### Rules

- Cross-entity imports go **only** through `@x/<consumer>` — never reach into
  another entity's `model`, `api`, `ui`, or root `index.ts`.
- Name the file after the consuming entity: `job/@x/pipeline.ts` means "what
  `job` exposes to `pipeline`".
- Re-export the **minimum** that consumer needs — prefer `export type` for types;
  re-export values only when a value is genuinely required (e.g. a constant used
  at runtime).
- **Re-export from leaf files only** (`../model/job-status`), never from
  `../model` or `../api`. The `model/index.ts` barrel also exports the hooks,
  which import the `api` file: the consumer would load another entity's
  endpoints, and two entities that lend each other types (job ↔ pipeline) would
  form an import cycle.
- Import with the slice alias: `import type { JobStatus } from '@/entities/job/@x/pipeline';`.
- The producer's own root `index.ts` does **not** re-export `@x` — it is a
  side-channel for peer entities, not part of the entity's main public API.
- A consumer imports from the file named after **itself** (`job/@x/pipeline` is
  for `pipeline`) — never borrow another consumer's file.
- Only entities import `@x`. Features, widgets and pages use the entity's root
  `index.ts`.
- Lint: ESLint `boundaries` lets entities import entities only so that `@x`
  works (its entry points are `index.ts` and `@x/*.ts`); Steiger's
  `fsd/forbidden-imports` is what refuses a cross-entity import that skips
  `@x`, so run `npm run lint:fsd` too.

### Why this separation exists

FSD forbids same-layer slice coupling because direct entity-to-entity imports turn
independent slices into a tangle. The `@x` convention makes the few legitimate
cross-dependencies **explicit and auditable**: reading `job/@x/` tells you
exactly which other entities depend on `job` and precisely what each one
consumes. Because every consumer has its own file exposing the narrowest possible
surface, widening what `pipeline` can see never accidentally widens what `product`
can see, and the coupling can't silently grow through a shared barrel.

### Example (Relay's `@x` files)

`job/@x/pipeline.ts`, `job/@x/product.ts` and `pipeline/@x/job.ts`:

```typescript
// src/entities/job/@x/product.ts — what job exposes to the product entity
export type { JobStatus } from '../model/job-status';
export type { JobType } from '../model/job-type';
export type { JobUpdatedEvent } from '../model/job-updated-event';
```

```typescript
// src/entities/product/model/refresh-products-on-job-event.ts — the consumer
import type { JobType, JobUpdatedEvent } from '@/entities/job/@x/product';
```

---

## Mappers (reshaping data between layers)

When the backend response shape does not match the shape the app wants to work
with — a renamed field (`name` → `title`), a restructure, a derived flag, a card
shape, a request body built from form values — extract that translation into a
**pure mapper function**. A mapper is `(input) => output` with no I/O, no side
effects, and no React, so it stays trivially unit-testable.

Two questions decide where it goes: **whose data is it** (which owns the file) and
**why are you reshaping** (which decides where it's invoked).

### Where the mapper file lives

- **Reshaping an entity's data** → `src/entities/<entity>/lib/map-*.ts`.
  Example: `entities/job/lib/job-status-view.ts` →
  `jobStatusView(job): JobStatusView` (the badge's label, tone and detail).
- **A transform that only one feature needs** (e.g. form values → request body) →
  that feature's own `src/features/<feature>/lib/map-*.ts`.
  Example: `features/redrive-dead-letters/lib/fix-redrive-window.ts` →
  `fixRedriveWindow(filter, settledBefore): FixedRedriveFilter | null` (the page's
  filter → the `POST /jobs/retry` body).

> Slice-internal helpers (mappers, formatters, guards) live in the `lib/` segment
> — never a top-level `utils/` or `constants/` segment (that's desegmentation).
> Slice-specific constants belong in the `config/` segment. Feature names are
> flat (`features/redrive-dead-letters`, never `features/jobs/redrive-dead-letters`):
> see [`docs/STRUCTURE.md`](STRUCTURE.md#slices).

### Where the mapper is invoked

- **Normalizing the backend contract into the domain model** — a global
  rename/restructure so that _every_ consumer works with the clean shape
  (`project.name` → `project.title`): call the mapper inside **`transformResponse`**
  in `api/<entity>.ts`. The query then returns the domain type and no hook,
  feature, widget, or page ever sees the raw field. This is the right home for the
  `name` → `title` case.
- **Mapping an entity into a presentation/derived shape** used at one place (card
  data, a select option list): keep the mapper in the entity's `lib/` but invoke it
  where the data is consumed.
  Example: `entities/job/ui/job-status-badge.tsx` calls `jobStatusView(job)`.
- **Building a request body from feature state** (form → API): invoke the feature
  mapper inside that feature's form or model hook.
  Example: `use-redrive-dead-letters.ts` calls
  `fixRedriveWindow(filter, latest.settledBefore)` before it counts the window.

### Rules

- Mappers are **pure functions** — no toasts, no fetching, no hooks. Side effects
  belong in the model hook (see Two-Layer Rule).
- Never reshape a backend contract in a feature, widget, or page. A field rename is
  a property of the domain type, which the **entity** owns; doing it higher up means
  every other consumer re-does it or couples to the raw field name.
- Name the file `map-<what>.ts` and the function `map<What>` / `map<X>To<Y>`.
- For a plain `{ data: T }` unwrap with **no field changes**, inline
  `(response) => response.data` in `transformResponse` is fine — only extract a
  mapper once you are renaming or restructuring.
- One mapper per target shape; reuse it across every endpoint/consumer that needs
  that shape rather than duplicating.

### Why this separation exists

Doing a contract rename once, in `transformResponse`, means it happens at the
lowest layer that understands the entity. Every layer above receives the domain
shape, so no consumer couples to backend field names; when the backend renames a
field, only the raw response type and the mapper change. Keeping the mapper a pure
function (rather than inline reshape logic) keeps the api file a clean data
contract, makes the reshape independently testable, and lets it be reused. Splitting
entity-owned mappers (`entities/<e>/lib/`) from feature-owned ones
(`features/<f>/lib/`) keeps each transform at the layer that actually owns the
shapes it touches.

### Template — contract normalization (invoke in `transformResponse`)

```typescript
// src/entities/project/model/get-project.ts
import type { ApiSuccessResponse } from '@/shared/types';

// raw backend shape for this endpoint
export interface ProjectResponseData {
	id: string;
	name: string;
}

export type GetProjectResponse = ApiSuccessResponse<ProjectResponseData>;
```

```typescript
// src/entities/project/model/project.ts  (domain model used across the app)
export interface Project {
	id: string;
	title: string;
}
```

```typescript
// src/entities/project/lib/map-project.ts
import type { ProjectResponseData } from '../model/get-project';
import type { Project } from '../model/project';

export function mapProject(dto: ProjectResponseData): Project {
	const { name, ...rest } = dto;
	return { ...rest, title: name };
}
```

```typescript
// src/entities/project/api/project.ts
import { mapProject } from '../lib';
import type { GetProjectResponse } from '../model/get-project';
import type { Project } from '../model/project';

getProject: build.query<Project, string>({
	query: (id) => ({
		url: API_ROUTES.PROJECT.DETAIL(id),
		method: HTTP_METHODS.GET,
	}),
	transformResponse: (response: GetProjectResponse) => mapProject(response.data),
	providesTags: (_result, _error, id) => [{ type: 'Project', id }],
}),
```

---

## Forms

### Location

```
src/features/<feature>/model/<feature>.schema.ts   ← zod schema + inferred type + defaults
src/features/<feature>/model/use-<feature>-form.ts ← form hook (form + side effects)
src/features/<feature>/ui/<feature>-form.tsx        ← the form component
```

### Rules

- Use **react-hook-form** with **Zod** via `zodResolver` from
  `@hookform/resolvers/zod` — no other validation libraries.
  One exception: the admin bulk revoke's confirm (`useAdminRevokeApiKeysForm`)
  has one field and is the only form on its route, so it keeps the value in
  `useState` and checks it with the schema's `safeParse`, rather than load
  react-hook-form there. It keeps the rest of these rules: the schema file, the
  message after a submit that then follows the field, `useFocusFirstInvalid`.
- The schema file exports the schema, the inferred value type
  (`z.infer<typeof schema>`), and the exported default values — never write the
  value type by hand.
- Shared schemas live in `@/shared/lib`: `emailSchema` (trimmed and lower-cased,
  because the API doesn't lower-case emails) and `passwordSchema` (8 or more
  characters). Reuse them instead of repeating rules inline, and replace Zod's
  English default messages with our own copy. Forms with the same fields share
  one schema: sign-in and register both use `credentialsSchema` from
  `@/entities/session`, which also types their requests.
- Mirror the API's own limits in the schema (an 8-character password, a name of
  1–100 characters…: [`docs/relay/api.md`](relay/api.md)), so most mistakes never
  reach it.
- **Server field errors.** What still comes back as `400 VALIDATION_FAILED`
  carries `error.details` as `"<field>: <message>"` strings. The form hook lists
  `VALIDATION_FAILED` in the entity hook's `handledCodes`, then sets its form
  error to `applyValidationFailure(setError, error, fieldMap?)` (`@/shared/lib`).
  It puts each detail under its field (`fieldMap` renames an API path such as
  `payload.skus` to the form's field) and returns what the form shows above its
  submit button, so no message is lost: the details it couldn't place, joined;
  the error's own message when there are none; `null` when each found its
  field. It moves no focus.
- **Focus on errors.** `useForm({ …, shouldFocusError: false })`, and the
  `<form>`'s `ref` from `useFocusFirstInvalid(formState.submitCount)`
  (`@/shared/lib/hooks`). React Hook Form's own focus, like `setError`'s
  `shouldFocus`, lands before React renders the field's `aria-invalid` and
  message, so a screen reader reads the field as valid. The hook focuses the
  first `aria-invalid` control after that render, for client-side and server
  errors alike; one that already holds focus (Enter in an empty field) is left
  and focused again, or its message would go unread. Each control in a group
  (a fieldset of checkboxes) carries the group's error in its own
  `aria-describedby`, and the first one gets `field.ref`.
- **A `429` with `Retry-After`** (`TOO_MANY_REQUESTS`): list it in
  `handledCodes` and set the form error to
  `applyRateLimitFailure(error, countdown.start)` (`@/shared/lib`): with a wait
  it starts the `useRetryAfterCountdown()` countdown (`@/shared/lib/hooks`) and
  returns `null`; without one (no header, or `0`) it returns the error's
  message, "Too many requests — try again shortly.". Keep the submit button
  `aria-disabled` while `isBlocked` and show `remaining`. Mount a
  `<StatusAnnouncer message={isBlocked ? '' : RATE_LIMIT_OVER_MESSAGE} />` with
  the form, so the end of the wait is read out; one per countdown, not per form.
  Never resubmit on a timer.
- **A form that starts work** (`POST /jobs`, `POST /pipelines`) holds
  `useIdempotencyKey()` (`@/shared/lib/hooks`): `get()` returns the same key
  until `reset()`, so a retried submit reuses it. Call `reset()` after success,
  and after `IDEMPOTENCY_KEY_REUSED` (the entity hook shows its copy; the next
  submit is a new intent). Keep a key only for the request it was sent with:
  when the values change before a resubmit, `reset()` first (the playground
  compares the bodies with `isSameRequest`), or one key goes out with two bodies
  and Relay answers `422 IDEMPOTENCY_KEY_REUSED`. Never make a key per fetch
  attempt, and never one starting with `pipeline:`
  ([`docs/relay/api.md` §1](relay/api.md#idempotency-key)).
  After a failure, `isOutcomeUnknown(error)` (`@/shared/api`) says whether the work may have
  started: true for no answer, an answer that isn't Relay's, an abort (it may come after the
  request was sent) and a `5xx`; false for Relay's refusals below `500`. While it is true, a
  resend keeps the key.
- **One press, many jobs** (Products' bulk actions, `src/features/process-products`): plan the
  batches in one pure function, each with its own key (`randomUuid`, `@/shared/lib`), never one key
  for the press, and cap their count there, less the jobs of that type this tab sent that haven't
  ended, so what the dialog promises is what goes. Send them one
  at a time inside `useSingleFlight`, and stop at the first refusal: a parallel burst would overrun
  Relay's unfinished-job caps, and a refusal must stop what comes after it. Keep a batch, with its
  key, in session storage from just before its request until an answer settles it, and **merge**
  that list: a press touches only the batches it sends, so a batch whose answer was lost outlives
  every other press. It goes again only whole and under its key, and its SKUs go in no other batch
  meanwhile; settle it against `GET /jobs?type=` (newest first, each job has its `idempotencyKey`)
  back to when it was kept, less a few minutes of clock skew: found, it becomes a recorded job;
  not found, judged for each batch as it is when the list answers, against how far back the pages
  reached, and only when the read started a couple of minutes after its **last** send (a replay
  may still be committing), it never committed, so forget it. Drop any answer that lands after the batches were cleared for a sign-out. A replay (`replayed: true`) of a job that already
  ended starts nothing: send it once more under a new key. Record each job a press starts until its
  final socket event (keep a status that arrives before the job is recorded, briefly, and apply it
  when the answer records the job), and skip its SKUs on the next press: Relay has no per-product
  guard, and takes an AI job's allowance just after a worker starts it, so subtract those until a
  billing read whose request **started** a few seconds after the job's `RUNNING` event, or after
  its end. Settle each job type on every connect, and before planning while that type has a kept
  batch or an unfinished recorded job: once at a time per type, not within 30 s, reading the type's job list first and
  single jobs (at most 5 at once) only for recorded ones the list didn't show, stopping at the
  first `429`. Store the account id with them: clear on a sign-out or another account, keep across
  an expiry. Report what started and what didn't, and leave the unsent where the user can send
  them again; never resend on a timer.
- Use `superRefine()` (or `.refine()`) for conditional validation that depends on
  another field's value.
- The form hook owns **both** the form (`useForm` + `zodResolver`) **and** the side
  effects: it calls the entity mutation hook, branches on its `Result`, shows the
  success copy, resets or redirects, and returns a **narrow interface** —
  typically `{ control, errors, formError, onSubmit, isLoading }`. It does
  **not** return the raw `UseFormReturn`.
- The `ui/<feature>-form.tsx` component is thin: it consumes the hook and wires
  `control`/`errors`/`onSubmit` to fields. No mutation or toast logic in the UI.
  A dialog that must know a submit is under way (to refuse closing, as "New API
  key" does) calls the hook itself and passes its result to the form.
- A form that only a click opens, in a dialog (New key), is loaded with
  `next/dynamic(() => import(…), { ssr: false })` from the component that opens
  it, so react-hook-form and the form stay out of the route's first load. The
  opener keeps focus while the chunk loads, so the dialog still gives it back.
- Fields use react-hook-form's `Controller` with `Label` and `Input` (or
  `Textarea`, `Select`, `Checkbox`) from `@/shared/ui`. Each error is linked to
  its field with `aria-describedby`, and the field gets `aria-invalid`. The
  submit button is `aria-disabled`, not `disabled`, while the request runs or a
  wait blocks it, and `onSubmit` ignores a submit then: a `disabled` button
  drops keyboard focus to the body after every failed attempt.

### Why the form hook owns the side effects

Colocating validation and submission in one `model/` hook gives the feature a
single, testable entry point: the component stays declarative (fields + a submit
handler), and everything about "what happens when this form is submitted" —
mutation, success toast, error mapping, reset/redirect — lives in one place. This
mirrors the entity Two-Layer Rule: the UI never touches RTK Query or `toast`
directly; the hook is the seam.

### Schema template

```typescript
// src/features/create-x/model/create-x.schema.ts
import * as z from 'zod';

import { emailSchema } from '@/shared/lib';

export const createXSchema = z.object({
	name: z
		.string()
		.trim()
		.min(1, 'Enter a name.')
		.max(100, 'Use 100 characters or fewer.'),
	email: emailSchema,
});

export type CreateXValues = z.infer<typeof createXSchema>;

export const createXDefaultValues: CreateXValues = {
	name: '',
	email: '',
};
```

### Form hook template

```typescript
// src/features/create-x/model/use-create-x-form.ts
'use client';

import { type BaseSyntheticEvent, type RefObject, useState } from 'react';
import { type Control, type FieldErrors, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { useCreateX } from '@/entities/x';
import { API_ERROR_CODES } from '@/shared/config';
import { applyValidationFailure } from '@/shared/lib';
import { useFocusFirstInvalid, useIdempotencyKey } from '@/shared/lib/hooks';
import { toast } from '@/shared/ui';

import {
	createXDefaultValues,
	createXSchema,
	type CreateXValues,
} from './create-x.schema';

// Shown by this form; the entity hook toasts every other failure.
const HANDLED_CODES = [API_ERROR_CODES.VALIDATION_FAILED];

interface UseCreateXFormResult {
	formRef: RefObject<HTMLFormElement | null>;
	control: Control<CreateXValues>;
	errors: FieldErrors<CreateXValues>;
	formError: string | null;
	onSubmit: (event?: BaseSyntheticEvent) => void;
	isLoading: boolean;
}

export function useCreateXForm(): UseCreateXFormResult {
	const {
		control,
		handleSubmit,
		reset,
		setError,
		formState: { errors, submitCount },
	} = useForm<CreateXValues>({
		resolver: zodResolver(createXSchema),
		defaultValues: createXDefaultValues,
		mode: 'onTouched',
		shouldFocusError: false,
	});
	const formRef = useFocusFirstInvalid<HTMLFormElement>(submitCount);
	const [formError, setFormError] = useState<string | null>(null);
	// Only forms that start work (POST /jobs, POST /pipelines) hold a key.
	const idempotencyKey = useIdempotencyKey();
	const { createX, isLoading } = useCreateX({ handledCodes: HANDLED_CODES });

	const submit = handleSubmit(async (values) => {
		setFormError(null);
		const result = await createX({
			...values,
			idempotencyKey: idempotencyKey.get(),
		});

		if (!result.ok) {
			const { error } = result;
			if (error.code === API_ERROR_CODES.IDEMPOTENCY_KEY_REUSED) {
				idempotencyKey.reset();
			}
			if (error.code === API_ERROR_CODES.VALIDATION_FAILED) {
				setFormError(applyValidationFailure(setError, error));
			}
			return;
		}

		idempotencyKey.reset();
		toast.success('Created.');
		reset();
	});

	const onSubmit = (event?: BaseSyntheticEvent): void => {
		// A second press can land before the button re-renders aria-disabled.
		if (isLoading) event?.preventDefault();
		else void submit(event);
	};

	return { formRef, control, errors, formError, onSubmit, isLoading };
}
```

### Consuming in the component

```typescript
// src/features/create-x/ui/create-x-form.tsx
'use client';

import { Controller } from 'react-hook-form';

import { Button, Input, Label, Text } from '@/shared/ui';

import { useCreateXForm } from '../model/use-create-x-form';

export function CreateXForm() {
	const { formRef, control, errors, formError, onSubmit, isLoading } =
		useCreateXForm();

	return (
		<form
			ref={formRef}
			onSubmit={onSubmit}
			noValidate
			className="flex flex-col gap-4"
		>
			<Controller
				name="name"
				control={control}
				render={({ field }) => (
					<div className="flex flex-col gap-2">
						<Label htmlFor="create-x-name">Name</Label>
						<Input
							id="create-x-name"
							aria-invalid={Boolean(errors.name)}
							aria-describedby={errors.name ? 'create-x-name-error' : undefined}
							{...field}
						/>
						{errors.name ? (
							<Text id="create-x-name-error" size="sm" className="text-destructive-text">
								{errors.name.message}
							</Text>
						) : null}
					</div>
				)}
			/>
			{formError ? (
				<Text role="alert" size="sm" className="text-destructive-text">
					{formError}
				</Text>
			) : null}
			<Button type="submit" aria-disabled={isLoading}>
				Create
			</Button>
		</form>
	);
}
```

---

## URL state

Filters a user can share or reload (`/jobs`: status, type; `/failed`: type,
error code, dates; `/products`: the search, AI enrichment, category, prices)
are URL state, read and written
with **nuqs** (`useQueryState(s)` with a parser such as
`parseAsStringLiteral`). A value the parser doesn't know is dropped, never
sent: the API's strict query would answer `400`. Keep the hook in the page's `model/` (for example
`_pages/jobs/model/use-jobs-filters.ts`).

A link that opens a page with its filters set is built next to `ROUTING_PATH`, never by
appending a query string: `jobsHref({ status: 'RUNNING' })` → `/jobs?status=RUNNING`. Its
parameter names live in `JOBS_FILTER_PARAMS`, which the Jobs page's hook passes to nuqs as
`urlKeys`, so the link and the page read the same names.

A component that reads nuqs or `useSearchParams` must render below
`SessionGate` on a dashboard page, or inside a `<Suspense>` boundary (as
`AuthShell` does for the sign-in pages):
[`docs/STRUCTURE.md`](STRUCTURE.md#nextjs-integration) explains why.

---

## Config: Routes & API Routes

### Location

```
src/shared/config/path-routes.ts      ← frontend routes  → ROUTING_PATH, jobsHref (a link into Jobs with filters)
src/shared/config/page-titles.ts      ← each page's name, keyed like ROUTING_PATH → PAGE_TITLES
src/shared/config/api-routes.ts       ← Relay API routes → API_ROUTES
src/shared/config/session-routes.ts   ← this app's own session handlers → SESSION_ROUTES
src/shared/config/http.ts             ← HTTP_METHODS, HTTP_STATUS_CODES, HTTP_HEADERS
src/shared/config/api-error-codes.ts  ← API_ERROR_CODES (every error.code)
src/shared/config/error-copy.ts       ← ERROR_COPY (error.code → user copy)
src/shared/config/messages.ts         ← generic copy (network, unknown, rate limit…)
src/shared/config/realtime.ts         ← timing constants (batch windows, refresh lead…)
src/shared/config/session-timeouts.ts ← the session handlers' API timeout and the browser deadlines above it
```

All are re-exported from `@/shared/config`, which is server-safe.

### Rules

- `ROUTING_PATH` and `API_ROUTES` use `SCREAMING_SNAKE_CASE` keys grouped by domain
  (`AUTH`, `JOBS`, `PRODUCTS`, …).
- Static routes are plain strings; dynamic routes are arrow functions with a typed
  parameter that encode it: `(id: string) => \`/jobs/${encodeURIComponent(id)}\``
  (Relay's ids are UUID strings).
- Mark the entire object `as const` for full type inference.
- API routes are the Relay API's paths exactly as
  [`docs/relay/api.md`](relay/api.md) lists them: **no `/api/` prefix** and no
  version (`/jobs`, `/auth/login`). The base URL comes from
  `NEXT_PUBLIC_API_URL`, never from the route.
- The app's own route handlers (`/api/session/login`, `/refresh`, `/logout`,
  see [`docs/relay/integration.md`](relay/integration.md#1-session)) are called
  with a same-origin `fetch` through `SESSION_ROUTES`, never through
  `API_ROUTES` or the RTK Query client.
- Group nested domains (e.g. `SETTINGS`) as nested objects inside the root
  constant.
- Use `HTTP_METHODS` / `HTTP_STATUS_CODES` from `http.ts` — never bare `'GET'`
  string literals or magic status numbers. Branch on Relay's `error.code`
  (`API_ERROR_CODES`) rather than on the status alone: two different `429`s need
  different handling ([`docs/relay/api.md` §1](relay/api.md#rate-limits-and-429)).
- User-facing error copy lives only in `ERROR_COPY` and `messages.ts`; a timing
  constant only in `realtime.ts`, except the session's deadlines: they live in
  `session-timeouts.ts`, derived from the handlers' API timeout they must outlast.
- Never hardcode URL strings in components, hooks, or API files — always reference
  `ROUTING_PATH`, `API_ROUTES` or `SESSION_ROUTES`. A page link with a query string comes
  from that page's builder (`jobsHref`), never from `${ROUTING_PATH.X}?…`.
- A page's name comes only from `PAGE_TITLES`: the route file's `metadata.title`, its
  nav entry's label and any menu item that names it. Its type requires one title per
  `ROUTING_PATH` key, so a new route without a name fails type-check, and
  `app/page-titles.test.ts` reads every `page.tsx` under `app/`: one without a
  `ROUTING_PATH` entry, or whose title isn't read from `PAGE_TITLES`, fails it.
- The site's one line about Relay is `SITE_STATEMENT`: the root layout's `description` and the
  sign-in panel both read it. A page with a description of its own reads it from
  `PAGE_DESCRIPTIONS`. App copy spells it "catalogue".

### Template

```typescript
// src/shared/config/api-routes.ts (an excerpt; the file lists every route)
export const API_ROUTES = {
	JOBS: {
		LIST: '/jobs',
		CREATE: '/jobs',
		BY_ID: (id: string) => `/jobs/${encodeURIComponent(id)}`,
		CANCEL: (id: string) => `/jobs/${encodeURIComponent(id)}/cancel`,
		DEAD_LETTERS: '/jobs/dead-letters',
	},
} as const;
```

```typescript
// src/shared/config/path-routes.ts (an excerpt)
export const ROUTING_PATH = {
	HOME: '/',
	LOGIN: '/login',
	JOB_DETAILS: (id: string) => `/jobs/${encodeURIComponent(id)}`,
	SETTINGS: {
		ROOT: '/settings',
		API_KEYS: '/settings/api-keys',
	},
} as const;
```

---

## Keeping focus on the page

Focus that falls to `<body>` sends a screen reader back to the top of the page.
One mechanism in `@/shared/lib/hooks` covers every way a focused thing can go:

- **A control that removes itself once used** (Retry on a row that stops
  failing, Load more on the last page, Clear filters, which `ClearFiltersButton` wires):
  `ref={useFocusRescue<HTMLButtonElement>()}`. When it goes while focused,
  focus lands on the nearest control around it, its own row or section first
  (the one before it, else after), or else on the nearest region left.
- **A panel that data replaces** (`ErrorState`): `useFocusRescue('region')`,
  so focus stays on the region where the content arrives.
- **A control that stays put while busy** (Load more, ErrorState's Retry, a
  dialog's trigger that reads "Checking…", a form's submit button):
  `aria-disabled` and ignore presses while pending, not `disabled`. A disabled control drops focus to the body,
  and a dialog it opens then has nothing to give focus back to. `Button` ignores a press while
  `aria-disabled` is set: no `onClick`, no form submit, from a click, `Enter` or `Space`. So set it
  only when a press does nothing; a press that still does something (Load more queued behind a
  refresh, a confirm that shows why its typed phrase is wrong) leaves it unset. A second press can
  land before the re-render that sets it, so the action keeps its own guard,
  `useSingleFlight(isBlocked)` (`@/shared/lib/hooks`): its `run(key, task)` runs one task at a time and none
  while a wait blocks it, and `pending` names the task under way. `isInFlight()` says so before
  `pending` renders, and `isMounted()` turns false once the component unmounts or is hidden, so a
  task still awaiting drops its answer (the bulk flows: Retry all, the admin revoke, the import).
  When its label changes while it holds focus ("Stopping…", "Preparing download…"), a
  `StatusAnnouncer` mounted with it reads the new label: screen readers don't
  reliably re-read a focused control's new name.
- **Dialogs** (`Modal`, through `useReturnFocus`) give focus back to the
  control that opened them; if that is disabled or gone by then, to the
  nearest control around it; if it leaves later (a refetch removes its row),
  focus follows to its neighbour. A dialog needs no code of its own for this,
  unless what it starts can remove its opener before it has closed: then
  `returnFocusTo` names where focus goes instead (Products' Enrich dialog, whose
  send can empty the selection bar, points at the header checkbox).
  `useFocusRescue(landing, returnFocusToRef)` takes the same kind of first choice for a
  control or bar that removes itself.
- **A confirm dialog's message** (what retrying or revoking does) goes in
  `Modal`'s `description`, not its `children`: Radix links it to the dialog
  with `aria-describedby`, so a screen reader reads it with the title when
  focus lands on Close. It sits in a paragraph, so text and inline elements
  only; `children` is for anything else, such as a form.

---

## Styling & Typography

_Authoritative home for the styling and typography conventions. CLAUDE.md and the `fsd` skill carry one-line summaries that point here._

### Rules

- **Design tokens only.** Use Tailwind v4 token classes — never raw hex, `rgb()`, or arbitrary values (`bg-[#0f172a]`, `rounded-[7px]`). The tokens themselves are defined with `@theme` in `src/app/styles/globals.css` (there is no `tailwind.config.js`) — that file is the single source of truth for token _names_; don't enumerate them elsewhere, read them from there.
- **No inline `style=`** unless there is genuinely no token/utility alternative (e.g. a computed transform, or a runtime percentage such as the fill of `Progress`).
- **Typography components, not raw tags.** Use `Text` and `H1`–`H6` from `@/shared/ui` instead of raw `<p>` / `<h1>`–`<h6>` with manual font classes. See `src/shared/ui/text/text.tsx` for the `size` / `variant` props. Headings carry the app's sizes (`H1` a page title, `H2` a section, `H3` a sub-section), so a call site doesn't set a heading's size.
- **The type scale** ([ADR 0009](adr/0009-visual-identity.md)) is Instrument Sans: a page title 24/30 semibold, a little narrow (`text-title font-stretch-90%`, which `H1` carries); a section 15/20 (`text-section`, `H2`); body 14/20 (`text-body-sm`, `Text`'s default); secondary 13/18 (`text-body-xs`). Numbers that line up in a column or sit beside a bar get `tabular-nums` (tables have it already). Geist Mono (`font-mono`) is only for what is literally code: SKUs, ids, file names, keys, headers, never a small label.
- **Colour roles.** Cobalt (`primary`, `primary-text`, `brand`) is the brand: primary buttons, links, the focus ring and the current sidebar entry. Amber (`signal`, `signal-text`) means **work is moving** and nothing else: a running or retrying status, the Live dot, a running progress bar. It never decorates and never marks something finished; the one exception is the mark: the logo's end node and its large drawing on Sign in and Register. Green (`success`) and red (`destructive`) mean done well and failed. Status badges take their tone from the `--status-*` tokens, which the contrast test in `src/shared/ui/badge/status-tokens.test.ts` checks in both themes; a new text or fill pair goes into that test.
- **Progress** takes a `tone`: `signal` while the work moves, `quiet` once it finished (whatever the outcome), `primary` for an allowance used, `failed` past a limit.
- **The relay track** is the signature: a pipeline's stages drawn as the logo's split and merge, Import splitting into AI enrichment and Images, which meet at the Summary (`RelayTrack` from `@/widgets/pipeline-stages`, built on `derivePipelineStages` through `relayTrackOf`). It appears in exactly three places and nowhere else: the pipeline page's header (`size="full"`, each stage's name and short status), each row of the Pipelines list (`size="mini"`, nodes and lines only, each outcome a shape of its own, named for screen readers and listing the stages in a tooltip on hover or focus) and the overview's latest pipeline (`size="full"`, while it runs and for a week after it finished). Only moving work is amber on it: the running node, the line into it and its status. The running node pulses twice through `motion-safe:animate-track-pulse`, the one reduced-motion guard, as for every other animation, and again whenever its status changes (the halo is keyed on it); its colours are guarded marks in the contrast test, so a new node or line colour goes into that test. Its bends are drawn by `laneBendPath` (`@/shared/ui`, beside the logo), as are those of the large mark on Sign in and Register; the logo keeps its own path, a copy of `app/icon.svg` that its test holds it to. Don't draw another stage diagram or reuse the track for anything but a pipeline.
- **Radius by hierarchy:** controls (buttons, inputs, selects, badges) `rounded-sm` (6 px); panels and cards `rounded-lg` (10 px); dialogs `rounded-xl` (14 px). Shadows are for overlays only (menus, popovers, dialogs, toasts), never for a panel on the page.
- **Kit pieces for repeated markup.** A link inside running text is `TextLink` (`next/link`, underlined); one standing on its own, in a table cell or a fact list, is `TextLink underline="hover"`; a boxed message above a form is `Notice` (`tone` `muted` or `destructive`, with the `role` the message needs, and an optional `icon` it sets on the first line); code in a bordered box (a secret, a command, a header) is `CodeBlock` (`overflow` `wrap`, or `scroll` with the `label` its keyboard-reachable region needs; `copyLabel` adds its Copy, ghost unless `copyVariant="outline"`, for a copy that is the point of the box). Don't copy their class strings.
- **A dashboard page** is `PageShell` from `@/shared/ui`: it renders the `<main>`, the page padding, the `Container` (left-aligned, at most 1,200 px) and the `PageHeader`, so a page sets neither its padding nor its title's size. `PageHeader` is compact: the `title`, an optional one-line `description` in the user's words (what the page is for, sentence case, no notes on how Relay works inside), an optional `status` beside the title (a badge and its announcer) and the page's primary `action` on the right (New import on Products and Imports). A page whose title waits on its data (job details, a pipeline) or depends on an answer (admin API keys) leaves `title` out and renders `PageHeader` inside; its loading shell is a `PageShell` too. A nested page doesn't add a back link: the top bar's breadcrumbs lead back (`src/widgets/app-shell/lib/breadcrumbs-for.ts`). Sign in and Register are not dashboard pages: each renders `AuthShell` (`@/widgets/auth-shell`) with its `title`, which gives it the `<main>`, the logo, the title as the `H1` and, from 1,024 px, a quiet panel on what Relay does (the logo's line drawn large, its amber point the only amber), all rendered on the server. The page's own content (notices, form, link) goes in as `children`, which the shell shows only once the session is known to be signed out (`RedirectIfSignedIn`).
- **A panel** is the one surface style for content on a page: `Panel` (a 1 px line, 10 px corners, the card surface, no shadow), with `PanelHeader` (`title` as an `H2`, `description`, an optional `status` beside the title (a badge and its announcer), `action`), `PanelToolbar` (filters and search), `PanelBody` and `PanelFooter` (Load more; it folds away once its button has gone). A list's table sits edge to edge inside its panel, the filter bar in the toolbar and Load more in the footer: the list widgets (`JobsTable`, `DeadLettersTable`) already put their Load more in a `PanelFooter`, so their page wraps them in a `Panel`.
- **A titled section of a page** is always `SectionCard`, never a `Panel as="section"` with a `PanelHeader` built by hand. It is a `Panel` that is itself the `section`, named by its `title` (an `H2` with `headingId`), with `PanelHeader`'s optional `description`, `status` and `action`; everything in it takes the body size (14/20). Its content sits in a padded `PanelBody` (`contentClassName` for another gap). `flush` puts the content straight in the card instead, for a table that runs edge to edge or for rows that bring their own padding and rules (a `PanelBody`, a `FactList` with `border-t`, a `details`); a flush card with nothing in it drops its header's rule. `className` goes on the section (its place in the page's grid), `headerClassName` on the header. A section whose state changes (the overview's latest pipeline) renders one `SectionCard` and swaps its props and children, so the region and its name stay.
- **`Panel` without `SectionCard`** is only for what isn't one titled section: a list page's table between its toolbar and its footer (Jobs, Products, Pipelines, Imports, Failed jobs), a surface under a title it doesn't own (the pipeline page's track under its `PageHeader`, the upload panel), a section whose name isn't shown (the overview's figures: `Panel as="section"` named by a visually hidden `H2`), a panel of several titled parts (Account's rows; the admin API keys' revoke row between the filters and the table, a `section` with a `PanelHeader` inside the `Panel`) and a loading shell.
- **Labelled values**, a label over or beside each value, are a `FactList` (a `dl`, each label a `dt` and each value a `dd`) in one of three layouts: `layout="grid"` (the default; `columns="wide-first"` gives the first fact two of four columns, `wide` a whole row) or `layout="rows"` (label beside value, ruled) for details; `layout="figures"` for a few counts shown large in a wrapping row (a job's result). `FactListSkeleton` stands in for a grid.
- **A number shown large** is `Figure`, in a fact list or not: semibold, tabular, `text-body-xl` on a 30 px line of its own (`size="lg"` for the overview's strip, 28 px on 32), and `tone="destructive"` when the number is bad (failed or invalid rows above 0, usage past a limit). In `layout="figures"` each value is given as it is: a `Figure`, or a mono `Text` for a value that is code (a charge reference). The usage meter's count is a `Figure` too, without a list. Don't restyle a `Text` to look like one.
- **A table row** names its subject in ink (`TextLink tone="ink" underline="hover"`, or `font-medium text-foreground`): the job's type, the product's name. Its other links stay cobalt (View pipeline), so the eye finds the row first and the actions second. Column heads are muted sentence case, from `TableColumnsHeader`. A "View …" link never ends in an arrow.
- **An "Any …" filter** over a fixed set of values is `FilterSelect` (`label`, `anyLabel`, `values`, `labels`, `value`, `onChange` with `null` for "Any"); it holds the sentinel Radix Select needs for "no filter". For a one-line toolbar, `labelPosition="inside"` writes the label in the trigger before the value ("Category Any") and outlines a set filter in `primary-text`; the label element still names it, visually hidden.
- **Clear filters**, in a filter bar or a no-match empty state, is `ClearFiltersButton` (`onClick`, `disabled`): it carries the copy and the focus rescue for when clearing removes it.
- **A list table** names its columns once and passes them to `TableColumnsHeader` and, while the first page loads, to `TableSkeleton` (with its `loadingLabel`, "Loading jobs…"). A table with a select-all box puts it in `TableColumnsHeader`'s `leading` cell and gives `TableSkeleton` `hasLeadingColumn`, so the placeholder keeps the same columns. A column whose cells align right (a price) is named `{ label, align: 'right' }`, so its head aligns with them. What a filter change reads out through `ResultsAnnouncer` is `formatShownCount(count, hasMore, { one, other })` ("20 jobs shown, more to load.", "No jobs to show."). Any other noun after a count is `nounFor(count, { one, other })`, its two forms kept with the page's copy.
- **A table on a small screen** keeps every column and scrolls sideways inside its own box, never the page. `Table` puts it in that box (`data-slot="table-container"`: full width, `overflow-x-auto`), so a page only keeps the boxes around it as wide as the screen: `Panel` is `min-w-0`, a grid around a panel uses a `grid-cols-*` track (`minmax(0, 1fr)`; the implicit `auto` track grows to the table's width) and a flex row gives the panel `min-w-0`. Don't hide columns on a phone, wrap the table in `overflow-hidden` (that cuts columns off instead of scrolling them) or squeeze it with `table-fixed`; cells stay on one line (`whitespace-nowrap`), and a long name is cut short only where it already is on a desktop (the product's). A phone draws no scrollbar, so the box shades each edge it can still scroll past (`scroll-shadow-x` in `globals.css`): driven by the box's own scroll, it shows nothing on a table that fits, nor in a browser without scroll-driven animations. A table with no link, button or checkbox in it passes `scrollRegionLabel`, which makes the box a named region and a Tab stop, the keyboard's only way to scroll it; one with controls doesn't, as Tab brings each control into view.
- **Any other loading placeholder** puts `LoadingAnnouncer` (`label`, "Loading job…") beside its `aria-hidden` shapes, as `TableSkeleton` does. Its status region mounts empty and gets the label after mount, since screen readers skip a region that arrives with its text; nothing around it is `aria-busy`, which holds a live region's changes back.
- **A status with a detail** (a failure reason, an attempt line) is `StatusBadge` (`label`, `tone`, `detail`, `detailAs`). `detailAs="text"` writes the detail under the badge; `"tooltip"` keeps a table row short: the badge stays text, not a control, screen readers read the detail with the label, and a hover shows it. A tap or click on it goes to the row, so write the detail out wherever the row opens.
- **A relative time** ("3 minutes ago", the date and time in a tooltip) is `RelativeTime`: it moves on by itself each minute. Text that builds on `formatRelativeTime` elsewhere, such as a row's hidden name, needs `useNow(RELATIVE_TIME_REFRESH_MS)` in its component, or it stays as first rendered. `useNow` runs one timer per interval for every reader.
- **A button that keeps focus while it waits** gets `aria-disabled` instead of `disabled`. `Button` styles `aria-disabled` like `disabled` and ignores a press while it is set (no `onClick`, no submit), so the caller adds no class for it; its handler still guards the second press of a double click, which can land before the re-render.
- **`cn()` + `cva()` for variants.** New components compose class names with `cn()` (from `@/shared/lib`) and express variants with `cva()`, matching the existing `shared/ui` primitives — don't hand-roll conditional class strings. `cn` is the only class-merging helper (`clsx` + `tailwind-merge`).

### Adding a shadcn primitive

One primitive at a time:

1. `npx plop shared-ui <name>` — the folder, its barrel and the `@/shared/ui`
   export.
2. `npx shadcn add <name>` (the `radix-nova` style in `components.json`), then
   move the flat file it writes over the placeholder in
   `src/shared/ui/<name>/<name>.tsx`; import siblings relatively; add
   `'use client'` where Radix holds state.
3. **Fix the `cn` import.** The registry imports `cn` from an npm package named
   `cn` and installs it: point the import at `@/shared/lib` and
   `npm uninstall cn`. A second class-merging library is not allowed.
4. Adapt `buttonVariants({ variant: … })` calls to the kit's `variant` ×
   `color` `Button`, swap arbitrary values for token classes, and review the
   `globals.css` and `package.json` diffs.
5. Never add `dialog` or `alert-dialog`: dialogs reuse `Modal`.

### Why

Tokens keep light/dark theming and the design system coherent; a raw hex value silently opts out of both. Routing UI through `Text`/`H1` means one place controls the type scale. These are enforced only by review (not lint), so they live here as the reference and are summarized — not re-specified — in CLAUDE.md and the skill.

---

## Tests

The full guide is the `test-writer` agent
([`.claude/agents/test-writer.md`](../.claude/agents/test-writer.md)). The rules
every test follows:

- Name tests WHEN → THEN; place them beside the code they cover.
- Mock the network with MSW at the network boundary, per test, with
  `server.use(...)` and the envelope helpers in `src/shared/api/msw`. Never mock
  `fetch` or the RTK Query client. `src/shared/api/msw/handlers.ts` holds only
  shared defaults.
- Use a real store (`renderWithProviders`, `renderHookWithProviders` from
  `@/__tests__/test-utils`), never a mocked one.

The harness (C10), all from `@/__tests__/test-utils` unless named:

| Need                          | Use                                                                                                                                                                                                                |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Render with the app's wiring  | `renderWithProviders(ui, { preloadedState, store, searchParams, onUrlUpdate, withModal })`: a real store from `makeStore`, the nuqs testing adapter, `ModalProvider` + `ModalRenderer` on request                  |
| A signed-in store             | `preloadedState: signedInState(viewer?)`                                                                                                                                                                           |
| An API answer                 | ``server.use(http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () => ok(page([job()], null))))`` with `ok`, `fail(status, code, message, { details, headers })`, `page`, `apiUrl`, `sessionUrl` from `@/shared/api/msw` |
| A `GET /products` page        | `pageWithTotal(items)` for the only page; `pageWithTotal(items, nextCursor, total)` for one of several, `total` being the whole match count, the same on every page                                                |
| Data                          | factories from `@/__tests__/fixtures`: `job({ type, status })`, `pipeline`, `product`, `apiKey`, `uploadSlip`, `viewer`, …, shaped like the API's real answers, with made-up values                                |
| Cross-tab lock                | a fake `navigator.locks` is installed before each jsdom test; `removeLocks()` takes it away (the no-locks path)                                                                                                    |
| The socket                    | `vi.mock('socket.io-client', () => import('@/__tests__/mocks/socket-io-client'))`, then `lastFakeSocket()` and its `simulate*` helpers; reconnect events fire on its Manager, as in the library                    |
| `FormData` field order (node) | `await installNodeFormData()`                                                                                                                                                                                      |
| An answer held, or let land   | `deferred<T>()` (a promise and its `resolve`) and `settle()` (50 ms; `await act(settle)` when React renders meanwhile) from `@/__tests__/async`, never a local copy                                                |
| A 429 countdown run forward   | `await waitForCountdown()` from `@/__tests__/async` before the first `vi.advanceTimersByTime` (fake `setInterval`, real `setTimeout`) that moves a countdown an answer started (below)                             |
| Answers in turn               | `const next = inSequence(answers)` and `next()` per request (the last answer repeats), with the `Answer` type, from `@/__tests__/sequence`, never a local copy                                                     |
| API key tests                 | `answerList`, `LOST_ANSWERS` (outcome unknown), `spyOnOutputs()` and `TOAST_METHODS` (where a secret could leak) from `@/__tests__/api-keys`, never a local copy                                                   |
| Products' sent batches        | `keepLost`, `todo`, `skus` and `serveJobs` (a lost-answer batch kept, products to send, their SKUs, Relay's job list) from `@/__tests__/product-batches`, never a local copy                                       |
| A file the page saves         | `stubDownloads()` from `@/__tests__/downloads`: fake object URLs and recorded `<a download>` clicks (`saved`, `revoked`, `savedText(file)`); fake `setTimeout`, or the 40 s revoke outlives the test               |

A countdown an answer started (a 429 awaited with `findBy*`, `waitFor` or user-event) starts its
interval in an effect, which can still be pending once its message shows, so a clock moved at once
can find nothing to tick. `waitForCountdown()` waits for the countdown's own 250 ms interval, not
for any timer: jsdom's animation frames, which RTK's batched notifications use, and a relative
time's clock run on the fake `setInterval` too. A countdown started inside `act` (`render`,
`rerender`, `renderHook` then `act(() => start())`, `await act(() => …)` around the request) needs
none: `act` runs effects before it returns. Later clock moves in the same test need none either.

After each test the setup resets the handlers, the token holder, the in-flight refresh, the job
events kept for a job not yet cached, Products' per-tab record of sends and its settling timers
(`resetProductBatchesForTests`), the socket mock and every `vi.stubGlobal`, so stub globals per
test. A request no handler answers fails the test even when the code catches the error.

Every Relay API request MSW answers, and every answer it gives, is also checked against Relay's
OpenAPI document, kept in `src/shared/api/msw/relay-openapi.json`, in jsdom and node tests alike:

- the request: the route and method must be published, the path and query parameters must match
  their schemas (a query parameter the route doesn't declare fails: Relay's are strict; one sent
  several times is checked as an array, and fails unless its schema takes one), a JSON body
  must match the route's body schema (a body where the route takes none fails too), and a required
  header such as `Idempotency-Key` must be there and not blank;
- the answer: a success must have the documented status, and a JSON body must match that status's
  schema (`default` for an error).

A mismatch fails the test with the method, the URL and what is wrong: fix the test (send what the
app sends; the `@/__tests__/fixtures` factories already match), or the app when it is the app that
builds the request. Not checked: the `/admin/*` routes, which Relay leaves out of its document; the
app's own `/api/session/*` routes; other origins; a request no handler answers (it fails the test
anyway); error bodies that aren't JSON; the `Authorization` header. A test that sends an
off-contract request on purpose calls `expectOffContractRequest('why')`, one that sends an
off-contract answer `expectOffContractAnswer('why')`, both from `@/shared/api/msw` (in the
resolver, when only some rows of an `it.each` need it); each then fails if nothing on its side was
off-contract. When Relay's routes, requests or answers change, run `npm run contract:update` against
the running API and commit the new snapshot with the tests it makes you fix.

- Strict Mode: pass `{ reactStrictMode: true }` to `renderWithProviders`. A `<StrictMode>` nested
  inside the wrapper doesn't run effects twice here, so such a test passes even when the code
  double-fires.
- A toast shows its text at opacity 0 and turns visible one render later (Sonner's mount
  effect): check it with `await waitFor(() => expect(screen.getByText(…)).toBeVisible())`, not
  with `toBeVisible()` on what a `findBy…` returned.
- Server code (the session route handlers, `proxy.ts`) runs under the
  `// @vitest-environment node` docblock, with a real `NextRequest`.
  `npx plop test <path> <Export> node` scaffolds that variant (`.test.ts`, the
  docblock first); without `node` it scaffolds a component test
  (`.test.tsx`, `renderWithProviders`).
- End-to-end journeys are Playwright specs in `e2e/`, run in Chromium, Firefox
  and WebKit against the **real** API ([ADR 0006](adr/0006-playwright-for-e2e.md)).
  The `account` fixture (`e2e/support/fixtures.ts`) registers a fresh account per
  test, `relay` signs it in to the API for setup (jobs, keys) with a Bearer
  token, and `signIn(page, account)` posts to `/api/session/login` with the
  app's `Origin`, so each browser context holds its own single-use refresh
  token: never share a `storageState` or cookie jar between tests.
  `page.route` / `page.routeWebSocket` only force a failure the real API can't
  be made to produce (a 503, a lost answer, the socket blocked), never a normal
  answer. Assert by role and accessible name, with the page doc's copy; wait on
  UI state, never on a fixed delay. Accessibility is `e2e/a11y.spec.ts`: axe
  with the WCAG 2.2 AA tags on every page, light and dark, in Chromium
  (`expectNoAxeViolations` in `e2e/support/axe.ts`, which a journey also calls
  for a page only it can reach).
