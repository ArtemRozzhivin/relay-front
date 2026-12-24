# Relay — wiring the dashboard to the API

How the browser signs in and stays signed in, listens for live updates, uploads a CSV, and shows
downloads and images, and what changes once both apps are deployed. Each part names what the API
does, then what the dashboard must do about it. Routes and shapes are in [api.md](api.md).

The dashboard is a **client-rendered app behind sign-in**. The API knows the user only by a token
held in the browser's memory, so Server Components can't fetch the user's data: pages fetch with
RTK Query on the client. Server code in this repo is limited to the session route handlers below.

---

## 1. Session

### What the API offers

- `POST /auth/login` → `{ accessToken, refreshToken, user }`, in the JSON body. **No cookies**: the
  API never sets or reads one.
- The **access token** is a JWT that lasts **15 minutes**, sent as `Authorization: Bearer …`.
- The **refresh token** lasts 30 days and **works once**: `POST /auth/refresh { refreshToken }`
  spends it and answers with a new `{ accessToken, refreshToken }` — **without the user**, and
  there is no `/auth/me`. The access token's payload holds `{ sub, email, role }`.
  - Two refreshes with the same token at the same moment: one succeeds, the other gets
    `401 INVALID_REFRESH_TOKEN`. The winner's new token stays valid.
  - If a refresh's answer is lost after the API committed it (the tab closed mid-request), that
    session is gone.
- `POST /auth/logout` (with the access token) revokes **every** refresh token of the account. Access
  tokens already issued stay valid until they expire (step 5 below).
- `401 UNAUTHORIZED` = the access token is missing, bad or expired: refresh, then retry.
  `401 INVALID_CREDENTIALS` and `401 INVALID_REFRESH_TOKEN` are final: never refresh on those.

### What the dashboard does

Keep the **access token in memory only** and the **refresh token in an httpOnly cookie** that only
this app's own server code can read. A script on the page can then never read a token that outlives
the tab.

**1. Three Next route handlers** under `/app/api/session/` own the cookie. They run on the Next
server and call the API server-to-server. Their logic belongs in a slice, not in the route file
(FSD: the route file stays thin, as pages do).

| Handler                     | Does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/session/login`   | Body `{ email, password }` → API `POST /auth/login` → set the cookie → answer `{ accessToken, user }`. Pass the API's error through unchanged (status, envelope, and the `Retry-After` header of a `429`).                                                                                                                                                                                                                                                                                                           |
| `POST /api/session/refresh` | Read the cookie → API `POST /auth/refresh` → set the new cookie → answer `{ accessToken, user }`, with `user` = `{ id: sub, email, role }` decoded from the new access token's payload (the API returns no user here). No cookie → `401 INVALID_REFRESH_TOKEN` without calling the API and without a `Set-Cookie`; an API `401` → clear the cookie and answer `401`. A `429` (pass `Retry-After` on), any other API status or no answer → **keep the cookie** and answer `429`/`503`: the session may still be good. |
| `POST /api/session/logout`  | Forward the browser's `Authorization` header to API `POST /auth/logout`. If the API answers `401` (the access token expired), refresh with the cookie's token and log out with the new access token: otherwise nothing is revoked. Then **always** clear the cookie, and answer `204` only when an API logout answered `204`; anything else → `200 { revoked: false }`, so the UI can say other devices weren't signed out.                                                                                          |

- **Bodies** (plan, Lead decision L6): a success is bare `{ accessToken, user }` (logout's is a
  `204` with no body, or `200 { revoked: false }`), no envelope, and never holds the refresh
  token. Every error is a Relay envelope
  (`{ success: false, error: { code, message }, requestId }`), so one error parser reads every
  answer. On login the API's errors pass through unchanged (status,
  envelope, and a `429`'s `Retry-After`). On refresh only the API's `401` and `429` pass through;
  anything else is `503` with the cookie kept. Logout passes no API error on: `204` when the API
  revoked, else `200 { revoked: false }`. The handler builds its own, in the same shape with a
  generated `requestId`, for: a missing or foreign `Origin` → `403 FORBIDDEN`;
  no answer from the API on login or refresh, or any API status but `401` and `429` on refresh →
  `503 SERVICE_UNAVAILABLE`; a login body over 60 000 bytes → `413 PAYLOAD_TOO_LARGE`, without
  calling the API; refresh with no cookie → `401 INVALID_REFRESH_TOKEN`, without calling
  the API and without a `Set-Cookie`.
- Cookie: `relay_rt` (`__Host-relay_rt` in production), `HttpOnly; SameSite=Lax; Path=/; Secure`
  in production, never a `Domain`, `Max-Age` = the refresh token's `exp` minus now (decode the JWT's payload; don't
  verify it, the API does).
- Refuse a request to these handlers whose `Origin` isn't the app's own.
- **Register** needs no handler: the browser calls API `POST /auth/register` directly (it returns
  no tokens), then signs in through `/api/session/login`.
- Rate limits: the API limits sign-in and refresh per **address**. Through these handlers every
  user comes from the Next server's address, so all users share 10 sign-ins and 60 refreshes a
  minute (register, called from the browser, counts each user's own address). Locally it doesn't
  matter. Deployed, it
  can't be fixed from this side: the API's Caddy drops any `X-Forwarded-For` a caller sends
  ([§5](#5-deployment)). Keep the start-up refresh to one per tab, and handle a `429` from these
  handlers as "try again shortly", never as signed out.

**2. One refresh at a time, in every tab.** All tabs share one cookie, so two tabs refreshing at once
would spend the same token twice. Wrap every refresh in a Web Lock, and share one promise within a
tab:

```ts
type SignedIn = { accessToken: string; user: User };
// 'signed-out': the session is gone. 'unavailable': try again later (429, 5xx, offline).
type RefreshResult = SignedIn | 'signed-out' | 'unavailable';
let inFlight: Promise<RefreshResult> | null = null;

