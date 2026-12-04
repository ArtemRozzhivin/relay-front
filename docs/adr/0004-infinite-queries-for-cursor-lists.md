# 0004 · Cursor lists are RTK Query infinite queries, keyed by their filters, without `maxPages`

- **Status:** accepted
- **Date:** 2026-12-04
- **Decided by:** the lead (plan decision L3), on spike S1's evidence (F0.5)
- **Specs:** [`docs/specs/realtime.md`](../specs/realtime.md) (what an invalidation costs)

## Context

Every Relay cursor list — all but `GET /api-keys`, a plain array (`docs/relay/api.md:117`,
`relay-api/src/api-keys/api-keys.controller.ts:38-41`) — answers `{ items, nextCursor }`: an opaque
cursor that only moves forward, the last page's being `null`, with no total, offset or page number
(`docs/relay/api.md:106-117`; `relay-api/src/common/pagination/cursor.ts:69-81`). The next page must use the same filters, but the
API doesn't check that: a cursor is unsigned and only shape-checked, so one taken from the same list
under other filters is accepted and pages from its position (AD4,
`relay-api/src/common/pagination/cursor.ts:14-20, 37-60`). Every query schema is strict, and an empty
value is a `400` (`docs/relay/api.md:46-48`).

The dashboard's cursor lists — jobs, dead letters, products, admin API keys — need "Load more",
rows patched live by socket events (realtime.md R4), and refetching by tag. RTK Query 2.12 (the
installed version) has `build.infiniteQuery`, but nobody had run it here, so spike S1 tested it
against MSW before the contracts froze (`docs/IMPLEMENTATION_PLAN.md` → F0.5 Results, 2026-12-04):

- `build.infiniteQuery` works with `initialPageParam: null` and
  `getNextPageParam: (last) => last.nextCursor`; `hasNextPage` tests `!= null`. `query` receives
  `{ queryArg, pageParam }`.
- `updateQueryData` drafts are `{ pages, pageParams }`; `selectCachedArgsForQuery` works on an
  infinite endpoint; each filter argument is its own cache entry.
- One invalidation (or `refetch()`) of a three-page list costs **three sequential requests**,
  re-chained from the first page with no duplicates. The old pages stay until all succeed, and a
  failure keeps them.
- `maxPages` is ruled out: past the limit it drops the first page — in a newest-first list, the
  newest jobs — and fetching it back needs a backward cursor, which Relay's lists don't have.
- `fetchBaseQuery` drops `undefined` parameters but sends `null` as the text `cursor=null`.

## Decision

- Every cursor list is a `build.infiniteQuery` with `initialPageParam: null` and
  `getNextPageParam: (last) => last.nextCursor`, and no `getPreviousPageParam`.
- The filters are the `queryArg`, so each filter set is its own cache entry and a filter change
  starts from the first page with no cursor (AD4).
- `query({ queryArg, pageParam })` builds its parameters with
  `compactParams({ ...queryArg, cursor: pageParam })`, which drops `undefined`, `null` and `''`.
- A cursor list provides one list-level tag — `{ type, id: 'LIST' }`, or `{ApiKey,'ADMIN_LIST'}`
  for the admin keys (realtime.md, tag contract) — never per-item tags.
- No `maxPages`.
- Shaped hooks flatten the pages and hide the cursor: `useJobs(filters, { limit })` →
  `{ jobs, hasMore, loadMore, isLoading, isLoadingMore, error, refetch }` (F3.1), and the other lists
  alike. The endpoint generator gains an `infinite` kind (F1.12).

## Alternatives considered

- **Hand-accumulated cursors on a plain query** (`serializeQueryArgs` without the cursor, `merge`
  appending pages, `forceRefetch` when the cursor changes — RTK's pattern before infinite queries).
  An invalidation refetches only the latest cursor's page and merges it, duplicating or losing rows;
  resetting on a filter change is hand-written. It was the fallback had S1 failed.
- **A lazy query per page, accumulated in component state.** Pages vanish on unmount, and events
  can't patch them through the cache.
- **`maxPages` to cap what a refetch costs.** It drops the newest page and needs a backward cursor.
- **Numbered pages.** The API has none.

## Consequences

- A filter change can never send a cursor from another filter set.
- Events patch rows through `updateQueryData` on `{ pages, pageParams }`, finding each entry with
  `selectCachedArgsForQuery`.
- A failed refetch keeps the loaded pages: a `429` doesn't blank a list.
- One invalidation of a list with N loaded pages costs N sequential requests. Hence the per-page
  invalidation window of realtime.md (L26) and no per-item tags on lists; a user who loads 50 pages
  makes that list refresh at most every 50 s. A cap on loaded pages would be a CCR (R5).
- Every list builds its parameters through `compactParams`, or a `null` cursor becomes a `400`.
- Tests seed infinite caches through `initiate` against MSW, and the generator, hooks and fixtures
  carry the infinite shape (F1.9, F1.12).
