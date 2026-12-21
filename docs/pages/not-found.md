---
routes:
  - /_not-found
page: not-found
status: real
---

# Page not found

## Purpose

Tells someone who opened an address the dashboard doesn't have (a mistyped link, an old bookmark,
a page that moved) that there is nothing there, and gives them one way back.

## Access

Anyone who reaches an address no page matches. Signed-in users, whatever their role, see it inside
the dashboard, with the navigation, the theme switch and the user menu around it. It also shows for
a page that exists but is switched off in this dashboard: **Playground**, in a dashboard built
without test jobs.

A visitor who never signed in in this browser is sent to Sign in first, as on every dashboard page,
and comes back to the address afterwards, where this page shows. A visitor whose session has ended,
or who opens an address the dashboard never checks for a sign-in (one that looks like a file name,
or sits under the sign-in or sign-up page), sees this page without the navigation.

## User flows

### Find the way back

- **Starts from:** an address the dashboard doesn't have.
- **Goal:** get back to a page that works.
- **Steps:** read the message → press **Back to Overview**, or pick a page in the navigation.
- **Result:** Overview opens (after Sign in, for a signed-out visitor).
- **Next:** Overview, or any page in the navigation.
- **Blocked when:** —

## What's on the page

The title "Page not found", the sentence "The page you're looking for doesn't exist, or it was
moved." under it, and the link **Back to Overview**. The spacing and the title's size are those of
every dashboard page. Signed in, the navigation and the top bar sit around it, with no entry
highlighted unless the address sits under a section (an unknown address under Jobs highlights
Jobs); signed out, the page stands alone. Nothing is read from Relay, so the page has no
loading or error state of its own.

The browser tab reads "Page not found · Relay". The address answers as missing, so browsers, link
checkers and search engines treat it as a page that doesn't exist.

## States & messages

| State                 | When                                                                                                  | What the user sees                                                                                                              |
| --------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Loading               | the page opens or is reloaded, until the session is known; signed in, until the navigation has loaded | "Loading..." with a spinner over the whole page                                                                                 |
| Not found, signed in  | signed in, at an address the dashboard doesn't have                                                   | "Page not found" — "The page you're looking for doesn't exist, or it was moved." and **Back to Overview**, inside the dashboard |
| Not found, signed out | the session has ended, or the address is one the dashboard never checks                               | the same message and link, without the navigation                                                                               |
| Navigation not loaded | signed in, and the navigation's code failed to download                                               | the same message and link, without the navigation                                                                               |
| Sign in first         | never signed in in this browser, at an address the dashboard checks                                   | Sign in; after signing in, this page                                                                                            |

## Known limitations

- A switched-off **Playground** shows this page, but its address still answers as an ordinary page
  to browsers, link checkers and search engines.
- A job or pipeline that doesn't exist shows "Job not found" or "Pipeline not found" inside its own
  page, not this page: the address is a real page, and only Relay knows whether the job exists.

## For developers

- **Code:** `src/_pages/not-found` — `NotFoundContent` (`PageShell` titled
  `PAGE_TITLES.NOT_FOUND`, the sentence, and a `TextLink` to `ROUTING_PATH.HOME`), and
  `NotFoundPage`, a client component that wraps it in `AppShell` (`src/widgets/app-shell`) when
  `selectSessionStatus` is `signed-in`. Route files: `app/not-found.tsx` renders `NotFoundPage`;
  `app/(dashboard)/not-found.tsx` renders `NotFoundContent` alone.
- **The shell loads on demand:** `NotFoundPage` imports `AppShell` with `next/dynamic`
  (`ssr: false`, `PageLoading` while it loads). Next ships the root not-found's client code with
  every route's first load, `/login` and `/register` included, so a static import put the whole
  dashboard shell (its menus, Radix and floating-ui) on the sign-in pages. Signed in, the 404 keeps
  the loader a moment longer while the shell's chunk arrives. If that chunk fails, the loader
  resolves to the page without the shell: in the App Router `next/dynamic` is `React.lazy`, so a
  rejection would reach `AppProvider`'s error boundary and stay cached for every later 404 in the
  tab. The tests load `next/dynamic` from `next/dist/shared/lib/app-dynamic`, since Vitest
  resolves the Pages Router's.
- **Why two route files:** Next answers `404` only for an unmatched URL, rendered as its
  `/_not-found` route under the root layout, outside the `(dashboard)` layout, so `NotFoundPage`
  brings the shell itself. A page's `notFound()` (or a catch-all route calling it) answers `200`:
  `SessionGate` never renders a dashboard route's content on the server, so the server never meets the throw. A
  production build confirmed both: a dashboard catch-all served this page with `200` and no
  `noindex`, as does `/playground` with test jobs off. In the browser, a dashboard page's
  `notFound()` is caught inside the dashboard layout, by the `(dashboard)` group's not-found, which
  therefore renders the content without a shell. Without `app/(dashboard)/not-found.tsx`, Next's
  build (Turbopack) gives the group the root's not-found, and the sidebar and top bar showed twice.
- **Title:** `app/not-found.tsx` exports `PAGE_TITLES.NOT_FOUND`, which Next reads for
  `/_not-found`. A page's `notFound()` keeps the page's own `metadata` instead, so
  `app/(dashboard)/playground/page.tsx` switches its title with the flag. `NOT_FOUND` is in
  `PAGE_TITLES` with no `ROUTING_PATH` entry; `app/page-titles.test.ts` checks every not-found file
  reads it.
- **Signed out:** `proxy.ts` is unchanged: it sends a page load without the session cookie to
  `/login` with the address as the return path. What it lets through (a stale cookie, and the paths
  its matcher skips: `/api/…`, `/login/…`, `/register/…`, `/opengraph-image/…`, `/samples/…`,
  anything with a dot)
  reaches this page with the session `signed-out`, so it renders without the shell.
- **Data:** none. `SessionGate`'s start-up refresh (`POST /api/session/refresh`) runs on every page
  load, this one included; without a cookie the dashboard's own server answers it and never calls
  Relay. Signed in, the realtime socket runs as on every page.
