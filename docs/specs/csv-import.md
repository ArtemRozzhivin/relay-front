# CSV import

## Summary

How a signed-in user turns a CSV file on their computer into an import: the browser checks the
file, asks Relay for an upload slip, sends the file **straight to S3** with it, then starts either a
pipeline (import, then AI enrichment and images) or an import alone. It is complex because four
parties answer in turn (the browser, `POST /uploads`, S3, `POST /pipelines` or `POST /jobs`), each
can fail differently, and two budgets are spent on the way: 20 upload slips per account per rolling
24 hours, and one running pipeline per account. A wrong retry starts the same work twice, or burns
a slip for nothing.

What the API does is in [`api.md` §1 (Idempotency-Key)](../relay/api.md#idempotency-key),
[§4 (pipelines)](../relay/api.md), [§5 (uploads)](../relay/api.md) and
[`integration.md` §3](../relay/integration.md#3-uploading-a-csv); this spec says what the dashboard
does about it. Why the upload is an `XMLHttpRequest` straight to S3:
[ADR 0005](../adr/0005-browser-upload-via-xhr.md). The pipeline page that follows has its own spec,
`pipeline.md`.

Covers IMPORT-01..20 and X-IDEM-01..04 ([`docs/requirements.md`](../requirements.md)).

## Actors & permissions

- **Signed-in user**, role `USER` or `ADMIN` — the only actor. Every API call carries their access
  token through the base query; the session layer handles a `401`
  ([`session.md` §5](session.md#5-a-request-meets-a-401)). A visitor never reaches `/imports/new`.
- **S3** — stores the file under the key the API minted, if the policy the API signed allows it.
  It answers the browser directly, not through Relay.
- **Another tab of the same account** — shares the account's budgets (slips, the running pipeline,
  three unfinished imports, the per-route rate limits), not its Idempotency-Keys.

## Preconditions

- The user is signed in, and the API and the worker run (without the worker the import waits in
  **Waiting**).
- The S3 bucket's CORS rule allows the dashboard's origin, `POST`, any header
  ([`docs/relay/README.md`](../relay/README.md#run-both-locally)). Without it every upload fails as
  a network failure ([Failure & edge cases](#failure--edge-cases)).
- For **Import and enrich**: no pipeline of the account is running. The screen knows this from the
  current-pipeline lookup when it can (IMPORT-14); otherwise the API says so at submit.

## Flow

1. **Check the file** — in the browser, before anything is sent.
2. **Choose** — **Import and enrich** (`POST /pipelines`) or **Import only** (`POST /jobs`, type
   `import.csv`).
3. **Start** — one click makes one Idempotency-Key; Start is disabled until the flow ends.
4. **Slip** — `POST /uploads`, right before the upload.
5. **Upload** — the file to `slip.url`, with a progress bar.
6. **Submit** — only after S3 answered `204`.
7. **Go** — to `/pipelines/[id]` or `/jobs/[id]`.

### 1. Check the file

The user drops or picks one file (IMPORT-01). `checkCsvFile(file)` runs these checks in order and
stops at the first that fails. No slip is requested for a refused file (IMPORT-02): each slip
spends one of the day's 20, used or not.

| #   | Check                                                                                                                                                           | Refused as                        | Reads the file?        |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ---------------------- |
| 1   | The name ends in `.csv`, any case (`EXPORT.CSV` passes; `products.csv.txt`, `products.xlsx` don't). The MIME type isn't used: browsers report CSV under several | `not-csv`                         | no                     |
| 2   | The size is at least 1 byte                                                                                                                                     | `empty`                           | no                     |
| 3   | The size is at most 50 MB (`MAX_FILE_BYTES` = 52 428 800 bytes, the API's `maxBytes`)                                                                           | `too-large`                       | no                     |
| 4   | The browser can read the first 64 KiB                                                                                                                           | `unreadable`                      | the first 64 KiB, once |
| 5   | A complete header row exists within those 64 KiB                                                                                                                | `no-header`                       | (same read)            |
| 6   | The header, split on commas with CSV quoting, BOM stripped, cells trimmed, case ignored, names `sku`, `name`, `price`, `currency`                               | `semicolons` or `missing-columns` | (same read)            |

- **The header is the first line with content**, as the API reads it: blank and whitespace-only
  lines before it are skipped (`relay-api/src/jobs/handlers/import-csv/import-csv.parse.ts`,
  `skip_empty_lines`). Quoted header cells (`"sku"`) count. Extra columns, in any order, are fine.
- **Semicolons:** when a required column is missing and a header cell holds a `;`, the file is
  refused for its separator rather than for its columns: the API reads commas only, so fixing the
  names alone wouldn't help.
- **Why 64 KiB:** the API fails a whole file with a row over 64 KiB, so a header it accepts always
  ends inside that read. A header that doesn't (too long, or a quote that never closes) is refused
  as `no-header`.
- Only `sku`, `name`, `price` and `currency` are checked. Prices, currencies, image links and row
  counts are the API's to judge, row by row, after the upload: bad rows become the import's
  `invalid` count and its error report, not a refused file.

**Preview** (IMPORT-03): the same read gives the header and the first 10 data rows
(`PREVIEW_ROWS`), parsed with standard CSV quoting: a comma or a line break inside quotes stays in
the cell, `""` inside quotes is one `"`, rows may end in LF, CRLF or a lone CR, unquoted cells are
trimmed, blank lines are skipped. A row cut by the 64 KiB boundary is left out. The file is never
read past 64 KiB in the browser. Cells are shown as text, never as HTML.

### 2. Choose

- **Import and enrich** → `POST /pipelines { key }`. Disabled, with a link to the running pipeline,
  when the current-pipeline lookup finds one running (IMPORT-14).
- **Import only** → `POST /jobs { type: 'import.csv', payload: { key } }`. Never blocked by a running
  pipeline; the API caps unfinished imports at three.

There is no separate AI or images switch, and no column mapping on the API side (IMPORT-17).

### 3. Start: one click, one key

- The click makes one Idempotency-Key (`useIdempotencyKey`, a UUID, never starting `pipeline:`).
  It is held in memory for this attempt and covers the submit and every resend of it (IMPORT-05,
  X-IDEM-01). A new key is made only for a new click after the attempt ended, or after
  `IDEMPOTENCY_KEY_REUSED` (X-IDEM-03).
- Start is disabled from the click until the flow navigates or fails (IMPORT-18). The flow ignores
  a second start while one is running, so a double click that lands before the button disables
  still runs once.
- While the upload or the submit runs, leaving the page asks for confirmation (`beforeunload`,
  L22). Navigating inside the app aborts an upload through its `AbortSignal`.

### 4. Ask for the slip

`POST /uploads`, no body, **right before** the upload: S3 holds the slip to a start within 60
seconds of signing (IMPORT-06). The slip is never requested early, cached, or reused for a later
click.

- If the file is larger than `slip.maxBytes` (the API lowered its limit), stop before uploading
  with the too-large copy. The slip is spent.
- Errors: [`TOO_MANY_UPLOADS`, `TOO_MANY_REQUESTS`, no answer](#failure--edge-cases) (IMPORT-13).

### 5. Upload to S3

`uploadToPresignedPost(slip, file, { onProgress, signal })` (IMPORT-07, IMPORT-08):

- `POST slip.url` with `XMLHttpRequest`, never through the API client.
- A multipart form: every `slip.fields` entry first, as given, in the given order, then `file`,
  last. No other field. No request header (the browser writes the multipart `Content-Type`), no
  `Authorization`, no cookies.
- Progress: `onProgress(percent)`, a whole number 0–100 of the request body sent, rounded down so
  100 means every byte left the browser. Then the bar waits for S3's answer.
- The result never throws. Only `204` is success. Any other answer is read as untrusted text: only
  the first `<Code>` element is used, and only when it is a plain word of letters and digits.

| S3 answers                                          | Result                   | What the flow does                                                                                                                                              |
| --------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `204`                                               | `ok`                     | Submit (step 6)                                                                                                                                                 |
| `403` `AccessDenied` (the slip expired)             | `expired`                | **Once per click, by itself:** a new slip and the upload again, same Idempotency-Key, telling the user it used another upload. A second `expired` ends the flow |
| `400` `EntityTooLarge`                              | `too-large`              | Ends; no retry: choose another file                                                                                                                             |
| any other status or code (`SignatureDoesNotMatch`…) | `refused` (status, code) | Ends; **Try again** starts over from a new slip                                                                                                                 |
| no answer: offline, or the bucket's CORS refusal    | `network`                | Ends; never submits ([below](#rules--invariants)); **Try again** starts over from a new slip                                                                    |
| the signal aborted                                  | `aborted`                | Ends silently (the user left, or cancelled)                                                                                                                     |

### 6. Submit

Only after `204` (IMPORT-10), with the key from the slip and the click's Idempotency-Key:
`startPipeline({ key, idempotencyKey })` or `submitJob({ type: 'import.csv', payload: { key },
idempotencyKey })`.

- **`202`**, `replayed` `false` or `true`: success either way (X-IDEM-02). The answer goes into the
  cache (the entities upsert it).
- **An ambiguous failure** — no answer, a timeout, `5xx` — may have started the work. **Try again**
  resends the **same body and key**, without uploading again (IMPORT-11): if the first one went
  through, the API answers it as a replay.
- Refusals: [the table below](#failure--edge-cases) (IMPORT-12). The uploaded file stays in S3 for 7
  days, so a submit retried later needs no new upload.

### 7. Go

`/pipelines/[id]` for a pipeline, `/jobs/[id]` for an import alone (`ROUTING_PATH.PIPELINE_DETAILS`,
`ROUTING_PATH.JOB_DETAILS`). The key is dropped.

### Optional: rename the header (column mapping)

The API maps no columns (IMPORT-16). A browser-side mapping rewrites only the header row:
`renameHeader(file, header, names)` uploads `new Blob([newHeader, file.slice(header.bytes)])`.

- `header.bytes` is the old header's length **in bytes in the file**: the BOM (3 bytes), any blank
  lines before it, every byte of its cells and its line ending. It is counted on the bytes, not on
  decoded text, so it stays exact for a header that isn't valid UTF-8 (an Excel "CSV" in
  Windows-1252).
- The new header keeps the old line ending (none for a header-only file) and quotes a name that
  holds a comma, a quote or a line break. It carries no BOM; the API accepts either.
- Every byte after the header goes up unchanged. The renamed file is checked again before a slip is
  requested.

## States & transitions

The flow as planned. The state machine as built (`model/use-start-import.ts`) is recorded here by
the task that builds it.

| From            | Event                            | To                         | Side effects                                              |
| --------------- | -------------------------------- | -------------------------- | --------------------------------------------------------- |
| idle            | a file passes the check          | checked                    | preview shown                                             |
| idle, checked   | a file is refused                | idle                       | the problem's copy; no request                            |
| checked         | Start                            | requesting-slip            | one Idempotency-Key; Start disabled; `beforeunload` on    |
| requesting-slip | slip `200`                       | uploading                  | upload starts at once                                     |
| requesting-slip | slip refused or no answer        | failed (slip)              | copy per code; no upload                                  |
| uploading       | `204`                            | submitting                 | submit with the slip's key                                |
| uploading       | `expired`, first time this click | requesting-slip            | "it used another upload"; same Idempotency-Key            |
| uploading       | any other failure                | failed (upload)            | copy per result; nothing submitted                        |
| submitting      | `202` (replayed or not)          | done                       | cache upserted; navigate; key dropped; `beforeunload` off |
| submitting      | ambiguous failure                | failed (submit, retryable) | Try again resends same body and key                       |
| submitting      | refusal                          | failed (submit)            | copy per code; `IDEMPOTENCY_KEY_REUSED` → new key         |

## Rules & invariants

- The order is always check → slip → upload → submit; each step starts only when the one before
  succeeded.
- One Idempotency-Key per Start click, made at the click, reused by every resend of that submit,
  replaced only after `IDEMPOTENCY_KEY_REUSED` or for a new click.
- A slip is requested only after the check passed, right before its upload, and used for one
  upload attempt.
- Every slip the flow requests is visible to the user as an upload spent: an automatic second slip
  (after `expired`) says so, and every **Try again** that needs a new slip says so before it runs.
- Cap refusals (`TOO_MANY_UPLOADS`, `TOO_MANY_RUNNING_PIPELINES`, `TOO_MANY_UNFINISHED_JOBS`) are
  never retried on a timer; `TOO_MANY_REQUESTS` waits for its `Retry-After`.
- **Never:** request a slip for a file the check refused, or before the check ran.
- **Never:** send the file through the Relay API, the RTK Query `baseQuery`, or the Next server.
- **Never:** add a header, a cookie or a form field to the S3 upload, or put any field after `file`.
- **Never:** submit a key whose upload S3 didn't answer `204` — not after `network`, not after
  `aborted`.
- **Never:** start two jobs or pipelines from one click: no second Idempotency-Key for a resend, no
  second run of the flow while one is running.
- **Never:** make a new Idempotency-Key per fetch attempt, or one starting `pipeline:`.
- **Never:** log, toast, store outside the flow, or put in a URL a slip's fields (its `Policy` and
  signature let anyone upload to that key until it expires).
- **Never:** show S3's error message or body; only the copy below, with at most S3's code.
- **Never:** read more than the first 64 KiB of the file in the browser, or render a cell as HTML.

### Copy

Shared API copy comes from C3 (`src/shared/config/{error-copy,messages}.ts`); the check and upload
copy is the feature's own (`src/features/start-import/config/copy.ts`).

| Step   | When                                                                | Copy                                                                                                                                                                                                                       |
| ------ | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Check  | `not-csv`                                                           | "Choose a CSV file: its name must end in .csv."                                                                                                                                                                            |
| Check  | `empty`                                                             | "This file is empty."                                                                                                                                                                                                      |
| Check  | `too-large`                                                         | "This file is larger than 50 MB, the most Relay accepts."                                                                                                                                                                  |
| Check  | `unreadable`                                                        | "This file couldn't be read. Choose it again."                                                                                                                                                                             |
| Check  | `no-header`                                                         | "This file has no header row Relay can read. Its first row must name the columns sku, name, price and currency."                                                                                                           |
| Check  | `semicolons`                                                        | "This file separates its columns with semicolons. Relay reads commas only: save it again with commas between the columns."                                                                                                 |
| Check  | `missing-columns`                                                   | "The first row must name the columns sku, name, price and currency. Missing: {columns}." (in the order sku, name, price, currency, joined by ", ")                                                                         |
| Slip   | `429 TOO_MANY_UPLOADS`                                              | "You've reached today's upload limit (20 in 24 hours)."                                                                                                                                                                    |
| Slip   | `429 TOO_MANY_REQUESTS`                                             | "Too many requests — try again in {N} s." ("… in {M} min." from 120 s)                                                                                                                                                     |
| Slip   | no answer, `503`                                                    | "Can't reach Relay. Check your connection."                                                                                                                                                                                |
| Slip   | anything else                                                       | "Something went wrong. Reference: {requestId}"                                                                                                                                                                             |
| Upload | `expired` (after the automatic second slip)                         | "The upload link expired before the upload started. Try again: it uses another of today's 20 uploads."                                                                                                                     |
| Upload | `too-large`                                                         | "This file is larger than 50 MB, the most Relay accepts."                                                                                                                                                                  |
| Upload | `refused`                                                           | "The file storage refused the upload ({code}). Try again: it uses another of today's 20 uploads." — `{code}` is S3's code, or "status {status}" when it gave none                                                          |
| Upload | `network`                                                           | "The upload didn't go through, so the import wasn't started. Check your connection and try again: it uses another of today's 20 uploads. If it keeps failing, the file storage may not accept uploads from this site yet." |
| Upload | `aborted`                                                           | nothing                                                                                                                                                                                                                    |
| Submit | `422 UPLOAD_NOT_FOUND`                                              | "The upload didn't finish, or has expired. Please choose the file again."                                                                                                                                                  |
| Submit | `429 TOO_MANY_RUNNING_PIPELINES`                                    | "A pipeline is already running. Wait for it to finish." + a link to it when the lookup knows it                                                                                                                            |
| Submit | `429 TOO_MANY_UNFINISHED_JOBS`                                      | `error.message` (it names the cap); without one, "Too many jobs of this type are unfinished. Try again when one of them finishes."                                                                                         |
| Submit | `422 IDEMPOTENCY_KEY_REUSED`                                        | "Something went wrong. Please try again." (and a new key)                                                                                                                                                                  |
| Submit | `400 VALIDATION_FAILED`, `IDEMPOTENCY_KEY_*`, `500` and other codes | "Something went wrong. Reference: {requestId}"                                                                                                                                                                             |
| Submit | `429 TOO_MANY_REQUESTS`                                             | "Too many requests — try again in {N} s."                                                                                                                                                                                  |
| Submit | no answer, `503`                                                    | "Can't reach Relay. Check your connection."                                                                                                                                                                                |

## Failure & edge cases

| Step   | Case                                                                                                      | Expected behavior                                                                                                                                                                                         | User sees                                                          |
| ------ | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Check  | Not `.csv`, 0 B, over 50 MB                                                                               | Refused without reading the file; no request                                                                                                                                                              | The check copy                                                     |
| Check  | Semicolon-separated (Excel in many European locales)                                                      | Refused; no request (the API would accept the upload and fail the import)                                                                                                                                 | The semicolon copy                                                 |
| Check  | A required column missing                                                                                 | Refused, naming each missing column; no request                                                                                                                                                           | The missing-columns copy                                           |
| Check  | Header longer than 64 KiB, or a quote in it never closes                                                  | Refused as `no-header`; no request                                                                                                                                                                        | The no-header copy                                                 |
| Check  | The file was moved or deleted after it was picked                                                         | The read fails; refused as `unreadable`                                                                                                                                                                   | "This file couldn't be read. Choose it again."                     |
| Check  | Blank lines before the header; a BOM; CRLF; `.CSV`                                                        | Accepted, as the API accepts them                                                                                                                                                                         | The preview                                                        |
| Slip   | `429 TOO_MANY_UPLOADS` (20 in 24 h; no `Retry-After`)                                                     | Stops before any upload; never retried on a timer                                                                                                                                                         | The upload-limit copy                                              |
| Slip   | `429 TOO_MANY_REQUESTS` (10 a minute per account, every tab)                                              | Stops; Start comes back when the countdown ends; same key                                                                                                                                                 | The wait copy                                                      |
| Slip   | No answer, `503`                                                                                          | Stops; the slip may or may not have been counted                                                                                                                                                          | "Can't reach Relay. Check your connection."                        |
| Slip   | `401`                                                                                                     | The session layer refreshes and resends once, or ends the session                                                                                                                                         | Nothing, or the sign-in page                                       |
| Slip   | The file is larger than `slip.maxBytes`                                                                   | Stops before uploading; the slip is spent                                                                                                                                                                 | The too-large copy                                                 |
| Upload | The slip expired before the upload started (slow slip answer, laptop slept)                               | `AccessDenied` → one new slip and upload, same Idempotency-Key, saying it used another upload; a second `AccessDenied` ends the flow                                                                      | A note, then progress; or the expired copy                         |
| Upload | Bucket CORS missing for this origin                                                                       | The browser blocks the answer: `network`. The file may be stored, but the flow can't tell, so it doesn't submit. Tell the operator (IMPORT-20)                                                            | The network copy                                                   |
| Upload | Offline mid-upload                                                                                        | `network`; nothing submitted; S3 stores nothing from a cut-off POST                                                                                                                                       | The network copy                                                   |
| Upload | S3 refuses another way (bad signature, a policy change, a non-204 success)                                | `refused` with S3's code, or none; nothing submitted                                                                                                                                                      | The refused copy                                                   |
| Upload | The user leaves the tab or reloads                                                                        | `beforeunload` asks first; if they go, the upload stops, nothing is submitted, the slip is spent                                                                                                          | The browser's own "Leave site?" dialog                             |
| Upload | The user navigates inside the app                                                                         | The upload is aborted through its signal; nothing submitted                                                                                                                                               | The new page                                                       |
| Upload | A late S3 answer after the abort                                                                          | Ignored: the upload already settled as `aborted`                                                                                                                                                          | Nothing                                                            |
| Submit | No answer, timeout, `5xx`                                                                                 | Ambiguous: **Try again** resends the same body and key, no upload; a first attempt that went through comes back as `replayed: true`                                                                       | "Can't reach Relay. Check your connection." / Reference, Try again |
| Submit | `replayed: true`                                                                                          | Success                                                                                                                                                                                                   | The pipeline or job page                                           |
| Submit | `422 UPLOAD_NOT_FOUND` (not stored, or older than 7 days)                                                 | Ends; the file must be chosen again (a new click, a new key)                                                                                                                                              | The upload-not-found copy                                          |
| Submit | `429 TOO_MANY_RUNNING_PIPELINES` (another tab, or a pipeline the lookup missed)                           | Ends; the file stays uploaded; Try again (same key, no upload) is the user's, never a timer's; Import only is a new click                                                                                 | The running-pipeline copy and link                                 |
| Submit | `429 TOO_MANY_UNFINISHED_JOBS` (three imports unfinished)                                                 | Ends; as above                                                                                                                                                                                            | `error.message`                                                    |
| Submit | `422 IDEMPOTENCY_KEY_REUSED`                                                                              | A client bug: the key is replaced; the next Start uses the new one                                                                                                                                        | "Something went wrong. Please try again."                          |
| Submit | `400 VALIDATION_FAILED` (`key: expected a key from POST /uploads`), `IDEMPOTENCY_KEY_REQUIRED`/`RESERVED` | A client bug; ends                                                                                                                                                                                        | "Something went wrong. Reference: {requestId}"                     |
| Submit | `429 TOO_MANY_REQUESTS` (60 a minute)                                                                     | Try again after the countdown, same key and body                                                                                                                                                          | The wait copy                                                      |
| Submit | The tab closes or reloads while the submit is in flight                                                   | The work may have started; the key is gone with the page. The import shows on `/jobs` and in the current-pipeline lookup; a new Start makes a new key (a second pipeline is refused while the first runs) | On return: the running-pipeline hint                               |
| Any    | Double click on Start                                                                                     | One run, one key, one slip                                                                                                                                                                                | Start disabled                                                     |
| Any    | Two tabs start at once                                                                                    | Two keys, two slips, two uploads; for pipelines the second submit gets `TOO_MANY_RUNNING_PIPELINES`                                                                                                       | The second tab: the running-pipeline copy                          |

## Security & privacy

- **The slip is a short-lived credential.** Its `Policy` and signature let anyone upload up to
  50 MB to that one key until it expires (60 s). It is held only by the flow for its one upload:
  never logged, toasted, put in a URL or stored elsewhere. Upload results carry no field of it.
- **S3's answer is untrusted.** Only the first `<Code>` is read, and only a word of letters and
  digits; anything else is `code: null`. S3's message (which can quote the policy) is never read or
  shown. The code is looked up in a `Map`, so a code such as `constructor` can't match an object
  member.
- **No credentials go to S3:** no `Authorization`, no cookies (`withCredentials` stays off), no
  request header at all.
- **The key is the API's.** The browser never chooses it; it sends back exactly the slip's `key`.
- **The file stays local until the upload.** The browser reads at most its first 64 KiB for the
  check and the preview; preview cells render as text. The file's name goes to S3 as the multipart
  part's file name only; it is shown nowhere else.
- **Rate limits and caps:** 10 slips a minute and 20 a day per account; 60 submits a minute; one
  running pipeline; three unfinished imports.

## Implementation

- **Pages:** `docs/pages/new-import.md` (`/imports/new`, written with the page), and the pipeline
  and job pages it leads to.
- **Code:** `src/features/start-import`:
  - `config/` — `REQUIRED_CSV_COLUMNS`, `OPTIONAL_CSV_COLUMNS`, `SAMPLE_CSV_HEADER`,
    `MAX_FILE_BYTES`, `PREVIEW_BYTES`, `PREVIEW_ROWS`; the check and upload copy.
  - `lib/` — `checkCsvFile` (+ `csvProblemMessage`), `readCsvPreview`, `renameHeader`,
    `uploadFailureMessage`.
  - `api/` — `uploadToPresignedPost`, `toUploadPercent`.
  - `model/`, `ui/` — the state machine and the drop zone, preview, choice and progress (next task).
  - Entities: `upload` (`createUploadSlip`), `pipeline` (`startPipeline`), `job` (`submitJob`).
- **API:** `POST /uploads` → S3 presigned POST → `POST /pipelines` or `POST /jobs`, the last two with
  `Idempotency-Key` ([`api.md`](../relay/api.md)).
- **Tests:** `lib/check-csv-file.test.ts`, `lib/read-csv-preview.test.ts`,
  `lib/rename-header.test.ts`, `lib/upload-failure-message.test.ts`,
  `api/upload-to-presigned-post.test.ts` (MSW on `https://bucket.test/`, Node's `FormData`, `Blob`
  and `File` per test; jsdom's `Blob` has no `arrayBuffer()`, so a test that reads a `File` calls
  `installNodeFormData()` first).

## Open questions

- After a `network` upload failure the file may be stored. Submitting anyway would let the API's
  own existence check decide (`422 UPLOAD_NOT_FOUND` when it isn't there) and save a slip per
  retry, but `integration.md` §3 says to submit only after `204`, so the flow doesn't. Revisit if
  CORS failures turn out to be common.