export const refreshSession = () => {
	inFlight ??= navigator.locks
		.request('relay-refresh', async (): Promise<RefreshResult> => {
			const res = await fetch('/api/session/refresh', { method: 'POST' }).catch(
				() => null,
			);
			if (res?.ok) return (await res.json()) as SignedIn; // never holds the refresh token
			return res?.status === 401 ? 'signed-out' : 'unavailable';
		})
		.finally(() => {
			inFlight = null;
		});
	return inFlight;
};
```

`navigator.locks` exists only in a secure context: `http://localhost` or HTTPS. A deployed
dashboard must be served over HTTPS.

Because the lock serialises refreshes, the second tab runs after the first has stored the new
cookie, and spends that one. On sign-out, post `signed-out` on a `BroadcastChannel('relay-auth')`
so every tab returns to the sign-in page. **Only `signed-out` is broadcast** (plan, Lead decision
L8): the new access token is not, so no token travels between tabs, and each tab refreshes for
itself under the lock.

**3. `baseQuery` with re-authentication** in `@/shared/api`:

- `prepareHeaders` adds `Authorization: Bearer <accessToken>` from the in-memory token. The token
  holder (a get/set/subscribe module) lives in `@/shared/api` too, since `shared` can't import
  from `entities`; the session entity writes to it.
- On an answer with status 401 **and** `error.code === 'UNAUTHORIZED'`: call `refreshSession()`,
  and if it returns a session, retry the request once. `'signed-out'`: clear the session and send
  the user to sign-in. `'unavailable'`: fail this request as a network error and keep the user
  signed in.
- Also refresh **ahead of time**, so most requests never meet a 401: 60 seconds before the token's
  lifetime (`exp − iat`) runs out, counted from when the tab received it, and never earlier than
  half the lifetime. Comparing `exp` with the browser's clock would misfire on a clock that's off.
- On app start, call `refreshSession()` once: a session means signed in (and it carries the
  decoded `user`), `'signed-out'` means signed out, `'unavailable'` means "Can't reach Relay" with
  a retry button (not the sign-in page). Show a full-page loader until it answers; on sign-in and
  register the dashboard shows the page's logo, title and brand panel at once (rendered on the
  server) and keeps the loader in the form's place instead.

