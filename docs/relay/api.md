# Relay API — the HTTP contract

Every route the dashboard calls: what it takes, what it answers, and how it fails. Checked
against the API's code on 2026-12-04 (`relay-api` `dev` at `3b0a7de`), and again at `bcfd4ef`
(`feature/auto-deploy`, the merge of PR #16 `feature/deployment`): `src/` is unchanged between the
two. Every `relay-api/src/…:line` cited in `docs/relay/` is at `bcfd4ef`; deploy facts cite files
as committed there. What the values _mean_ (statuses, job types, limits) is in
[domain.md](domain.md); how to sign in, listen for events and upload files is in
[integration.md](integration.md).

**Source of truth, in order:** the running API → its OpenAPI document at
`http://localhost:3000/docs/openapi.json` (browsable at `/docs`) → this file. If the API answers
differently from what is written here, the API is right: tell the user, and fix this file in the
same change.

**Write the types by hand** in each entity's `model` segment, from the TypeScript blocks below.
Don't generate them from the OpenAPI document: its only named schema is `ErrorEnvelope` (no `Job`,
`Product` or `Pipeline` types, only inline ones), it leaves job `payload` and `result` untyped,
it marks `Product.image` nullable in a way generators usually drop (`nullable` beside a `oneOf`
with no `type`), and it lists errors only as one generic `default` answer. Its route schemas are
built from the routes themselves, and since the API's 2026-12-07 release its introduction agrees
with this file. Use it to check a type, not to make one.

---

## 1. Rules for every request

### Base URL and paths

- Local: `http://localhost:3000`, from `NEXT_PUBLIC_API_URL`.
- **No prefix.** Paths are `/auth/login`, `/jobs`, `/pipelines/:id`, exactly as below. There is no
  `/api` and no `/v1`. (The template's example in `src/shared/config/api-routes.ts` uses `/api/`:
  not here. `/api/session/*` are this app's own route handlers, not the API's.)
- Every id is a **UUID string**, never a number. A path id that is not a UUID is
  `400 VALIDATION_FAILED`.
- Timestamps are ISO-8601 strings in UTC (`2026-11-26T10:00:00.000Z`).

### Bodies

- JSON only, with `Content-Type: application/json`. A body sent as anything else is not read and
  fails as `400 VALIDATION_FAILED`. Malformed JSON is `400 BAD_REQUEST`.
- At most 60 000 bytes, or `413 PAYLOAD_TOO_LARGE`. A charset the parser can't read (anything
  but UTF-8 in practice) is `415 UNSUPPORTED_MEDIA_TYPE`. Both still carry the envelope, the
  `requestId` and the CORS headers, so the browser can read them.
