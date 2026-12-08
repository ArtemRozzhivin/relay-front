# 0005 · The CSV goes from the browser straight to S3, with `XMLHttpRequest`

- **Status:** accepted
- **Date:** 2026-12-06
- **Decided by:** the lead (plan task F4.3), from `docs/relay/integration.md` §3
- **Spec:** [`docs/specs/csv-import.md`](../specs/csv-import.md)

## Context

An import file can be 50 MB. Relay never receives it: `POST /uploads` signs an S3 **presigned
POST** (a "slip") for one key under the caller's prefix, and the browser sends the file to
`slip.url` as an HTML form would (`docs/relay/api.md` §5,
`relay-api/src/storage/storage.service.ts`, `signUpload`). S3 enforces the policy the API signed:
that key, 1 byte to 50 MB, and an expiry 60 seconds after signing, measured to the **start** of
the upload (`relay-api/src/uploads/uploads.service.ts`, `UPLOAD_EXPIRES_IN_SECONDS`). Every slip
counts against 20 per account per rolling 24 hours, used or not.

The form must carry every slip field, in order, then `file` last (S3 ignores anything after it),
and no other field or header: no `Authorization`, no `Content-Type` written by hand, no cookies.
S3 answers `204` with no body when it stored the file, or XML (`<Error><Code>…</Code>…`) when it
refused. Without the bucket's CORS rule for the dashboard's origin, the browser blocks the answer
and the app sees a network failure even when the file was stored (`docs/relay/integration.md`
§3).

The new-import screen shows a progress bar for the upload (IMPORT-08): 50 MB on a slow connection
takes minutes.

## Decision

- The upload is `uploadToPresignedPost(slip, file, { onProgress, signal })` in
  `src/features/start-import/api/`, built on `XMLHttpRequest`: the only browser API that reports
  how much of a **request body** has been sent (`xhr.upload.onprogress`).
- It never goes through RTK Query's `baseQuery`, which would prefix the API's base URL and add the
  Bearer token. It sets no header and no `withCredentials`, and appends the slip's fields as they
  came, then `file`.
- It never throws: it resolves a typed result, `{ ok: true }` only on `204`, otherwise a failure of
  kind `expired` (`AccessDenied`), `too-large` (`EntityTooLarge`), `refused` (any other answer,
  with its status and its code), `network` (no answer: offline, or a bucket CORS refusal) or
  `aborted`.
- S3's body is untrusted text. Only the first `<Code>` element is read, and only when it is a plain
  word of letters and digits; the message and the rest of the body are never read, shown or kept.
  The slip's fields appear in no result, log or toast.
- It settles from the `AbortSignal` itself, then calls `xhr.abort()`, and ignores every later XHR
  event, so a late answer can't turn a cancelled upload into a success.

## Alternatives considered

- **`fetch` with a `FormData` body** (the example in `integration.md` §3). Simpler and
  promise-based, but `fetch` reports no upload progress: a streamed `ReadableStream` request body
  needs `duplex: 'half'`, HTTP/2 or later, and support that Safari and Firefox don't have, and
  presigned POST needs a multipart form, not a raw stream.
- **Through the RTK Query client.** It would send the API's base URL and an `Authorization`
  header that S3 refuses; and an upload is not cacheable API data.
- **Through the Next server** (a route handler or rewrite that forwards the file). Every byte would
  pass through the dashboard's server, against Relay's design, and the slip's 60-second start
  would include the hop. The plan forbids proxying to Relay or S3 (`docs/STRUCTURE.md` → Next.js
  integration).
- **A third-party upload library** (Uppy's AWS S3 plugin, axios). A new dependency for one
  request, and a CCR on `package.json`; XHR does what is needed in under a hundred lines.

## Consequences

- An upload progress listener makes the browser send a CORS preflight to S3 first; the bucket's
  rule must allow `POST` with any header from the dashboard's origin (`docs/relay/README.md` → Run
  both locally). Without it, every upload fails as `network`, and each retry spends a slip.
- `network` can't tell "not stored" from "stored but the answer was blocked". The flow never
  submits after it (an unconfirmed key is never sent to `POST /pipelines` or `POST /jobs`); retrying
  costs a new slip.
- Tests use MSW, which intercepts XHR: Node's `FormData`, `Blob` and `File` are stubbed per test
  (`installNodeFormData`) so the multipart body arrives readable. MSW fires one synthetic progress
  event and no `abort` event, so the percent maths (`toUploadPercent`) is tested as a pure
  function, and abort is tested through the signal. MSW models no CORS: the bucket rule is checked
  in the demos and end-to-end tests only.