**4. Guarding pages.** Next's request interceptor (`proxy.ts` in Next 16, formerly
`middleware.ts`; check the installed version) may redirect to `/login` when the `relay_rt` cookie
(`__Host-relay_rt` in production) is **absent**, to avoid a flash of the dashboard. It must never
call the API or refresh: the cookie's token would be spent and the new one lost. The real check is
the client's start-up refresh. Never refresh in a Server Component or during render either, for the
same reason.

**5. Signing out.** Call `/api/session/logout` **inside the `relay-refresh` lock** (plan, Lead
decision L7: a refresh in the middle of a logout would mint a token after the revocation), drop the
access token, `api.util.resetApiState()`, disconnect the socket (the server won't), broadcast
`signed-out`, and go to `/login`.

Logout revokes every refresh token of the account (`relay-api/src/auth/auth.service.ts:96-98`),
but an access token is checked only by its signature and `exp`
(`relay-api/src/auth/guards/jwt-auth.guard.ts:41-52`), and a socket only when it connects
(`relay-api/src/events/events.gateway.ts:44-64`). So this browser is signed out at once, and another device
at its next refresh: within the access token's lifetime, 15 minutes by default
(`relay-api/src/config/env.schema.ts:101`). Say exactly that in the UI: "Sign out (all devices)", with
"Other devices are signed out within 15 minutes." When the handler answers `200 { revoked: false }`
the API didn't revoke anything: say so, since other devices stay signed in.

What the dashboard does, step by step and in every failure, is specified in
[`docs/specs/session.md`](../specs/session.md): it is the most failure-prone flow in the app.

---

## 2. Realtime

### What the API offers

- Socket.IO 4.8 on the API's own address, **namespace `/events`**, default path.
- The access token goes in the handshake's `auth.token`, without `Bearer`. A missing, bad or
  expired token — or an API key, which the socket never accepts — fails the connection with
  `connect_error` whose `message` is `'unauthorized'`.
- Its CORS uses the same `CORS_ORIGINS` as the HTTP routes. It binds only socket.io's polling
  requests (a WebSocket upgrade isn't subject to CORS), which is how the connection starts, so an
  origin missing from the list shows up as a `connect_error` too.
- The token is checked **only when connecting**. A connected socket outlives its token and a
  logout, but a **reconnect** checks it again.
- The server puts each socket in its account's room, and sends one event, **`job.updated`**, for
  every status, progress or cancel-request change to a job of the account, including jobs a script
  started with an API key. A pipeline's batches and summary job are created silently: their first
  event is usually when a worker starts them (`RUNNING`), but a batch cancelled before a worker
  claims it fires `CANCELLED` first, and a still-queued batch or summary job that the stranded-job
  sweep gives up on fires `DEAD_LETTERED` first (`relay-api/src/worker/jobs.processor.ts:95-100`,
  `src/jobs/api/jobs.service.ts:416-422`, `src/worker/stranded-job.sweeper.ts:190-197, 210-211`).
  Either way it is a job the cache doesn't hold yet.

```ts
type JobUpdated = {
	id: string;
	type: JobType; // since 2026-12-15
	pipelineId: string | null; // since 2026-12-15; null outside a pipeline
	status: JobStatus;
	attempts: number;
	result?: JobResult; // absent means null
	error?: Job['error']; // absent means null
	progress?: Job['progress']; // absent means null
	cancelRequested?: true; // absent means false
	updatedAt: string;
};
```

- The event names the job's `type` and its `pipelineId` (relay-api `297c598`, 2026-12-15). It has
  no timestamp but `updatedAt`, and no `modelUsage`. The dashboard types both as optional and falls
  back to the cached type, so it still works against an API without them.

- It fires on every status change, on a cancel request, and on progress (progress at most twice
  a second per job). A bulk retry fires one per job it re-drove.
- **Delivery is best-effort.** An event sent while the tab was disconnected is gone, and events
  can arrive out of order (the API and the worker both write a job). Keep the copy with the newer
  `updatedAt`. `GET /jobs/:id` is the truth.
- The server sends nothing else and listens to nothing: no rooms to join, no messages to emit.
- There are **no pipeline or product events**: a pipeline changes when its jobs do.

### What the dashboard does

- Add `socket.io-client@4.8.x` (matching the server). Open **one socket per tab**, after sign-in,
  from a provider in `src/app`. Connect straight to `NEXT_PUBLIC_API_URL`, never through a Next
  rewrite. Leave `withCredentials` off and the default path and transports (polling, then
  WebSocket).
- Pass `auth` as a **function**, so every reconnect sends the current token. A fixed object fails
  the first reconnect after 15 minutes, and socket.io-client doesn't retry a refused handshake.
- **Connecting**, as the realtime provider in `src/app/providers` does it. Every listener, timer
  and race is in [`docs/specs/realtime.md`](../specs/realtime.md)
  ([§1](../specs/realtime.md#1-lifecycle), [§4](../specs/realtime.md#4-connect_error)): keep the
  details there, not here.
  - **On every `connect`** (the first and each reconnect), refetch what is on screen: events sent
    while disconnected are gone. It goes through the batcher's `flush`, as one invalidation with
    the tags already pending; a separate `invalidateTags` beside it would refetch every list twice.
    Then settle Products' per-tab record of sent jobs and lost-answer batches
    ([`product-actions.md`](../specs/product-actions.md#rules--invariants)): per job type with
    work, at most once per 30 s, its `GET /jobs?type=` list first, then `GET /jobs/:id` only for
    this tab's unfinished product jobs the list didn't show.
  - **A refused handshake** (`connect_error` with `message === 'unauthorized'`): socket.io-client
    never retries one. If a refresh has replaced the token since the handshake read it, connect
    again at once. Otherwise refresh the session, at most once per 15 s per socket, and connect
    with the new token. A refresh that answers `'signed-out'` ends the session in this tab as
    expired (clear the token, `sessionEnded`), with no sign-out request. After an `'unavailable'`
    answer, or a refusal within 15 s of the last refresh, wait before connecting again: 5 s,
    doubling up to 60 s. A connection that stays up 10 s resets the backoff and the 15 s limit, so a server that keeps dropping the socket at once can't drive a refetch every 5 s.
  - Other `connect_error`s and dropped connections the Manager retries itself, except a drop by
    the server (`io server disconnect`): the provider connects again after the same backoff.
- **`applyJobEvent`** merges into the RTK Query cache:
  - Ignore the event if the cached job's `updatedAt` is newer.
  - Merge with **absent = null**: `result: e.result ?? null`, `error: e.error ?? null`,
    `progress: e.progress ?? null`, `cancelRequested: e.cancelRequested ?? false`. A retry clears a
    job's error; the event says so by leaving `error` out.
  - Patch the job in `getJob(id)` (`api.util.updateQueryData`). In cached list pages, patch it in
    place only when its status didn't change; when it did, invalidate the lists instead (batched),
    since a page filtered by status or the dead-letter list may no longer include it, or now should.
  - When the event moves the job's times, refetch that job: the event has no `startedAt`,
    `finishedAt` or `modelUsage`. That is when an attempt starts (`RUNNING`, where the cached copy
    wasn't or had another `attempts`), when the status turns final, when a final job is retried
    (`QUEUED` again: Relay clears both times), and when a final copy gets a newer final event (a
    retry whose own events were lost or are late). Progress, a cancel request and an attempt handed
    back (`RUNNING` → `QUEUED`) move neither, so they read nothing. An event that lands while the
    job's first read is out refetches it too: that answer may be older, and nothing merges it.
  - A `GET /jobs/:id` sent before an event that lands while it is out answers an older copy: keep
    the newer copy's event fields and take only the others from the answer. When that leaves a
    final status without `finishedAt`, or `RUNNING` without `startedAt`, and a view shows the job,
    read it once more (only once: Relay's `updatedAt` isn't always in commit order).
  - A job's times are read only for a view that shows them: a submit, cancel or retry answer that
    took an earlier event reads nothing itself; the job's page reads the job as it opens.
  - A job the cache doesn't hold yet (new, or a pipeline's batch): invalidate the jobs lists,
    batched. Don't `GET` each unknown job: a pipeline's batches would spend the rate limit.
  - **Pipelines:** an account runs one at a time. While a pipeline on screen is `RUNNING`, or its
    counts hold a `QUEUED` or `RUNNING` job (a batch retried after it finished), refetch it on
    **any** event, **at most once a second**: 5 000 products fire hundreds.
  - **The pipelines list:** on any event with a `pipelineId`, refetch the pipelines list if it is
    on screen, batched like the jobs list (a second per loaded page). An event outside a pipeline
    moves no row.
  - **Products:** on any `SUCCEEDED` event, refetch the products list if it is on screen,
    batched. (Use the event's `type`, or the cached job's when it has none, to skip `MOCK`,
    `CHARGE` and `pipeline.finalize`, which write no product.) Every event also moves Products'
    record of the jobs this tab sent (`noteProductJobEvent`), which skips their products while
    they are on their way.
- **Reactions return tags** (plan, Lead decision L19): the jobs merge above, the pipeline refetch
  and the products refetch each patch what they may and **return** the tags to invalidate; none
  calls `invalidateTags` itself. The realtime provider owns the one batcher: it unions every
  reaction's tags and invalidates each at most once per window, at the window's end (a second, or
  a second per loaded page for a list), so a burst of events within a window costs one refetch of
  each list or pipeline on screen. A later event never pushes a window back: a running pipeline
  never pauses long enough for a debounce to fire.
- Show the connection state in the header: **Live**, **Reconnecting…**, **Offline**.
- Don't poll single jobs to make up for missed events: one counter of 300 a minute covers all
  `GET /jobs/:id` calls from every tab. The one exception is bounded: Products' settling reads this
  tab's own unfinished product jobs that its job-list read didn't show, on `connect` and before
  planning, 5 at a time, per job type at most once per 30 s.

---

## 3. Uploading a CSV

The file goes from the browser **straight to S3**, with a slip the API signs. Relay never sees it.

1. **Check the file first**, in the browser: it ends in `.csv`, is 1 byte to 50 MB, and its header
   row (the first line with content, CSV quoting applies), **split on commas**, holds `sku`, `name`, `price` and `currency` (case doesn't matter). The
   API reads commas only: a semicolon-separated export (common from Excel in Europe) would be
   refused after the upload, and so would a misplaced `"` (domain.md § The CSV the import reads),
   which the dashboard looks for in the rows of the part it reads. Each slip counts against
   **20 a day**, so don't spend one on a file you'd refuse. This is also the moment for a preview
   of the first rows: there is no preview on the API side.
2. **Ask for the slip right before uploading:** `POST /uploads`. It is valid for **60 seconds**,
   measured to the start of the upload.
3. **Send the file to `slip.url`**, not to the API, and not through the RTK `baseQuery`, which would
   add the API's base URL and an `Authorization` header that S3 refuses. How: below.
4. **Start the work only after S3 answered `204`**, with an `Idempotency-Key` made when the user
   clicked Start: `POST /pipelines { key: slip.key }` for the full pipeline, or
   `POST /jobs { type: 'import.csv', payload: { key: slip.key } }` for an import alone. Then go to
   the pipeline's page (or the job's).

The upload itself (step 3):

```ts
const form = new FormData();
for (const [name, value] of Object.entries(slip.fields))
	form.append(name, value); // all of them, first
form.append('file', file); // last: S3 ignores anything after it
const res = await fetch(slip.url, { method: 'POST', body: form }); // no headers at all
if (res.status !== 204) {
	// S3 answers in XML: <Error><Code>EntityTooLarge</Code>… or AccessDenied: an expired slip or any other
	// policy refusal. This app asks for a new slip only when the slip is 55 s or older (csv-import.md §5).
}
```

- Add no other form fields (no `Content-Type`, no `acl`): the slip's policy refuses them.
- Don't set a `Content-Type` header: the browser adds the multipart boundary.
- For an upload progress bar, use `XMLHttpRequest` and `xhr.upload.onprogress`. An upload
  listener makes the browser send a CORS preflight to S3 first; the bucket rule below covers it.

**The S3 bucket must allow the dashboard's origin** (a CORS rule, set once by the operator; see the
[README](README.md#run-both-locally)). Without it the browser blocks the upload, or worse: the file
is stored but `fetch` throws, so the app can't tell success from failure.

**Column mapping, if you build it:** the API has none, but the browser can rename the header
without reading the whole file. Upload `new Blob([newHeader, file.slice(headerBytes)])` instead of
`file`, where `headerBytes` is the original header's length **in bytes**, with its BOM and line
ending (`new TextEncoder().encode(originalHeaderWithBomAndNewline).length`): `Blob.slice` counts
bytes, and an Excel "CSV UTF-8" file starts with a 3-byte BOM.

---

## 4. Downloads and images

### The import's error report

`GET /jobs/:id/error-report` → `{ url, expiresAt }`, a link valid 5 minutes. Ask for it **on click**,
then `window.location.assign(url)`: S3 serves it as a file download (`import-errors.csv`), so the
page stays where it is. Don't `fetch()` it: that would need another bucket CORS rule.

### The products export

`GET /products/export` (api.md §11, 2026-12-21) answers the file itself, not a link to it, and
needs the `Authorization` header. So not a link or `window.location.assign`: a navigation can't
carry the Bearer token (the access token lives in memory, never in a cookie), it would skip the
refresh on `401`, and a failure would open Relay's JSON instead of showing the dashboard's copy.

- **Through the base query.** The `exportProducts` endpoint (product entity) is an RTK Query
  mutation on the `GET`, so it gets the token, the refresh and the error mapping of every other
  request, and nothing caches it. Its `responseHandler` (`readFileOrEnvelope`, `@/shared/api`)
  reads a `2xx` as a `Blob` and anything else as the JSON envelope, as the default handler would.
- **Saved from an object URL.** `transformResponse` turns the `Blob` into `URL.createObjectURL`
  (the store takes serializable values only) and reads the name from `Content-Disposition`
  (`attachmentFileName`: `filename*`, then `filename`, reduced to a bare name), or falls back to
  `products-YYYY-MM-DD.csv` dated in UTC as Relay does. `saveObjectUrl` (`@/shared/lib`) clicks a
  `<a download>` in the document and revokes the URL 40 s later: some browsers read it after the
  click returns.
- **A cut-off file saves nothing.** The body is read whole before anything is saved. A stream cut
  after `200` makes the base query's read fail, a `PARSING_ERROR` with `originalStatus: 200`,
  which `getRelayError` maps to an unknown error with status 200 (`isAnswerCutShort`): the page
  says the export stopped before its end. No partial `Blob` is ever made into a URL.
- The whole file is held in memory once it arrives (the base query also reads a clone of the body
  as text for its own use): a 5 000-product catalog is a few MB.

### Product images

- `image.thumb`, `image.medium`, `image.large` are **signed S3 links, valid 1 hour from the
  `GET /products` that returned them**, and **different on every fetch** (re-signed each time).
- **They always point at relay-api's own storage.** Each is
  `storage.signDownload(productImageKey(…))` (`relay-api/src/products/products.service.ts`,
  `toView`), never the seller's `imageUrl`; an image not processed yet is `PENDING` or `FAILED`,
  with no link. No host check is needed before rendering one.
- **A new picture always has a new path.** The key is
  `products/{user}/{product}/{hash(sourceUrl)}/{size}.webp` (`relay-api/src/storage/object-keys.ts`),
  and a source URL already processed isn't processed again. Two links with the same path
  (everything before `?`) are the same picture, signed twice.
- Use a plain `<img>` (or `next/image` with `unoptimized`), inside a fixed square box with
  `object-fit: contain`. The files are already resized WebP: Next's optimizer would only add a copy
  per signature, and the host would have to be allowed in `images.remotePatterns`.
- Keep a link once it has loaded, by its path, across refetches and remounts, so neither downloads
  the picture again: the two facts above make it the right picture. Don't keep one that hasn't
  loaded yet; the newer link outlasts it.
- If an image fails to load (expired after an hour on screen, or its stored file gone for good),
  refetch the list, which asks again for every loaded page. **Space those refetches**: the products
  page waits at least a minute between them. A link broken for good fails again after every
  refetch, so unspaced refetches would loop against the 300-a-minute `GET /products` limit, each
  loaded page counting once.
- A link opened outside an `<img>` (a "full size" link) can't tell you it expired: S3 answers an
  expired one with an `AccessDenied` "Request has expired" page. Offer it only while the page that
  brought it is under about 55 minutes old (relay-api signs for 3 600 s), and refetch otherwise.
- Link host, for reference: `https://<bucket>.s3.<region>.amazonaws.com/products/…`.

---

## 5. Deployment

### What the API offers

The API is **live at `https://relay-jobs.duckdns.org`**, with its reference at `/docs`
(`relay-api/README.md:183-184`). It runs on **one AWS EC2 server** (`t4g.small`, `eu-central-1`)
with its worker, Postgres and Redis, behind **Caddy over HTTPS** with a Let's Encrypt certificate
(`relay-api/docs/TECH_SPEC.md:2701, 2783, 2791`). Only Caddy is reachable; it passes HTTP and the
socket's WebSocket through to the API (`relay-api/README.md:186-188`, `deploy/Caddyfile:5-11`).
Paths, auth and answers are the same as locally. The dashboard is hosted on **Vercel**, at
`https://relay-front.vercel.app` ([ADR 0008](../adr/0008-host-on-vercel.md)).

### What changes

| Setting                           | Locally                                           | Deployed                                                                                                                                                                           |
| --------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The dashboard's origin            | `http://localhost:3001`                           | `https://relay-front.vercel.app`: HTTPS is required (Web Locks and the `Secure` cookie need it)                                                                                    |
| `NEXT_PUBLIC_API_URL` (this repo) | `http://localhost:3000`                           | `https://relay-jobs.duckdns.org` (no trailing slash). `NEXT_PUBLIC_` values are built into the bundle: set it before `next build`                                                  |
| `CORS_ORIGINS` (the API's)        | `http://localhost:3001` in `../relay-api/.env`    | **The dashboard's exact origin** (scheme, host, port if any, no trailing slash) in the server's `deploy/.env`, comma-separated if several; the API restarts to read it (see below) |
| The S3 bucket's CORS rule         | The dev bucket allows `http://localhost:3001`     | The **prod bucket is a different bucket** and needs its own rule with the dashboard's origin (same JSON as in the [README](README.md#run-both-locally))                            |
| `BILLING_RETURN_URL` (the API's)  | `http://localhost:3001/settings/billing`          | `https://relay-front.vercel.app/settings/billing` in the server's `deploy/.env`; Stripe sends the browser back there                                                               |
| The AI model                      | The fake, unless the API's `.env` turns Claude on | Claude (`LLM_PROVIDER=claude` in the server's `deploy/.env`, with its key and `AI_DAILY_BUDGET_USD`); each account's plan caps its AI products a month                             |

- `CORS_ORIGINS` and the bucket rule are the API owner's to set, outside this repo. The deploy
  template leaves `CORS_ORIGINS` empty, which admits no browser
  (`relay-api/deploy/.env.example:20-22`, passed on at `deploy/compose.yml:129`). The live value
  names the dashboard: a preflight from `https://relay-front.vercel.app` was allowed on 2026-12-16.
  The bucket rule is checked only by uploading a CSV from the live dashboard: without it,
  everything but the upload works.
- Don't work around CORS with a Next rewrite or proxy: the socket and the S3 upload can't go
  through it, and registration would then count every user against the Next server's address.
- The session route handlers call the API server-to-server, with no `Origin`, so CORS doesn't
  touch them. But Caddy writes `X-Forwarded-For` itself and drops whatever a caller sends, so every
  sign-in and refresh made through them counts against Vercel's outgoing addresses, which every
  user shares: 10 sign-ins and 60 refreshes a minute on each, for all users together. Accepted for
  now ([ADR 0008](../adr/0008-host-on-vercel.md)); tell the user before anything bigger.
- An HTTPS dashboard can't call an `http://` API (mixed content). The S3 links are HTTPS already.
- The API runs one instance. If it ever runs two, socket.io clients will need
  `transports: ['websocket']`; this guide will say so when that happens.
- relay-api's local rehearsal of the deploy (`https://localhost:8443`, signed by Caddy's own
  certificate authority) isn't meant for the dashboard: develop against `npm run start:dev`.