- A `POST` without a body (cancel, retry, uploads) needs no `Content-Type`: those routes read no
  body. The dashboard's base query sends `Content-Type: application/json` only with a JSON body
  (`fetchBaseQuery`'s default); an empty JSON body would be read as `{}` and ignored as well.
- Every body and query schema is **strict**: an unknown key is `400` (`"Unrecognized key"`).
- An **empty query value is a 400 too** (`?status=`, `?limit=`). Build query strings from the
  defined values only, and never add cache-busters.

### Auth header

`Authorization: Bearer <accessToken>` on every route except `POST /auth/login`,
`POST /auth/register`, `POST /auth/refresh`, `GET /health`, `GET /ready` and the reference at
`/docs`. The word `Bearer` is case-sensitive. **No cookies, ever:** the API neither sets nor reads one and its CORS does not allow
credentials, so never pass `credentials: 'include'` to it. (API keys use the same header with a
`relay_…` value; the dashboard never sends one.)

### The envelope

```ts
// Every answer but 204 and a healthy /health or /ready:
type ApiOk<T> = { success: true; data: T; requestId: string };
type ApiFail = {
	success: false;
	error: { code: string; message: string; details?: string[] };
	requestId: string;
};
```

- There is **no `message` and no `meta`** in a success, and **no `category`** in an error;
  `requestId` sits **beside** `error`, not inside it. (The template's `ApiSuccessResponse` and
  `ApiErrorResponse` assume otherwise: fixing them is Task 0 in the [README](README.md).)
- `details` exists only when `code === 'VALIDATION_FAILED'`: one string per problem. A problem
  with a field is `"<path>: <message>"`, the path's keys **and array indexes** joined by dots
  (`"email: Invalid email address"`, `"payload.skus: Too big: expected array to have <=20 items"`,
  `"payload.skus.0: Too big: expected string to have <=100 characters"`). A problem with no field
  is the message alone, with **no prefix even when the message itself holds `": "`**
  (`"Unrecognized key: \"extra\""`, `"Invalid UUID"` for a bad path id,
  `"At least one filter is required"`). The API's global pipe is Nest's
  `StandardSchemaValidationPipe` (`relay-api/src/app.module.ts:71-74`), which writes them so
  (`node_modules/@nestjs/common/pipes/standard-schema-validation.pipe.js:41-51`), and the error
  filter passes them on as `details` (`relay-api/src/common/filters/domain-exception.filter.ts:105-112`).
  So split on the first `": "` only when what comes before it is a dotted path (letters, digits,
  `_`, `$`, `-` and dots; in every Zod message that holds `": "`, the words before it have a space);
  otherwise the whole string is a form-level message. Map an indexed path (`payload.skus.0`) onto its form field
  yourself. The messages are Zod's English defaults: fine under a field, but write your own copy
  for the common ones.
- `error.message` is written for a person, and safe to show, **only for the API's own (domain)
  codes**: every code in §9 but the framework's below and `INTERNAL_ERROR`
  (`relay-api/src/common/filters/domain-exception.filter.ts:61-65`). The framework's codes
  (`VALIDATION_FAILED`, `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`,
  `PAYLOAD_TOO_LARGE`, `UNSUPPORTED_MEDIA_TYPE`, `TOO_MANY_REQUESTS`, `SERVICE_UNAVAILABLE`) carry
  a message not written for the user: Nest's or the body parser's raw text, such as
  `"Cannot GET /jobz"`, a JSON parser's position message or `"request entity too large"`
  (`:68-83, 96-114`); the fixed `"Request validation failed"` (`:108-111`); or the limiter's
  `"Too many requests; retry after the seconds in Retry-After"`
  (`relay-api/src/common/rate-limit/rate-limit.ts:24`, passed on as a string payload at the
  filter's `:101-102`). Show your own copy for those, never their message. `INTERNAL_ERROR` always
  says `"Internal server error"` (the filter's `:90-93`). Branch on `error.code`, never on the
  message.
- `requestId` is also in the `X-Request-Id` response header, which the browser can read. Show it
  in error states as "Reference: …" so the user can quote it. You may send your own
  `X-Request-Id` (up to 128 characters of `[A-Za-z0-9_.:-]`): it comes back unchanged and is stored
  as the job's `correlationId`.
- `POST /auth/logout` answers `204` with no body at all. `GET /health` and a healthy `GET /ready`
  answer the health checker's own body, without the envelope. `/ready`'s `503` (Postgres or Redis
  down) is thrown to the global error filter, which doesn't read `@NoEnvelope`, so it is an
  ordinary `ApiFail` with code `SERVICE_UNAVAILABLE`
  (`relay-api/src/health/health.controller.ts:32-41`;
  `src/common/filters/domain-exception.filter.ts:45-55, 96-113`; `@NoEnvelope` is read only by
  `src/common/interceptors/response-envelope.interceptor.ts:29-36`). The dashboard doesn't call
  either.

Two real answers, as the browser receives them:

```jsonc
// 202 from POST /jobs/{id}/cancel
{ "success": true,
  "data": { "id": "6f1c…", "type": "MOCK", "status": "CANCELLED", "cancelRequested": true, … },
  "requestId": "3d9a51e2-…" }

// 400 from POST /auth/register with { "email": "bob", "password": "short" }
{ "success": false,
  "error": { "code": "VALIDATION_FAILED", "message": "Request validation failed",
             "details": ["email: Invalid email address",
                         "password: Too small: expected string to have >=8 characters"] },
  "requestId": "a71c09f4-…" }
```

### Lists

```ts
type Page<T> = { items: T[]; nextCursor: string | null };
```

- Query: `limit` (integer 1–100, default 20) and `cursor` (the `nextCursor` of the previous page,
  opaque). The last page has `nextCursor: null`. **There is no total, no offset and no page
  number**: build "Load more" or infinite scroll, not numbered pages.
- Keep the same filters when asking for the next page. Cursors are unsigned and only
  shape-checked: a token that isn't one of the list's positions (edited, cut short, another
  list's) is `400 VALIDATION_FAILED`, but a cursor from the **same list under other filters** is
  accepted and pages on from its position. So drop the cursor and start again whenever a filter
  changes (`relay-api/src/common/pagination/cursor.ts:14-20, 37-60`).
- Order: jobs newest first; dead letters **oldest dead first**; products **by sku, A→Z**.
- `GET /api-keys` is a plain array, not a page.

### `Idempotency-Key`

Required on `POST /jobs` and `POST /pipelines`; nothing else takes it.

- Make **one UUID per user intent**, when the user clicks "Start", and reuse it if that same
  request is retried (a timeout, a double click). Never make a new one per fetch attempt: that turns
  a retry into a second job. A press that sends several jobs (Products' bulk actions) makes one key
  per job, each reused only for that job's retry: one key for the press would make Relay refuse the
  second job (`422 IDEMPOTENCY_KEY_REUSED`)
  ([PATTERNS.md → Forms](../PATTERNS.md#forms), "One press, many jobs").
- The same key with the same body answers `202` with the original job or pipeline and
  `replayed: true`. Treat that as success, but read its `status`: a replay long after the lost
  answer can bring back a job that has already ended (`SUCCEEDED`, `DEAD_LETTERED` or
  `CANCELLED`, any final status), and nothing runs again under that key.
- The same key with a different body: `422 IDEMPOTENCY_KEY_REUSED`. Missing or blank:
  `400 IDEMPOTENCY_KEY_REQUIRED`. Starting with `pipeline:`: `400 IDEMPOTENCY_KEY_RESERVED`.
- Keys never expire, and each account has its own.

### Rate limits and 429

Two different things answer `429`, and they need different handling:

| `error.code`                                                                                      | `Retry-After` header | What to do                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TOO_MANY_REQUESTS`                                                                               | yes, in seconds      | A rate limit. Wait that long (up to an hour, below); say "Too many requests — try again in N s.", in whole minutes from 2 minutes up                                                                                                                                                                                                                |
| `TOO_MANY_UNFINISHED_JOBS`, `TOO_MANY_RUNNING_PIPELINES`, `TOO_MANY_UPLOADS`, `TOO_MANY_API_KEYS` | **no**               | A cap on the account ([domain.md §7](domain.md#7-per-account-limits)). Copy per code in domain.md §8 (only `TOO_MANY_UNFINISHED_JOBS` shows `error.message`). **Never retry on a timer**: a place frees when a job or pipeline finishes, a key is revoked, or an upload slip turns 24 hours old (`relay-api/src/uploads/uploads.service.ts:49-58`). |

Limits are per signed-in account (per address before sign-in), and **each route has its own
counter shared by every open tab**:

| Route                                                             | Limit          |
| ----------------------------------------------------------------- | -------------- |
| every route not listed below (all `GET`s, cancel, revoke, logout) | 300 a minute   |
| `POST /auth/login`                                                | 10 a minute    |
| `POST /auth/register`                                             | **5 an hour**  |
| `POST /auth/refresh`                                              | 60 a minute    |
| `POST /jobs`, `POST /pipelines`, `POST /jobs/:id/retry`           | 60 a minute    |
| `POST /jobs/retry` (bulk, dry runs too)                           | 10 a minute    |
| `GET /products/export`                                            | 10 a minute    |
| `POST /uploads`                                                   | 10 a minute    |
| `POST /api-keys`                                                  | **10 an hour** |
| `POST /admin/api-keys/revoke` (dry runs too)                      | 10 a minute    |

300 a minute is 5 a second for, say, every `GET /jobs/:id` together. Don't poll individual jobs:
use the socket ([integration.md §2](integration.md#2-realtime)), and refetch lists and pipelines
on events, batched: at most once a second, and once every n seconds for lists with n pages loaded.

- Login, register and refresh are counted **per address** (no account yet); every other route
  per account, whether it was reached with a session or an API key.
- Every request counts, a replay and one then refused by validation included. A request refused
  for a missing or bad token (`401`) is not counted.
- The request that goes over the limit **starts a block of one full window** on that route, from
  that moment: it and every request on the route until the block ends get the `429`. That is up to
  a minute on most routes, but **up to an hour** on `POST /auth/register` and `POST /api-keys`.
  `Retry-After` is the seconds left of the block, so it can run into the thousands: never retry on
  a timer (`relay-api/src/common/rate-limit/rate-limit.ts:41-49`; in `@nestjs/throttler` 6.7.1 the
  block defaults to the window, `node_modules/@nestjs/throttler/dist/throttler.guard.js:93` and
  `throttler.service.js:135-138`, and `Retry-After` is its remainder, `throttler.guard.js:128-130`).
- The API also sends `X-RateLimit-Limit`, `-Remaining` and `-Reset`, but its CORS exposes only
  `X-Request-Id`, `Retry-After` and `Content-Disposition`: the browser can't read them, so don't
  build a "requests left" meter.
- The counters live in the API's memory: a restart of the API resets them.

### Errors every route can return

`400 VALIDATION_FAILED` · `400 BAD_REQUEST` · `401 UNAUTHORIZED` (no, bad or expired token — there
is no separate "expired" code; message `"Unauthorized"`) · `413 PAYLOAD_TOO_LARGE` ·
`415 UNSUPPORTED_MEDIA_TYPE` · `429 TOO_MANY_REQUESTS` · `500 INTERNAL_ERROR` (message
`"Internal server error"`; show the `requestId`) · `404 NOT_FOUND` for an unknown path or method
(message like `"Cannot GET /jobz"`).

---

## 2. Sessions

```ts
type Role = 'USER' | 'ADMIN';
type User = {
	id: string;
	email: string;
	role: Role;
	createdAt: string;
	updatedAt: string;
};
type Session = { accessToken: string; refreshToken: string; user: User };
type Tokens = { accessToken: string; refreshToken: string }; // refresh answers without the user
```

| Route                 | Auth         | Body                  | Success                    | Errors                                                                                                           |
| --------------------- | ------------ | --------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `POST /auth/register` | none         | `{ email, password }` | **201** `User` — no tokens | `409 EMAIL_ALREADY_REGISTERED`                                                                                   |
| `POST /auth/login`    | none         | `{ email, password }` | **200** `Session`          | `401 INVALID_CREDENTIALS` (unknown email or wrong password — one answer for both)                                |
| `POST /auth/refresh`  | none         | `{ refreshToken }`    | **200** `Tokens`           | `401 INVALID_REFRESH_TOKEN` (expired, already used, revoked or forged); `401 INVALID_CREDENTIALS` (account gone) |
| `POST /auth/logout`   | access token | none                  | **204**, no body           | `401 UNAUTHORIZED`                                                                                               |

- `email` must be a valid email; `password` at least 8 characters, no maximum (a shorter one is a
  `400`, not a `401` — validate it in the form). **The API lower-cases the email** (since
  2026-12-07): `Bob@x.com` and `bob@x.com` are one account, on register, login and the admin
  filter. Trim it in the form: the API doesn't, and a space makes it invalid.
- Register signs nobody in: log in after it.
- **A refresh token works once.** Each refresh spends the token sent and returns a new pair.
- **Only login returns the `user`.** There is no `/auth/me`, and refresh returns tokens only: after
  a reload, read the user from the access token's payload (`sub` = id, `email`, `role`).
  `createdAt` is not available then. A refresh re-reads the account, so a role changed in the
  database reaches the new access token.
- **Logout revokes every refresh token of the account**
  (`relay-api/src/auth/auth.service.ts:96-98`): other devices are signed out at their next
  refresh, within the access token's lifetime.
  It takes the **access** token, not a refresh token, and no body. The access token stays valid
  until it expires (15 minutes): drop it from memory yourself. An API key on it is
  `403 API_KEY_NOT_ALLOWED`.
- The access token is a JWT: `{ sub, email, role, iat, exp }`. `exp` (seconds) is when it expires;
  the answer has no `expiresIn`. The lifetimes are the API's defaults (`ACCESS_TOKEN_TTL=15m`,
  `REFRESH_TOKEN_TTL=30d`) and can be changed: read `exp`, never hard-code 15 minutes.

How the dashboard must hold and renew these is in
[integration.md §1](integration.md#1-session) — read it before building sign-in.

---

## 3. Jobs

```ts
type JobType =
	| 'MOCK' // MOCK and CHARGE: only from an API with TEST_JOB_TYPES=true, see POST /jobs
	| 'CHARGE'
	| 'import.csv'
	| 'image.process'
	| 'ai.enrich'
	| 'pipeline.finalize';
type JobStatus =
	'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'DEAD_LETTERED' | 'CANCELLED';
type JobErrorCode =
	| 'ATTEMPT_FAILED'
	| 'TERMINAL_FAILURE'
	| 'ATTEMPTS_EXHAUSTED'
	| 'DELIVERY_ABANDONED';

type Job = {
	id: string;
	userId: string;
	type: JobType;
	payload: JobPayload; // as submitted, defaults filled in — by type, below
	status: JobStatus;
	attempts: number; // can exceed maxAttempts — clamp when showing "n of m"
	maxAttempts: number;
	idempotencyKey: string; // a pipeline's own jobs: 'pipeline:<pipelineId>:import' | ':enrich:<n>' | ':images:<n>' | ':finalize'
	result: JobResult | null; // set only when SUCCEEDED — by type, below
	error: {
		code: JobErrorCode; // 'ATTEMPT_FAILED' while a retry is coming; the others on DEAD_LETTERED
		message: string; // written for the owner, safe to show
		attempt?: number; // absent on DELIVERY_ABANDONED
		reason?: string; // today only 'IMPORT_MOSTLY_INVALID'
	} | null;
	progress: { processed: number; total?: number; message?: string } | null;
	cancelRequested: boolean;
	effectCommitted: boolean;
	correlationId: string; // the requestId of the request that made it
	pipelineId: string | null;
	modelUsage: { tokensIn: number; tokensOut: number; estimatedCostUsd: number };
	createdAt: string;
	updatedAt: string;
	startedAt: string | null; // the latest start
	finishedAt: string | null; // set exactly when the status is final
};
type SubmittedJob = Job & { replayed: boolean };
```

Payloads and results by type (what each means: [domain.md §3](domain.md#3-job-types)):

| `type`              | `payload`                                                     | `result` (when `SUCCEEDED`)                                                                               |
| ------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `MOCK`              | `{ durationMs: number; failureRate: number; steps: number }`  | `{ sleptMs: number }`                                                                                     |
| `CHARGE`            | `{ amountCents: number; reference: string; delayMs: number }` | `{ charged: number; reference: string; deduplicated?: true }`                                             |
| `import.csv`        | `{ key: string }`                                             | `{ rows: number; imported: number; invalid: number; invalidSamples: { line: number; reason: string }[] }` |
| `image.process`     | `{ skus: string[] }`                                          | `{ requested; processed; failed; superseded; alreadyReady; withoutImage: number; notFound: string[] }`    |
| `ai.enrich`         | `{ skus: string[] }`                                          | `{ requested; enriched; failed; superseded; alreadyReady: number; notFound: string[] }`                   |
| `pipeline.finalize` | `{ pipelineId: string }`                                      | `{ pipelineId: string; status: PipelineStatus; summary: PipelineSummary }`                                |

Narrow `payload` and `result` on `type` (a discriminated union in the entity's model) rather than
typing them `unknown` everywhere.

### `POST /jobs` — start one job

Headers: `Idempotency-Key`. Answers **202** `SubmittedJob`, for a first submit and a replay alike.

```ts
type SubmitJob = { maxAttempts?: number /* whole, 1–20, default 5 */ } & (
	| {
			type: 'MOCK';
			payload: {
				durationMs?: number /* whole, 0–60000, def 10 */;
				failureRate?: number /* 0–1, def 0 */;
				steps?: number; /* whole, 1–100, def 1 */
			};
	  }
	| {
			type: 'CHARGE';
			payload: {
				amountCents: number /* integer > 0 */;
				reference: string /* 1–200 */;
				delayMs?: number; /* whole, 0–60000, def 0 */
			};
	  }
	| {
			type: 'import.csv';
			payload: { key: string /* exactly the key POST /uploads gave */ };
	  }
	| {
			type: 'image.process';
			payload: { skus: string[] /* 1–50, each 1–100 chars */ };
	  }
	| {
			type: 'ai.enrich';
			payload: { skus: string[] /* 1–20, each 1–100 chars */ };
	  }
);
```

`payload` is required, even `{}` for `MOCK`. **`MOCK` and `CHARGE` are the API's test types** (since 2026-12-09): it takes them only with `TEST_JOB_TYPES=true`, which a local `.env` may set and the live API never does. There they're a `400` like any unknown type, missing from `/docs` and refused as a `?type=` filter. `pipeline.finalize` can't be submitted
(`400`, `"type: Invalid discriminator value…"`). The stored `payload` has the defaults filled in.
Skus are trimmed; repeating one in a batch is allowed and counted once.

```http
POST /jobs
Authorization: Bearer eyJhbGciOi…
Idempotency-Key: 0b8e3c1a-5f7e-4a51-9a39-2f0c8f6d1e77
Content-Type: application/json

{ "type": "MOCK", "payload": { "durationMs": 5000, "steps": 10, "failureRate": 0.3 } }
```

```jsonc
// 202
{
	"success": true,
	"data": {
		"id": "6f1c…",
		"userId": "…",
		"type": "MOCK",
		"payload": { "durationMs": 5000, "failureRate": 0.3, "steps": 10 },
		"status": "QUEUED",
		"attempts": 0,
		"maxAttempts": 5,
		"idempotencyKey": "0b8e3c1a-…",
		"result": null,
		"error": null,
		"progress": null,
		"cancelRequested": false,
		"effectCommitted": false,
		"correlationId": "3d9a51e2-…",
		"pipelineId": null,
		"modelUsage": { "tokensIn": 0, "tokensOut": 0, "estimatedCostUsd": 0 },
		"createdAt": "2026-12-04T10:00:00.000Z",
		"updatedAt": "2026-12-04T10:00:00.000Z",
		"startedAt": null,
		"finishedAt": null,
		"replayed": false,
	},
	"requestId": "3d9a51e2-…",
}
```

Errors: `400 IDEMPOTENCY_KEY_REQUIRED` · `400 IDEMPOTENCY_KEY_RESERVED` · `400 VALIDATION_FAILED`
(an `import.csv` key not shaped like one `POST /uploads` makes: `"payload.key: expected a key from
POST /uploads"`) · `422 IDEMPOTENCY_KEY_REUSED` · `422 UPLOAD_NOT_FOUND` (`import.csv`: the key isn't
yours, or the file isn't in S3 — not uploaded yet, or removed by the bucket after 7 days) ·
`429 TOO_MANY_UNFINISHED_JOBS`.

**`MOCK` and `CHARGE` need `TEST_JOB_TYPES=true` on the API**, which is off by default. Off, they are refused like an unknown type,
`400 VALIDATION_FAILED` `"type: Invalid discriminator value…"`, and `/docs` leaves them out. The
dashboard offers them only when built with `NEXT_PUBLIC_TEST_JOB_TYPES=true`; production builds
leave it off.

### `GET /jobs` — the account's jobs

Query: `status?: JobStatus`, `type?: JobType`, `limit?`, `cursor?`. One status and one type at
most. Newest first. Answers `Page<Job>`.

There is no filter by pipeline, by date or by several statuses, and no total.

`type=MOCK` and `type=CHARGE` are a `400 VALIDATION_FAILED` unless the API runs with
`TEST_JOB_TYPES=true` (see `POST /jobs`). Jobs of those types already stored still come back, with
their type, in an unfiltered list and from `GET /jobs/:id`.

### `GET /jobs/:id`

Answers `Job`. `404 JOB_NOT_FOUND`, also for another account's job.

This is the **source of truth** for one job: whatever a socket event said, re-read this after a
reconnect.

### `POST /jobs/:id/cancel`

No body. Answers **202** with the job as it now stands:

- `CANCELLED` — it hadn't started (or was cancelled already: cancelling twice is safe);
- `RUNNING` with `cancelRequested: true` — a worker has it and will stop at the next safe point,
  if its type has one ([domain.md §2](domain.md#cancelling));
- `QUEUED` with `cancelRequested: true` — its effect already happened (a `CHARGE`); it will end
  `SUCCEEDED`. A job with `effectCommitted: true` is never cancelled, only finished by its handler
  (`relay-api/src/jobs/engine/job-transition.service.ts:332-346, 356-366`), so don't offer Cancel
  on one ([domain.md §2](domain.md#cancelling)).

After a race the body is simply the job's current row: a worker that claimed the job between the
API's two writes, or a job that finished meanwhile, can give `QUEUED` with `cancelRequested: true`
and no committed effect, or even `SUCCEEDED`/`DEAD_LETTERED` (`relay-api/src/jobs/api/jobs.service.ts:424-430`).

Errors: `404 JOB_NOT_FOUND` · `409 JOB_ALREADY_FINISHED` (succeeded or dead-lettered) ·
`409 JOB_NOT_CANCELLABLE` (`pipeline.finalize`).

### `POST /jobs/:id/retry` — re-drive one dead letter

Query: `from?: 'start'` — start over instead of resuming from the job's last checkpoint; any other
value is a `400`. No body. Answers **202** `Job`, now `QUEUED` with `attempts: 0`,
`cancelRequested: false`, and `error`, `result`, `progress`, `startedAt` and `finishedAt` cleared
(`modelUsage` is kept). The bulk re-drive below resets each job the same way
(`relay-api/src/jobs/engine/job-transition.service.ts:31-51`, used at `:618-624` and `:638-642`).

Errors: `404 JOB_NOT_FOUND` · `409 JOB_NOT_DEAD_LETTERED` · `429 TOO_MANY_UNFINISHED_JOBS`.

### `GET /jobs/dead-letters` — the failed jobs

Query: `type?`, `errorCode?: 'TERMINAL_FAILURE' | 'ATTEMPTS_EXHAUSTED' | 'DELIVERY_ABANDONED'`,
`deadLetteredFrom?`, `deadLetteredTo?`, `limit?`, `cursor?`. **Oldest dead first.** Answers
`Page<Job>`.

- The two instants are ISO strings **with an offset** (`Z` or `+02:00`), and `from` must be before
  `to`; the window is `[from, to)` on `finishedAt`.
- Encode `+` as `%2B` (`URLSearchParams` does). A raw `+` reads as a space and is refused.
- `type` takes `MOCK` and `CHARGE` only with `TEST_JOB_TYPES=true`, as on `GET /jobs`; the same
  goes for the `type` of `POST /jobs/retry`.

### `GET /jobs/dead-letters/counts` — how many failed, by reason

Query: `type?`, `deadLetteredFrom?`, `deadLetteredTo?`, read as the list reads them. Answers

```ts
type DeadLetterCounts = {
	total: number;
	byErrorCode: Record<
		'TERMINAL_FAILURE' | 'ATTEMPTS_EXHAUSTED' | 'DELIVERY_ABANDONED',
		number
	>;
	settledBefore: string; // ISO instant, about 8 s before the server's now
};
```

- `errorCode` is refused (`400`), as are `limit`, `cursor`, `dryRun` and any other parameter: the
  answer is already split by reason. Every code is in `byErrorCode`, `0` when none died with it.
- The four numbers come from one snapshot, so `total` is their sum. They count what the list
  would page through under the same filter.
- `settledBefore` is the server's clock less how long a dead letter can take to commit after its
  `finishedAt` (the finish transaction's 2 s wait and 5 s run, plus 1 s). Every job stamped dead
  before that instant has committed by then, so sent as `deadLetteredTo` it fixes a set no later
  call can grow. A job
  that died in the last 8 s is counted but falls after it.
- Rate limit: the GET baseline, 300 a minute, not the re-drive's 10.

### `POST /jobs/retry` — re-drive dead letters in bulk

Body (JSON): `{ type?, errorCode?, deadLetteredFrom?, deadLetteredTo?, limit?: number /* 1–1000, default 500 */, dryRun?: boolean /* default false */ }`.
Answers **202** `{ redriven: number; remaining: number }`. Rate limit: 10 a minute.

- **At least one of `type`, `errorCode`, `deadLetteredFrom`, `deadLetteredTo` is required**, or
  `400` (`"At least one filter is required"`). The OpenAPI document can't show this rule.
- `limit` and `dryRun` are JSON number and boolean, not strings.
- `dryRun: true` changes nothing: `redriven: 0`, and `remaining` is how many match. It spends one
  of the 10 a minute, so the dashboard sends none: it counts tabs, and "Retry all 42?", the exact
  count of the fixed set, with `GET /jobs/dead-letters/counts`, which takes the same filters less
  `errorCode` and answers the same number in `byErrorCode`.
- Every job re-driven this way **resumes**; there is no bulk "start over" (use
  `POST /jobs/:id/retry?from=start` one by one).
- One call re-drives up to `limit`. To clear them all, call again with the same filters — and the
  **same fixed `deadLetteredTo`**, so jobs failing meanwhile don't join — while `remaining > 0`
  **and the last call's `redriven > 0`**. Fix that end at a fresh counts read's `settledBefore`
  (or the user's own end, when earlier): a job is stamped dead before its write commits, so an end
  any later could let one miss the count shown in the dialog and join a later call.
- Capped job types come back only as far as the account has room; the rest stay in `remaining`
  (no 429 here). A call that answers `redriven: 0` with `remaining > 0` means the caps are full:
  stop looping (it would only hit the rate limit) and say the rest can be retried once running jobs
  finish. A pipeline batch counts against its cap once it is retried.

### `GET /jobs/:id/error-report` — the import's bad rows

Answers `{ url: string; expiresAt: string }`: a download link valid **5 minutes**. Ask for it when
the user clicks, then navigate to it ([integration.md §4](integration.md#4-downloads-and-images)).

`404 ERROR_REPORT_NOT_FOUND` when the job isn't a succeeded `import.csv`, had no invalid rows, or
its report expired (after 7 days). `404 JOB_NOT_FOUND` for an unknown or foreign job. Show the
button only when `status === 'SUCCEEDED'` and `result.invalid > 0`. An import dead-lettered as
`IMPORT_MOSTLY_INVALID` leaves no report.

The file is `import-errors.csv`, UTF-8 with a byte-order mark, one row per bad row in file order:
`line,reason,sku,name,price,currency,description,imageUrl`. A cell the seller wrote starting with
`=`, `+`, `-`, `@`, a tab or a carriage return, or with the full-width `＝`, `＋`, `－` or `＠`, is
prefixed with `'` so a spreadsheet shows it rather than runs it.

---

## 4. Pipelines

```ts
type PipelineStatus =
	'RUNNING' | 'COMPLETED' | 'COMPLETED_WITH_ERRORS' | 'FAILED';
type PipelineSummary = {
	import: { rows: number; imported: number; invalid: number } | null; // null if the import didn't succeed
	enrich: {
		batches: number;
		failedBatches: number;
		enriched: number;
		failed: number;
	};
	images: {
		batches: number;
		failedBatches: number;
		processed: number;
		failed: number;
	};
};
type Pipeline = {
	id: string;
	userId: string;
	idempotencyKey: string;
	correlationId: string;
	status: PipelineStatus;
	importJobId: string;
	// How many of its jobs are in each status, by type — the import ('import.csv') and the
	// summary job ('pipeline.finalize') included. A missing key is 0.
	jobs: Partial<Record<JobType, Partial<Record<JobStatus, number>>>>;
	summary: PipelineSummary | null; // null until the pipeline finishes
	createdAt: string;
	finishedAt: string | null;
};
```

### `POST /pipelines` — import a catalog, then enrich and image it

Headers: `Idempotency-Key`. Body: `{ key: string }` — the key `POST /uploads` gave. Answers
**202** `Pipeline & { replayed: boolean }`.

Errors: `400 IDEMPOTENCY_KEY_*` · `400 VALIDATION_FAILED` (`"key: expected a key from POST
/uploads"`) · `422 IDEMPOTENCY_KEY_REUSED` · `422 UPLOAD_NOT_FOUND` ·
`429 TOO_MANY_UNFINISHED_JOBS` (3 imports already unfinished) · `429 TOO_MANY_RUNNING_PIPELINES`
(one at a time per account). A replay is answered as one even while the caps are full.

### `GET /pipelines/:id`

Answers `Pipeline`. `404 PIPELINE_NOT_FOUND`, also for another account's.

```jsonc
// running
{ "id": "…", "userId": "…", "idempotencyKey": "0b8e3c1a-…", "correlationId": "…",
  "status": "RUNNING", "importJobId": "…",
  "jobs": { "import.csv": { "SUCCEEDED": 1 },
            "ai.enrich": { "SUCCEEDED": 3, "RUNNING": 1, "QUEUED": 46 },
            "image.process": { "SUCCEEDED": 20 } },
  "summary": null, "createdAt": "…", "finishedAt": null }

// finished
{ …, "status": "COMPLETED_WITH_ERRORS", "finishedAt": "…",
  "summary": { "import": { "rows": 1001, "imported": 1000, "invalid": 1 },
               "enrich": { "batches": 50, "failedBatches": 1, "enriched": 975, "failed": 5 },
               "images": { "batches": 20, "failedBatches": 0, "processed": 990, "failed": 10 } } }
```

`summary` counts products only from batches that succeeded; `failedBatches` is the batches not
succeeded when the pipeline finished. A batch retried afterwards changes neither the status nor
the summary: the pipeline is a record of the run.

**Missing:** there is no `GET /pipelines` list, no cancel for a pipeline, and the view holds no ids
of its batch jobs (only `importJobId`). Workarounds are in [screens.md](screens.md).

---

## 5. Uploads

### `POST /uploads` — a slip to upload one CSV straight to S3

No body. Answers **200**:

```ts
type UploadSlip = {
	key: string; // 'uploads/<userId>/<uuid>.csv' — name it in POST /pipelines or POST /jobs
	url: string; // S3's address, 'https://<bucket>.s3.<region>.amazonaws.com/': POST the file there
	fields: Record<string, string>; // send all of these, first, then the file. Opaque: 'key',
	// 'bucket', 'Policy', 'X-Amz-Signature' and others — don't read, add or rename any
	expiresAt: string; // 60 seconds after it was made
	maxBytes: number; // 52 428 800 (50 MB)
};
```

Errors: `429 TOO_MANY_UPLOADS` (20 slips per rolling 24 hours, no `Retry-After`) and the rate
limit (10 a minute). Every slip counts, used or not. S3 itself enforces the key, a size of 1 byte
to `maxBytes`, and the expiry. How to send the file:
[integration.md §3](integration.md#3-uploading-a-csv).

---

## 6. Products

```ts
type Category =
	| 'apparel'
	| 'footwear'
	| 'accessories'
	| 'beauty'
	| 'home'
	| 'kitchen'
	| 'electronics'
	| 'toys'
	| 'sports'
	| 'books'
	| 'food'
	| 'other';

type Product = {
	id: string;
	userId: string;
	sku: string; // the store's own id, unique per account
	name: string;
	description: string | null;
	priceCents: number;
	currency: string; // ISO 4217, upper-case
	imageUrl: string | null; // the seller's original link: untrusted, don't render it
	image:
		| null // only when imageUrl is null
		| { status: 'PENDING' }
		| { status: 'READY'; thumb: string; medium: string; large: string } // signed links, 1 hour
		| { status: 'FAILED'; error: string | null };
	enrichment:
		| { status: 'PENDING' }
		| { status: 'READY'; category: Category; tags: string[] } // 0–5 tags, each ≤ 30 chars
		| { status: 'FAILED'; error: string | null };
	createdAt: string;
	updatedAt: string;
};
```

### `GET /products`

Query: `q?`, `priceMin?`, `priceMax?`, `currency?`, `enrichment?`, `category?`, `limit?`,
`cursor?` (§11: 2026-12-15, 2026-12-18). Sorted by sku A→Z. Answers `Page<Product>` with `total`.

No sort choice, no filter by tag, attribute or image, and no single-product route. A store holds
at most 500 products on Free and 5 000 on Pro.

### `GET /products/export` — the catalog as one CSV file

Query: `GET /products`' filters, without `limit` or `cursor`. Answers **200** `text/csv`, not the
envelope: every product the filters match, by sku, named in `Content-Disposition`. Its failures
are envelopes. Details in §11 (2026-12-21).

---

## 7. API keys (for the seller's own scripts)

Session only: an API key on these routes gets `403 API_KEY_NOT_ALLOWED`.

```ts
type ApiKeyScope = 'read' | 'write';
type ApiKey = {
	id: string;
	name: string;
	prefix: string; // first 12 characters, e.g. 'relay_AbC123' — show as 'relay_AbC123…'
	scopes: ApiKeyScope[];
	createdAt: string;
	lastUsedAt: string | null; // updated at most once a minute
	revokedAt: string | null;
	disabledAt: string | null; // disabledAt: a downgrade switched it off; an upgrade turns it back on
};
```

| Route                       | Body                                                            | Success                                                                            | Errors                                                                                                                               |
| --------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /api-keys`            | `{ name: string /* 1–100 */; scopes: ApiKeyScope[] /* ≥ 1 */ }` | **201** `ApiKey & { key: string }` — `key` is the secret, **shown this once only** | `429 TOO_MANY_API_KEYS` (the plan's keys: 1 on Free, 5 on Pro; switched-off keys don't count) · `403 API_KEYS_DISABLED` · 10 an hour |
| `GET /api-keys`             | —                                                               | **200** `ApiKey[]`, newest first, revoked ones included                            | —                                                                                                                                    |
| `POST /api-keys/:id/revoke` | —                                                               | **200** `ApiKey` (revoking twice is safe)                                          | `404 API_KEY_NOT_FOUND`                                                                                                              |

- `name` is trimmed, 1–100 characters; `scopes` may repeat a scope (it is kept once). The key is
  `relay_` and 43 more characters; `prefix` is its first 12.
- A `read` key may make the `GET`s of jobs, pipelines and products; a `write` key the `POST`s of
  jobs, pipelines and uploads. Nothing else: not `/auth`, not `/api-keys`, not `/admin`
  (`403 API_KEY_NOT_ALLOWED`), and not the socket. A script sends it as
  `Authorization: Bearer relay_…`. A revoked or unknown key is `401 UNAUTHORIZED`, a switched-off one `403 API_KEY_DISABLED`; a key used
  for a method its scopes don't cover is `403 API_KEY_SCOPE_MISSING`.
- While the operator has keys turned off (`API_KEYS_ENABLED=false`), `POST /api-keys` and every
  request made with a key answer `403 API_KEYS_DISABLED`; listing and revoking still work. The
  dashboard can't ask whether keys are on: show the error when it comes.
- Rotating means revoking the old key first, then making the new one.

---

## 8. Admin (role `ADMIN` only — not in the OpenAPI document)

Anyone else gets `403 FORBIDDEN` (message `"Forbidden"`); an API key gets
`403 API_KEY_NOT_ALLOWED`. Read the role from `user.role`. An account becomes an admin only by a
database update (relay-api README), and the role reaches the token at the next sign-in or
refresh.

- `GET /admin/api-keys?email=&status=active|revoked&limit=&cursor=` → **200**
  `Page<ApiKey & { owner: { id: string; email: string } }>`, newest first. `email` must be a whole,
  valid address (an exact match in any case, not a search); leave out what you don't filter on.
  `status=active` means not revoked, so it includes keys a downgrade switched off (`disabledAt`); no
  filter picks those out (`relay-api/src/api-keys/api-keys.service.ts`).
- `POST /admin/api-keys/revoke` with `{ email?: string; dryRun?: boolean }` → **200**
  `{ matched: number; revoked: number }` (`dryRun`: `revoked: 0`, `matched` is how many would be).
  **Without `email` it revokes every account's keys.** Only unrevoked keys count, switched-off ones
  included, so on a real revoke `matched` equals `revoked`
  (`relay-api/src/api-keys/api-keys.service.ts`). Rate limit 10 a minute, dry runs included: a count
  and its revoke spend two.

These are optional for the dashboard; build them last, if at all.

---

## 9. Every error code

| `code`                       | Status | When                                                                                                                                                                                                                         |
| ---------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VALIDATION_FAILED`          | 400    | A body, query or path the schema refuses; has `details`                                                                                                                                                                      |
| `BAD_REQUEST`                | 400    | Malformed JSON                                                                                                                                                                                                               |
| `IDEMPOTENCY_KEY_REQUIRED`   | 400    | `POST /jobs`, `/pipelines` without the header                                                                                                                                                                                |
| `IDEMPOTENCY_KEY_RESERVED`   | 400    | The key starts with `pipeline:`                                                                                                                                                                                              |
| `UNAUTHORIZED`               | 401    | No token, a bad one or an expired one; or an unknown or revoked API key                                                                                                                                                      |
| `INVALID_CREDENTIALS`        | 401    | Login failed; or refresh for an account that is gone                                                                                                                                                                         |
| `INVALID_REFRESH_TOKEN`      | 401    | Refresh token expired, used, revoked or forged                                                                                                                                                                               |
| `FORBIDDEN`                  | 403    | Not an admin, on `/admin/*`                                                                                                                                                                                                  |
| `API_KEY_NOT_ALLOWED`        | 403    | A key where only a session may go                                                                                                                                                                                            |
| `API_KEY_SCOPE_MISSING`      | 403    | A key without the scope the method needs                                                                                                                                                                                     |
| `API_KEYS_DISABLED`          | 403    | The operator turned API keys off: `POST /api-keys`, or any request made with a key. **`API_KEY_DISABLED`** (403, no S): this one key was switched off by a downgrade                                                         |
| `NOT_FOUND`                  | 404    | No such route                                                                                                                                                                                                                |
| `JOB_NOT_FOUND`              | 404    | No such job on this account                                                                                                                                                                                                  |
| `PIPELINE_NOT_FOUND`         | 404    | No such pipeline on this account                                                                                                                                                                                             |
| `ERROR_REPORT_NOT_FOUND`     | 404    | No report for this job (see §3)                                                                                                                                                                                              |
| `API_KEY_NOT_FOUND`          | 404    | No such key on this account                                                                                                                                                                                                  |
| `EMAIL_ALREADY_REGISTERED`   | 409    | Register with a used email                                                                                                                                                                                                   |
| `JOB_NOT_DEAD_LETTERED`      | 409    | Retry of a job that hasn't failed                                                                                                                                                                                            |
| `JOB_ALREADY_FINISHED`       | 409    | Cancel of a job that succeeded or failed                                                                                                                                                                                     |
| `JOB_NOT_CANCELLABLE`        | 409    | Cancel of a `pipeline.finalize` job                                                                                                                                                                                          |
| `PAYLOAD_TOO_LARGE`          | 413    | Body over 60 000 bytes                                                                                                                                                                                                       |
| `UNSUPPORTED_MEDIA_TYPE`     | 415    | A body in a charset the parser can't read                                                                                                                                                                                    |
| `IDEMPOTENCY_KEY_REUSED`     | 422    | The same key with a different body                                                                                                                                                                                           |
| `UPLOAD_NOT_FOUND`           | 422    | The upload key isn't yours, or the file isn't in S3 (not yet, or expired after 7 days)                                                                                                                                       |
| `TOO_MANY_REQUESTS`          | 429    | Rate limit; has `Retry-After`                                                                                                                                                                                                |
| `TOO_MANY_UNFINISHED_JOBS`   | 429    | Cap: too many queued or running jobs of that type                                                                                                                                                                            |
| `TOO_MANY_RUNNING_PIPELINES` | 429    | Cap: a pipeline is already running                                                                                                                                                                                           |
| `TOO_MANY_UPLOADS`           | 429    | Cap: 20 upload slips in 24 hours                                                                                                                                                                                             |
| `TOO_MANY_API_KEYS`          | 429    | Cap: the plan's active keys are all in use (1 on Free, 5 on Pro)                                                                                                                                                             |
| `INTERNAL_ERROR`             | 500    | Anything unexpected                                                                                                                                                                                                          |
| `SERVICE_UNAVAILABLE`        | 503    | `GET /ready` while Postgres or Redis is down (§1 "The envelope"); the dashboard doesn't call it. This app's own session handlers answer it too when the API can't be reached ([integration.md §1](integration.md#1-session)) |

The codes inside a job's own `error` (`ATTEMPT_FAILED`, `TERMINAL_FAILURE`, …) are not HTTP
errors: they are data on the job, explained in [domain.md §2](domain.md#2-jobs).

Suggested copy for each, and which ones need special handling, is in
[domain.md §8](domain.md#8-what-to-tell-the-user).

---

## 10. Billing (plans: Free and Pro)

Added after §1–§9, so the line numbers cited elsewhere stay put. Session only: an API key on these
routes gets `403 API_KEY_NOT_ALLOWED`. Stripe runs in **test mode**: the card `4242 4242 4242 4242`,
any future date and any CVC, always pays. The limits of each plan are in
[domain.md](domain.md).

```ts
type Plan = 'FREE' | 'PRO';
type Billing = {
	plan: Plan;
	billingEnabled: boolean; // false: the server has no Stripe, so hide Upgrade and Manage
	subscription: {
		status: string; // Stripe's: 'active', 'trialing', 'past_due', 'canceled', …
		currentPeriodEnd: string | null; // when Pro renews, or ends if cancelAtPeriodEnd
		cancelAtPeriodEnd: boolean; // cancelled in the Portal, still Pro until currentPeriodEnd
	} | null; // null: never subscribed
	limits: { aiProductsPerMonth: number; products: number; apiKeys: number };
	usage: {
		aiProducts: number; // products sent to the model this month (UTC)
		aiResetsAt: string; // the 1st of next month, 00:00 UTC
		products: number;
		apiKeys: number; // active keys: neither revoked nor switched off
	};
};
```

| Route                    | Body | Success                                    | Errors                                                                              |
| ------------------------ | ---- | ------------------------------------------ | ----------------------------------------------------------------------------------- |
| `GET /billing`           | —    | **200** `Billing`                          | —                                                                                   |
| `POST /billing/checkout` | —    | **200** `{ url: string }`: Stripe Checkout | `409 ALREADY_SUBSCRIBED` · `503 BILLING_DISABLED` · 20 an hour                      |
| `POST /billing/portal`   | —    | **200** `{ url: string }`: Stripe's Portal | `409 NO_SUBSCRIPTION` (never opened checkout) · `503 BILLING_DISABLED` · 20 an hour |

- **Upgrade:** `POST /billing/checkout`, then send the browser to `url` (a full navigation, not a
  fetch). Stripe sends it back to the billing page with `?checkout=success` or
  `?checkout=cancelled`.
- **Coming back from a payment doesn't make the account Pro yet.** Only Stripe's webhook does,
  usually within seconds. On `?checkout=success`, show "Checking your upgrade…" and refetch
  `GET /billing` every 2 seconds until `plan` is `'PRO'`; after 30 seconds stop and say "Your
  upgrade is taking longer than usual; refresh in a minute." Never set the plan from the URL.
- **Manage or cancel:** `POST /billing/portal`, then the same navigation. Stripe sends the browser
  back with `?portal=closed`; refetch `GET /billing` then. A cancellation keeps Pro until
  `currentPeriodEnd` (`cancelAtPeriodEnd: true`): show "Pro until 14 January 2027".
- `status: 'past_due'` is still Pro (Stripe is retrying the card): show a warning with a Manage
  button, not a downgrade.
- A downgrade switches surplus API keys off (`disabledAt`, §7) and refuses new products past the
  Free limit; nothing is deleted.
- Error codes, in addition to §9: `ALREADY_SUBSCRIBED` (409, the account is already on Pro),
  `NO_SUBSCRIPTION` (409, the Portal for an account that never opened checkout), `BILLING_DISABLED`
  (503, the server has no Stripe; `billingEnabled` says so before the click).
- **Ask for the link on the click, then go straight to it.** A Portal link expires within minutes
  (Stripe then shows "this page has expired"), a Checkout link within a day. Never make one when
  the page loads, and never store one.
- **"Pro until …" only while `plan` is `PRO`.** `cancelAtPeriodEnd` says the subscription ends
  rather than renews, whichever way Stripe recorded it, and it can stay `true` on a subscription
  that already ended or stopped paying (`canceled`, `unpaid`), when `plan` is `FREE`. Read `plan`
  first: on Free, show Free and the Upgrade button, whatever the flag says.
- **A sync on the same plan leaves the keys alone.** A key made on Free after revoking the one
  that was on stays on when Stripe sends the plan again; only a change of plan switches keys on
  or off. The ones switched off stay listed with `disabledAt`.
- **`409 ALREADY_SUBSCRIBED` right after paying** means Stripe has the payment and the webhook has
  not brought it in yet: say "Checking your upgrade…" and keep polling `GET /billing`,
  rather than showing an error.
- **`409 NO_SUBSCRIPTION` from the Portal on a Pro account** means Stripe no longer has the
  account's customer (the sandbox's test data was deleted). The API has put the account on Free:
  refetch `GET /billing`, and show the Upgrade button again.

---

## 11. Changed since this guide was written

Added at the end, so the line numbers cited elsewhere stay put. Each entry overrides what the
sections above say on the same point. Every entry below is on the API's `dev` and `main`.

- **2026-12-15 · `GET /auth/me`, and the user in the refresh answer.** `POST /auth/refresh` now
  answers as login does, `Session` (`{ accessToken, refreshToken, user }`), not `Tokens`: §2's "Only
  login returns the `user`" and integration.md §1's "without the user" no longer hold. A reload
  learns who is signed in from the refresh it already makes. `GET /auth/me` answers `User`, read
  from the database at that moment, so a role changed since login shows before the token carries
  it. Session only: an API key gets `403 API_KEY_NOT_ALLOWED`; no token, `401`.
- **2026-12-17 · More in a READY enrichment: attributes, an SEO pair, a description when
  missing.** `enrichment`, when `READY`, gains three fields beside `category` and `tags`
  ([enrichment.md](enrichment.md) is the task that builds on it):

  ```ts
  type AddedToReadyEnrichment = {
  	attributes: {
  		brand: string | null; // ≤ 50 chars
  		color: string | null; // ≤ 40, as a shopper says it: 'black', 'navy/white'
  		material: string | null; // ≤ 60
  		size: string | null; // ≤ 30, as the text writes it: '42', 'M', '500 ml'
  		gender: 'male' | 'female' | 'unisex' | null;
  		ageGroup: 'adult' | 'kids' | 'toddler' | 'infant' | 'newborn' | null;
  	};
  	seo: { title: string; description: string }; // ≤ 60 and ≤ 160 chars, always both
  	generatedDescription: string | null; // ≤ 1 000 chars
  };
  ```

  Each attribute is read from the product's text and its photo, and is `null` where neither shows one: never guessed, so `null` is common and normal.
  `generatedDescription` is written only for a product whose own `description` is `null`, and
  never replaces it: show it as a suggestion where the description is empty. It is also `null`
  when the name says too little (`Mug`). Once the seller gives the product a description, its
  enrichment reads `PENDING` until it is enriched again, which leaves `generatedDescription`
  `null`. Every product enriched before this change reads `PENDING` until its next import or
  `ai.enrich`: the instructions changed, so each is asked again.

- **2026-12-17 · Enrichment sees the product's photo, and a pipeline makes photos first.** No
  field or status changed. The model now reads a product's photo (the `medium` size) beside its
  text, so a READY enrichment can name a color only the photo shows. A product enriched before its
  photo was made, or whose `imageUrl` changed since, reads `enrichment: { "status": "PENDING" }`
  until it is enriched again. In a pipeline, a product with an image is enriched after its image
  batch finishes, so `jobs["ai.enrich"]` in `GET /pipelines/:id` keeps growing while image batches
  run: show it as a running count, not a total known at the start.
- **2026-12-15 · Search and a total: `GET /products?q=`.** `q` (1–100 characters, trimmed) finds
  products whose sku or name contains it, in any case; `%` and `_` are plain characters. The page
  gains `total`: how many products match, the same number on every page, the whole catalog without
  `q`. Still sorted by sku; send the same `q` with every `cursor`. §6's "no search … no total" no
  longer holds, nor screens.md's advice to filter the loaded rows. Still no filter by category,
  status or attribute, and no sort choice.
- **2026-12-15 · `GET /pipelines`, the account's pipelines.** Query: `status?` (`PipelineStatus`),
  `limit?`, `cursor?`. Newest first. Answers `Page<Pipeline>`, each item as `GET /pipelines/:id`
  answers it. §4's "there is no `GET /pipelines` list" and screens.md's import-history workaround
  no longer hold.
- **2026-12-15 · `GET /jobs?pipelineId=`, one pipeline's jobs.** The import, its batches and the
  summary job, with the other filters: `&status=DEAD_LETTERED` gives a pipeline's failed batches,
  `&type=ai.enrich` its AI cost to add up. Another account's or an unknown pipeline answers an empty
  list, not a 404. `GET /jobs/dead-letters` has no `pipelineId`.
- **2026-12-15 · `job.updated` names the job.** The event always has `type` and `pipelineId`
  (`null` outside a pipeline). integration.md's "no `type`, no `pipelineId`" no longer holds: a
  pipeline batch the cache has never seen can be placed without `GET /jobs/:id`.
- **2026-12-15 · `POST /auth/password`, a password change while signed in.** Session only. Body
  `{ currentPassword: string; newPassword: string /* ≥ 8 chars */ }`. Answers **200** `Session`, as
  login does: store the new tokens. Every other refresh token of the account is revoked, so other
  devices are signed out at their next refresh. Access tokens already issued work until they
  expire (15 minutes). A wrong `currentPassword` is **`403 WRONG_PASSWORD`**, not a 401, so don't
  sign the user out on it; add the code to the error map. 10 an hour (`429`). There is no password
  reset by email.
- **2026-12-15 · A model outage reads in words.** An `ai.enrich` batch dead-lettered because the
  AI provider was down had `Internal error; … correlationId …` as its message. It now says why:
  `The AI model is unavailable: its API answered 503`, `… Relay could not reach its API`,
  `… its API refused Relay's key (401)`, `… Relay's usage limit with it is reached (429)`, or
  `The AI model gave no reply within 60000 ms`, with code `ATTEMPTS_EXHAUSTED`. domain.md's
  "Internal error" row no longer covers the AI provider. Show the message as it is.
- **2026-12-18 · Filters on `GET /products`: price, currency, enrichment state, category.** On the
  API's `dev` since 2026-12-18 (relay-api #33), and on `main` and the live server since 2026-12-19
  (#34, `3edbbb9`, the commit the e2e workflow pins). All optional, and-ed with each other and
  with `q`:

  | Parameter              | Values                       | Matches                                                                                                                   |
  | ---------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
  | `priceMin`, `priceMax` | whole cents, 0–999 999 999   | `priceCents` within the bounds, inclusive, **whatever the currency**                                                      |
  | `currency`             | three letters, any case      | `currency`, such as `EUR`                                                                                                 |
  | `enrichment`           | `PENDING`, `READY`, `FAILED` | the `enrichment.status` the list reports: a product enriched from text or a photo it has since replaced matches `PENDING` |
  | `category`             | the 12 categories of §6      | a READY enrichment's category, so it implies `READY`: `enrichment=PENDING&category=kitchen` matches nothing               |
  - **More than one value: repeat the parameter**, `enrichment=READY&enrichment=FAILED`. A comma
    list (`READY,FAILED`) is refused. `new URLSearchParams({ enrichment: [...] })`, which
    RTK Query's `params` uses, joins an array with commas: `append` each value instead.
  - **Currency:** prices are compared as stored. In a catalog that mixes currencies, send
    `currency` with a price range.
  - `total` counts what matches every filter, the same on every page. A cursor is a sku, so one
    taken under some filters goes on from that sku under others: drop it when the filters change.
  - `400 VALIDATION_FAILED` for `priceMin > priceMax`, a negative, fractional or empty price, an
    unknown or empty `enrichment` or `category`, and any parameter the route doesn't take.

- **2026-12-21 · `GET /products/export`, the catalog as one CSV file.** On the API's `main` and
  the live server since 2026-12-21 (relay-api #39, `f814c3f`). A seller takes Relay's work back
  to their store, or edits the file and imports it again.
  - **Query:** `q?`, `priceMin?`, `priceMax?`, `currency?`, `enrichment?`, `category?`, exactly as
    `GET /products` takes them (2026-12-18, above), and-ed alike. No `limit` and no `cursor`: any
    other parameter is `400 VALIDATION_FAILED`. Every product they match comes, by sku, whatever
    the plan holds (at most 5 000).
  - **Answer:** `200`, `Content-Type: text/csv; charset=utf-8`,
    `Content-Disposition: attachment; filename="products-YYYY-MM-DD.csv"` (the day in UTC). UTF-8
    with a byte order mark, header row first. No match is a file with the header row only, not an
    error. Failures before the file starts (`400`, `401`, `403` for a write-only API key,
    `429 TOO_MANY_REQUESTS` with `Retry-After`, `500`) are the usual JSON envelopes.
  - **Columns, in order:** `sku`, `name`, `price`, `currency`, `description`, `imageUrl` (the
    import's six, under its names, so the file imports back as it is), then `enrichmentStatus`,
    `category`, `tags`, `brand`, `color`, `material`, `size`, `gender`, `ageGroup`, `seoTitle`,
    `seoDescription`, `generatedDescription`, `imageStatus`. `price` is the main unit with two
    decimals (`59.00`). The enrichment's columns are empty unless `enrichmentStatus` is `READY`
    (an answer about text or a photo the product has since replaced is left out); `tags` are
    joined by `, `; `imageStatus` is empty for a product with no `imageUrl`. No image link is
    signed.
  - **Formulas:** a cell starting with `=`, `+`, `-`, `@`, a tab or a carriage return, or their
    full-width forms (`＝`, `＋`, `－`, `＠`), is written with a `'` before it, so a spreadsheet
    doesn't run it. The import now takes that `'` off again, before those characters only: a
    seller's own leading `'` before one of them is lost on import. The route's OpenAPI text names
    only `=`, `+`, `-` and `@`.
  - **Importing it back:** the import now leaves a product whose row holds the values it already
    has untouched, `updatedAt` included, so an exported file imported unchanged changes no
    product.
  - **10 a minute** per account (§1), a counter of its own.
  - **Cut off:** the file is streamed 500 products at a time, and the first batch is read before
    anything is sent, so a failure there is still an envelope. A failure after the answer started
    cuts the connection: the client sees a download that fails (a body that ends with a network
    error), never a short file that looks complete, and never an envelope after `200`.
  - **CORS** now exposes `Content-Disposition`, beside `X-Request-Id` and `Retry-After`, so a
    page can read the file's name.
  - How the dashboard downloads it: integration.md §4.

- **2026-12-21 · The unfinished-jobs refusal names the type in words.** The
  `429 TOO_MANY_UNFINISHED_JOBS` message now reads "At most 3 CSV import jobs can be unfinished at
  once; try again when one of them finishes" ("image processing", "AI enrichment" for the other
  two types). Code, status and the absence of `Retry-After` are unchanged; the dashboard still
  shows the message as it is.

- **2026-12-22 · `GET /jobs/dead-letters/counts`, the failed jobs counted by reason.** On the
  API's `main` since 2026-12-22 (relay-api #42, `b187860`, for issue #41). Its commit says why:
  "The dashboard counted its Failed jobs tabs with three dry runs of POST /jobs/retry, each
  spending one of its 10 a minute, so opening the page a few times in a minute left Retry all
  refused."
  - **Query:** the list's filters less `errorCode`: `type?`, `deadLetteredFrom?`,
    `deadLetteredTo?`. `errorCode`, `limit`, `cursor` and `dryRun` are `400 VALIDATION_FAILED`.
  - **Answer:** `200 { total, byErrorCode, settledBefore }`, every code named, `0` when none; the
    four read in one repeatable-read snapshot, so the total agrees with them.
  - **`settledBefore`:** "the server's clock less how long a dead letter can commit after its
    finishedAt, the finish transaction's 2 s wait and 5 s run plus 1 s of allowance. Sent as
    deadLetteredTo, it names a fixed set with no client clock involved" (the commit; D39). The
    dashboard used to fix Retry all's end 10 s before the browser's clock; it now takes the earlier
    of `settledBefore` and the user's own end, from a counts read made when Retry all is pressed.
  - **Rate limit:** the baseline, 300 a minute, as the list has.
  - The route's section in §3 above has the details.
