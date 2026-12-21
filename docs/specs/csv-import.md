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

The user drops or picks one file (IMPORT-01): the drop zone is a labelled native file input, so
Tab reaches it and Enter or Space opens the picker. The input is named by the zone's title alone
and described by its hint, then by "Chosen file: {name}." once a file is chosen: its own value is
cleared after each choice, so that a file can be chosen again, and would say no file is chosen. Dropping several files at once takes none of
them ("Drop one file at a time."). `checkCsvFile(file)` runs these checks in order and stops at
the first that fails. No slip is requested for a refused file (IMPORT-02): each slip spends one of
the day's 20, used or not. A file chosen while another is still being read replaces it: only the
last file's check counts. While a run is busy the drop zone is disabled and a chosen file is
ignored.

| #   | Check                                                                                                                                                           | Refused as                        | Reads the file?        |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ---------------------- |
| 1   | The name ends in `.csv`, any case (`EXPORT.CSV` passes; `products.csv.txt`, `products.xlsx` don't). The MIME type isn't used: browsers report CSV under several | `not-csv`                         | no                     |
| 2   | The size is at least 1 byte                                                                                                                                     | `empty`                           | no                     |
| 3   | The size is at most 50 MB (`MAX_FILE_BYTES` = 52 428 800 bytes, the API's `maxBytes`)                                                                           | `too-large`                       | no                     |
| 4   | The browser can read the first 64 KiB                                                                                                                           | `unreadable`                      | the first 64 KiB, once |
| 5   | A complete header row exists within those 64 KiB                                                                                                                | `no-header`                       | (same read)            |
| 6   | The header, split on commas with CSV quoting, BOM stripped, cells trimmed, case ignored, names `sku`, `name`, `price`, `currency`                               | `semicolons` or `missing-columns` | (same read)            |
| 7   | Every complete row within those 64 KiB, the header included, has its quotes where the API's parser takes them                                                   | `stray-quote`                     | (same read)            |

- **The header is the first line with content**, as the API reads it: blank and whitespace-only
  lines before it are skipped (`relay-api/src/jobs/handlers/import-csv/import-csv.parse.ts`,
  `skip_empty_lines`). Quoted header cells (`"sku"`) count. Extra columns, in any order, are fine.
- **Semicolons:** when a required column is missing and a header cell holds a `;`, the file is
  refused for its separator rather than for its columns: the API reads commas only, so fixing the
  names alone wouldn't help.
- **Why 64 KiB:** the API fails a whole file with a row over 64 KiB, so a header it accepts always
  ends inside that read. A header that doesn't (too long, or a quote that never closes) is refused
  as `no-header`.
- **Quotes, as the API's parser reads them:** relay-api parses with csv-parse 7 and no
  `relax_quotes` (`import-csv.parse.ts`), so a misplaced `"` fails the whole import, after the
  upload spent its slip. A `"` opens a cell only as its first character, after any blanks; inside
  quotes `""` is one `"`; a closing quote is followed only by blanks, then a comma or the line's
  end. So `12" Pizza pan` (`INVALID_OPENING_QUOTE`) and `"12" Pizza pan` or `"Mug"s`
  (`CSV_NON_TRIMABLE_CHAR_AFTER_CLOSING_QUOTE`, `CSV_INVALID_CLOSING_QUOTE`) are refused, and
  `"12"" Pizza pan"` passes. Blanks are what the parser trims: the whitespace `trim()` removes
  (spaces, tabs, a no-break space…), but CR and LF, which end a row here. The first such quote in
  the file is reported: its line, numbered as a text editor numbers it (blank lines and line
  breaks in quoted cells count; CRLF is one), and its column, by the name Relay reads it under,
  else by its number (always by number in the header). The check walks every complete row of the
  read, past the 10 the preview keeps; the row the read cuts and every row past 64 KiB are left to
  the API, which fails the import as "not valid CSV near line {n}". Order: a semicolon header
  first (quoted, its `"sku";` trips this rule too, but the separator is what to fix), then a quote
  in the header (it can hide a column's name), then missing columns, then a quote in a row, as
  the API reads the header first. One file it would take is refused: a second quoted part after
  an empty one (`"" "x"`, which csv-parse reads as `x`).
- Only the header's names and the quotes are checked. Prices, currencies, image links and row
  counts are the API's to judge, row by row, after the upload: bad rows become the import's
  `invalid` count and its error report, not a refused file. The row estimate below only feeds a
  hint; it refuses nothing.

**Preview** (IMPORT-03): the same read gives the header and the first 10 data rows (`PREVIEW_ROWS`),
parsed with standard CSV quoting: a comma or a line break inside quotes stays in the cell, `""`
inside quotes is one `"`, rows may end in LF, CRLF or a lone CR, unquoted cells are trimmed, blank
lines are skipped. A row cut by the 64 KiB boundary is left out. The file is never read past 64 KiB
in the browser. Cells are shown as text, never as HTML (image links aside, below), and only up to
the header's last column (the API ignores cells past it). The file's name is shown above the
preview, as text.

- **Known columns read in plain words.** A header Relay reads, matched as the API matches it
  (trimmed, in any case; `csvColumnOf`), is headed with its label from `CSV_COLUMNS`: SKU, Name,
  Price, Currency, Description, Image (`imageUrl`), the names `PRODUCT_FIELD_LABELS` gives the
  Products page too. The columns keep the file's order.
- **Columns Relay ignores are marked.** Any other header shows as the file writes it, in a lighter
  heading with "not imported" under it (part of its name for screen readers), its cells greyed. So
  a file's own `Image` column can't pass for the `imageUrl` one. When two headers name one column
  (`name` and `Name`), the API fills each row column by column and keeps the last, so every
  earlier one is marked the same way and its links don't show as pictures
  (`csvColumnHeadings`, over all the header's cells, not only the 24 shown).
- **Image links show as pictures.** In a column whose header is `imageUrl` in any case, as the
  API matches it, a cell that parses as an http or https URL of up to 2 000 characters (the API's
  limit) shows as a 36 px picture linking to it in a new tab (`rel="noreferrer"`); every other
  value stays text, so a `javascript:` or `data:` link is never a link or a picture. The picture
  loads with `referrerPolicy="no-referrer"`, so the link's site doesn't learn the page's address.
  One that fails to load shows a broken-image mark and the link's text, 160 to 240 px wide and
  wrapping anywhere, so it stays readable in a column with no width of its own; any other value in
  the column is held to 240 px, as in an unknown column. A picture that shows proves
  nothing about the import: the API's image worker follows no redirect and takes only an image
  answer.
- **Wide files stay cheap.** 64 KiB of commas is a header of 65 000 empty columns, which the check
  accepts when the four required names come first. The parser keeps the first 256 cells of a
  record (`MAX_PREVIEW_CELLS`) and only counts the rest (`header.columns`), so a required column
  past the 256th is reported missing. The preview draws at most 24 columns (`PREVIEW_COLUMNS`),
  then "+ {N} more columns"; header cells wrap at 240 px. Body text is cut to two lines
  (`line-clamp-2`), a failed picture's link text included; a SKU never wraps, so it is never cut.
  Whether any text is cut is measured, not guessed from its length: after layout, and again
  whenever a cell changes size (a narrower panel, a late font, a picture that fails: a
  `ResizeObserver` on the cells), any cut block whose `scrollHeight` passes its `clientHeight`
  brings **Show full text**. It shows every cell whole and turns into **Cut long text**, which
  cuts them again: a button whose label says what it does next, not a tooltip, so the keyboard and
  touch reach it. Once pressed it stays until focus leaves it, so it never vanishes while focused,
  even when nothing is cut any more. The whole text is always in the cell for screen readers.
  The table scrolls sideways in its own region, a tab stop named "Preview" and the preview's only
  landmark, under the "Preview" heading (H2).

**Rows and the plan's store limit:** the parser that reads the preview also counts every complete
row after the header in the read (`estimatedRows` on the checked file), as the API's parser does: a
line break inside quotes ends no row, blank lines are none, and a stray quote opens no quoted cell.
A file of at most 64 KiB is counted exactly
(`rowsAreExact` on the checked file, which the preview's "about" reads). A larger one is estimated
from that read alone: its complete rows, scaled by bytes from the read's
size to the file's (`estimateCsvRows`; a file of short rows, then long ones, is overestimated, and
the reverse under-). No complete row within the read gives no estimate. The page passes the store's
`{ products, limit }` from `GET /billing` as `storeCapacity`; when `products + estimatedRows >
limit`, a note above the Start buttons reads "Rows past your plan's {limit} are skipped and listed in the
error report." and describes both Start buttons (`aria-describedby`). It warns and never refuses:
a row whose `sku` is already in the store updates it and takes no room, and the API decides
([`billing.md`](../relay/billing.md) §1: rows past the limit become `invalid`, with the reason in
the error report; the job still succeeds). While billing loads or after it fails, `storeCapacity`
is `null` and nothing is said. _Why not read the whole file for an exact count: the file is never
read past 64 KiB in the browser (below), and the hint needs only "may not fit"._

### 2. Choose

The two choices are the two Start buttons: one click both chooses and starts.

- **Import and enrich** → `POST /pipelines { key }`. Disabled, with a link to the running pipeline,
  when the current-pipeline lookup finds one running (IMPORT-14): the page passes its id to
  `StartImport` as `runningPipelineId`. The hint then covers the line that explains the two
  choices, which stays in place hidden and keeps its height, so its late arrival doesn't move the
  page.
- **Import only** → `POST /jobs { type: 'import.csv', payload: { key } }`. Never blocked by a running
  pipeline; the API caps unfinished imports at three.

There is no separate AI or images switch, and no column mapping on the API side (IMPORT-17).

### 3. Start: one click, one key

- Every Start click makes a new Idempotency-Key (`useIdempotencyKey`, a UUID, never starting
  `pipeline:`). It is held in memory for this run and covers the submit and every **Try again**
  of it (IMPORT-05, X-IDEM-01). It is dropped on success and after `IDEMPOTENCY_KEY_REUSED`
  (X-IDEM-03). A click is only possible once the previous run ended, and a run that ended before
  its submit never sent its key, so a new key per click never turns a resend into a second start.
- Start is disabled from the click until the flow navigates or fails (IMPORT-18). The Start
  buttons and **Try again** are `aria-disabled`, not `disabled`, and ignore presses while off: the
  pressed one keeps keyboard focus through the run and any wait. **Try again** stays on screen
  through its own resend; if the answer removes it, focus moves to the nearest control. The flow
  ignores a second start while one is running, so a double click that lands before the button
  turns off still runs once; the buttons also ignore the second click of a double click, which
  could land after a fast failure had turned them on again.
- **After an ambiguous submit failure the Start buttons stay disabled:** the work may have started,
  and a new click would make a new key. The way on is **Try again** (same body, same key).
  Choosing the **same file** again (same name, size and last-modified time) changes nothing: the
  resend is kept and Try again stays the only action. Dropping **several files** takes none and
  keeps the resend too, with "Drop one file at a time.". Choosing a **different file** is allowed:
  the resend is dropped, Start comes back, and a warning stays on screen until a later submit is
  answered (`202`, or a refusal below `500`): "Your last start may have gone through. Check Jobs
  before you start again." with a link to `/jobs`. A run that ends before it submits (at the slip
  or the upload), or whose submit gets no answer either, leaves the warning: the doubt about the
  earlier submit is still there. The server has no one-pipeline-per-upload rule, so after a
  finished first pipeline a second start would run, and bill, again.
- From the click until the flow ends (slip, upload, submit), leaving the page asks for
  confirmation (`beforeunload`, L22). Leaving the screen inside the app (the component unmounts)
  aborts an upload through its `AbortSignal`, and no later step runs: no upload after a slip that
  answers late, no submit after an upload, no navigation after a submit that answers late. The run
  is over, not paused: a screen React hides and keeps (`<Activity>`, which `cacheComponents` turns
  on) comes back in `checked` with its file, under the may-have-started warning if a submit was
  out, or in `idle` after `done`, never stuck in a busy state.

### 4. Ask for the slip

`POST /uploads`, no body, **right before** the upload: S3 holds the slip to a start within 60
seconds of signing (IMPORT-06). The slip is never requested early, cached, or reused for a later
click.

- Before the slip, the file's first byte is read again. A file saved over, moved or deleted since
  its check can't be read: the run ends in `idle` with the `unreadable` problem and no slip is
  spent. S3 would otherwise fail its upload as `network`, after spending one, on every click.
- If the file is larger than `slip.maxBytes` (the API lowered its limit), stop before uploading
  with the too-large copy (the run fails at the upload step, as `too-large`). The slip is spent.
- Errors: [`TOO_MANY_UPLOADS`, `TOO_MANY_REQUESTS`, no answer](#failure--edge-cases) (IMPORT-13).

### 5. Upload to S3

`uploadToPresignedPost(slip, file, { onProgress, signal })` (IMPORT-07, IMPORT-08):

- `POST slip.url` with `XMLHttpRequest`, never through the API client.
- A multipart form: every `slip.fields` entry first, as given, in the given order, then `file`,
  last. No other field. No request header (the browser writes the multipart `Content-Type`), no
  `Authorization`, no cookies.
- Progress: `onProgress(percent)`, a whole number 0–100 of the request body sent, rounded down so
  100 means every byte left the browser. Then the bar waits for S3's answer.
- No timeout: a slow upload that still moves must never be cut. **Cancel upload**, beside the bar
  while the file uploads, aborts it through its `signal`; the run ends as `aborted`, nothing is
  submitted, the file and its preview stay, and Start makes a new slip and key.
- The result never throws. Only `204` is success. Any other answer is read as untrusted text: the
  first `<Code>` element that holds 1 to 64 letters and digits gives the code; with none, `code`
  is `null`.

| S3 answers                                                                    | The flow reads it as            | What the flow does                                                                                                                                                                                                           |
| ----------------------------------------------------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `204`                                                                         | `ok`                            | Submit (step 6)                                                                                                                                                                                                              |
| `403` `AccessDenied`, the slip asked for 55 s or more before the upload began | `expired`                       | **Once per click, by itself:** a new slip and the upload again, same Idempotency-Key, telling the user it used another upload. A second `expired` ends the flow                                                              |
| `403` `AccessDenied`, the slip younger than that                              | `refused` (403, `AccessDenied`) | Ends with the refused copy; no automatic slip. S3 says `AccessDenied` for any policy refusal, and a slip can't expire before its 60 s: a bucket policy change or a clock behind S3's would otherwise spend two slips a click |
| `400` `EntityTooLarge`                                                        | `too-large`                     | Ends; no retry: choose another file                                                                                                                                                                                          |
| any other status or code (`SignatureDoesNotMatch`…)                           | `refused` (status, code)        | Ends; the Start buttons stay on: a new click starts over from a new slip and a new key                                                                                                                                       |
| no answer: offline, or the bucket's CORS refusal                              | `network`                       | Ends; never submits ([below](#rules--invariants)); a new click starts over from a new slip                                                                                                                                   |
| **Cancel upload** pressed, or the screen left                                 | `aborted`                       | Cancel: ends with the cancelled copy; the file stays, and Start makes a new slip and key. Leaving the screen: nothing runs after it                                                                                          |

`uploadToPresignedPost` doesn't know the slip's age, so it reports every `AccessDenied` as
`expired`. `useStartImport` turns it into `refused` (403, `AccessDenied`) when the slip was asked
for less than `SLIP_EXPIRY_PLAUSIBLE_MS` (55 s) before the upload began: the table's middle column
is the flow's reading, after that step.

### 6. Submit

Only after `204` (IMPORT-10), with the key from the slip and the click's Idempotency-Key:
`startPipeline({ key, idempotencyKey })` or `submitJob({ type: 'import.csv', payload: { key },
idempotencyKey })`.

- **`202`**, `replayed` `false` or `true`: success either way (X-IDEM-02). The answer goes into the
  cache (the entities upsert it).
- **An ambiguous failure** — no answer, a timeout, `5xx` — may have started the work. **Try again**
  resends the **same body and key**, without uploading again (IMPORT-11): if the first one went
  through, the API answers it as a replay.
- **A refusal before the work started** — `TOO_MANY_RUNNING_PIPELINES`, `TOO_MANY_UNFINISHED_JOBS`,
  `TOO_MANY_REQUESTS` — also offers **Try again** (same body and key, after the wait for
  `TOO_MANY_REQUESTS`), and leaves the Start buttons on: **Import only** after a running-pipeline
  refusal is a new click, with a new key, slip and upload.
- Other refusals (`UPLOAD_NOT_FOUND`, `IDEMPOTENCY_KEY_REUSED`, `VALIDATION_FAILED`,
  `IDEMPOTENCY_KEY_*`, any other `4xx` code) offer no Try again: the same request would get the
  same answer. Copy: [the table below](#failure--edge-cases) (IMPORT-12). The uploaded file stays
  in S3 for 7 days, so a submit retried later needs no new upload.
- Ambiguous means anything but an API answer below `500`: no answer, a timeout, a `5xx` with or
  without the envelope (`lib/start-import-failure.ts`, `isAmbiguousSubmitFailure`).

### 7. Go

`/pipelines/[id]` for a pipeline, `/jobs/[id]` for an import alone (`ROUTING_PATH.PIPELINE_DETAILS`,
`ROUTING_PATH.JOB_DETAILS`). The key is dropped.

### Not built: the page tells users to rename columns in the file

The API maps no columns (IMPORT-16), and no screen offers a mapping: the page's rules ask users to
rename their columns in the file before they upload it. A browser-side mapping step, if one is
built, would rewrite only the header row and upload
`new Blob([newHeader, file.slice(header.bytes)])`:

- `header.bytes` (from `readCsvPreview`) is the old header's length **in bytes in the file**: the
  BOM (3 bytes), any blank lines before it, every byte of its cells and its line ending. It is
  counted on the bytes, not on decoded text, so it stays exact for a header that isn't valid UTF-8
  (an Excel "CSV" in Windows-1252).
- The new header would keep the old line ending (`header.lineEnding`; none for a header-only
  file) and quote a name that holds a comma, a quote or a line break. It needs no BOM; the API
  accepts either.
- Every byte after the header would go up unchanged, and the renamed file must be checked again
  before a slip is requested.

## States & transitions

As built in `model/use-start-import.ts` (`useStartImport`, states in `model/start-import-state.ts`).
Every state after `checking` carries the file and its preview; every state from
`requesting-slip` on also carries the choice and `slipRenewed`. `failed` is
`{ step: 'slip' | 'upload' | 'submit', error, canRetrySubmit }`: `error` is the `RelayError` for
the slip and the submit, the uploader's `UploadFailure` for the upload. **Busy** is
`requesting-slip`, `uploading` and `submitting`: the drop zone and both Start buttons are disabled
and `beforeunload` asks before leaving.

| From                              | Event                                                                              | To                                | Side effects                                                                                                                                                                                                            |
| --------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| idle, checking, checked, failed   | one file chosen or dropped                                                         | checking                          | any pending resend is dropped; a check still running for an earlier file no longer counts. From an ambiguous `failed (submit)`: the same file changes nothing; a different one also raises the may-have-started warning |
| idle, checking, checked, failed   | several files dropped                                                              | idle (`several-files`)            | "Drop one file at a time."; no request. From an ambiguous `failed (submit)` nothing else changes: the resend, its key and Try again stay, and Start stays off                                                           |
| checking                          | the check passes                                                                   | checked                           | preview shown; Start buttons on; the status names the file and the next step; the file input is described as "Chosen file: {name}."                                                                                     |
| checking                          | the check refuses the file                                                         | idle (problem)                    | the problem's copy under the drop zone; no request                                                                                                                                                                      |
| checked, failed (not ambiguous)   | Start (Import and enrich or Import only)                                           | requesting-slip                   | a new Idempotency-Key; busy                                                                                                                                                                                             |
| requesting-slip                   | the file can't be read any more                                                    | idle (`unreadable`)               | its copy under the drop zone; no slip                                                                                                                                                                                   |
| requesting-slip                   | slip `200`, file within `slip.maxBytes`                                            | uploading (`percent` 0)           | the upload starts at once with that slip                                                                                                                                                                                |
| requesting-slip                   | slip `200`, file over `slip.maxBytes`                                              | failed (upload, `too-large`)      | nothing uploaded; the slip is spent                                                                                                                                                                                     |
| requesting-slip                   | slip refused or no answer                                                          | failed (slip)                     | copy per code; `TOO_MANY_REQUESTS` starts the countdown; no upload                                                                                                                                                      |
| uploading                         | progress                                                                           | uploading (`percent`)             | the bar moves; an event that repeats the shown percent keeps the state as it is, so nothing renders, and the preview is memoised                                                                                        |
| uploading                         | **Cancel upload**                                                                  | failed (upload, `aborted`)        | the upload aborted; nothing submitted; the cancelled copy; the file and preview stay, Start is on                                                                                                                       |
| uploading                         | `204`                                                                              | submitting                        | submit with the slip's key and the click's Idempotency-Key                                                                                                                                                              |
| uploading                         | `AccessDenied` on a slip asked for 55 s or more before, first time this click      | requesting-slip (`slipRenewed`)   | "…so a new one was used: that's another of today's 20 uploads."; same Idempotency-Key                                                                                                                                   |
| uploading                         | any other failure, a younger slip's `AccessDenied` (`refused`), or a second expiry | failed (upload)                   | copy per result; nothing submitted                                                                                                                                                                                      |
| submitting                        | `202` (replayed or not)                                                            | done (`href`)                     | cache upserted (entities); key dropped; navigate to `href`; not busy                                                                                                                                                    |
| submitting                        | ambiguous failure                                                                  | failed (submit, `canRetrySubmit`) | Start buttons stay off; Try again only                                                                                                                                                                                  |
| submitting                        | `TOO_MANY_*` refusal                                                               | failed (submit, `canRetrySubmit`) | Try again and the Start buttons; `TOO_MANY_REQUESTS` starts the countdown, which blocks both                                                                                                                            |
| submitting                        | other refusal                                                                      | failed (submit)                   | copy per code; `IDEMPOTENCY_KEY_REUSED` drops the key                                                                                                                                                                   |
| failed (submit, `canRetrySubmit`) | Try again                                                                          | submitting                        | the same body and key; no slip, no upload                                                                                                                                                                               |
| submitting                        | the submit is answered: `202`, or a refusal below `500`                            | —                                 | the may-have-started warning is cleared                                                                                                                                                                                 |
| any busy state                    | the component unmounts (in-app navigation)                                         | —                                 | upload aborted; no later step, no navigation. Hidden, not unmounted: back to `checked` (file kept), with the may-have-started warning if a submit was out; from `done`, to `idle`                                       |

A `TOO_MANY_REQUESTS` with `Retry-After` shows the live countdown while it runs, then nothing: the
buttons are back. Start and Try again are refused while the countdown runs. The countdown stays on
screen for as long as it runs, even after another file is chosen. Screen readers hear it once, when
it appears, not on every tick, and hear "You can try again now." when it ends.

## Rules & invariants

- The order is always check → slip → upload → submit; each step starts only when the one before
  succeeded.
- One Idempotency-Key per Start click, made at the click, reused by every resend of that submit,
  replaced only after `IDEMPOTENCY_KEY_REUSED` or for a new click. While an ambiguous submit may
  have started the work, no new click is possible with the same file; a different file is allowed,
  under a warning to check Jobs first, until a later submit is answered.
- A slip is requested only after the check passed, right before its upload, and used for one
  upload attempt.
- Every slip the flow requests is visible to the user as an upload spent: an automatic second slip
  (after `expired`, only for a slip asked for 55 s or more before its upload began) says so, and every upload failure whose next click needs a new slip says so in
  its copy.
- Every failure shows inline, beside the buttons: the entity hooks get every code as handled, so
  none toasts. The one toast is the error middleware's shared "Can't reach Relay" when the slip or
  the submit gets no answer.
- Cap refusals (`TOO_MANY_UPLOADS`, `TOO_MANY_RUNNING_PIPELINES`, `TOO_MANY_UNFINISHED_JOBS`) are
  never retried on a timer; `TOO_MANY_REQUESTS` waits for its `Retry-After`.
- **Never:** request a slip for a file the check refused, or before the check ran.
- **Never:** send the file through the Relay API, the RTK Query `baseQuery`, or the Next server.
- **Never:** add a header, a cookie or a form field to the S3 upload, or put any field after `file`.
- **Never:** submit a key whose upload S3 didn't answer `204` — not after `network`, not after
  `aborted`.
- **Never:** run a step, or navigate, after the screen is gone: an unmount aborts the upload and
  every late answer is dropped.
- **Never:** start two jobs or pipelines from one click: no second Idempotency-Key for a resend, no
  second run of the flow while one is running.
- **Never:** make a new Idempotency-Key per fetch attempt, or one starting `pipeline:`.
- **Never:** log, toast, store outside the flow, or put in a URL a slip's fields (its `Policy` and
  signature let anyone upload to that key until it expires).
- **Never:** show S3's error message or body; only the copy below, with at most S3's code.
- **Never:** read more than the first 64 KiB of the file in the browser, or render a cell as HTML.

### Copy

Shared API copy comes from C3 (`src/shared/config/{error-copy,messages}.ts`); the check and upload
copy is the feature's own (`src/features/start-import/config/{csv-check-copy,upload-copy}.ts`), and
so is the screen's (`config/start-import-copy.ts`): "Drop one file at a time.", the status lines
("Checking the file…", "File checked: {file}. Choose Import and enrich or Import only." (while a
pipeline runs: "File checked: {file}. Choose Import only: Import and enrich waits until the running
pipeline finishes."), "Getting an upload link…", "Uploading the file…", "Starting the import…",
"Import started. Opening it…"), the drop zone's "Chosen file: {file}." (read out only), the
renewed-slip note ("The upload link expired before the upload started, so a new one was used: that's
another of today's 20 uploads.") and the running-pipeline hint ("A pipeline is already running:
Import and enrich waits until it finishes. Import only still works." + "Open the running pipeline"),
**Cancel upload**, the may-have-started warning ("Your last start may have gone through. Check Jobs
before you start again.", "Jobs" linking to `/jobs`) and the preview's "+ {N} more columns",
"not imported" under an ignored column's heading, **Show full text** / **Cut long text**, and its
row count (`previewRowsNote`): "First 10 of 87 rows", "First row of about 1,200 rows" when the
rows past the first 64 KiB are estimated, "3 rows" when every row shows, "First 2 rows" when an
estimate says no more; never fewer rows than the preview shows.
While a `TOO_MANY_REQUESTS` countdown runs, its line counts down (read out once); when it ends,
screen readers hear the shared "You can try again now."

| Step   | When                                                                | Copy                                                                                                                                                                                                                       |
| ------ | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Check  | `not-csv`                                                           | "Choose a CSV file: its name must end in .csv."                                                                                                                                                                            |
| Check  | `empty`                                                             | "This file is empty."                                                                                                                                                                                                      |
| Check  | `too-large`                                                         | "This file is larger than 50 MB, the most Relay accepts."                                                                                                                                                                  |
| Check  | `unreadable`                                                        | "This file couldn't be read. Choose it again."                                                                                                                                                                             |
| Check  | `no-header`                                                         | "This file has no header row Relay can read. Its first row must name the columns sku, name, price and currency."                                                                                                           |
| Check  | `semicolons`                                                        | "This file separates its columns with semicolons. Relay reads commas only: save it again with commas between the columns."                                                                                                 |
| Check  | `missing-columns`                                                   | "The first row must name the columns sku, name, price and currency. Missing: {columns}." (in the order sku, name, price, currency, joined by ", ")                                                                         |
| Check  | `stray-quote`                                                       | "Line {n} has a " that Relay can't read, {where}. Put the whole cell in double quotes and write each " inside it twice, as in "12"" Pizza pan"." — {where}: "in the {column} column", else "in column {number}"            |
| Slip   | `429 TOO_MANY_UPLOADS`                                              | "You've reached today's upload limit (20 in 24 hours)."                                                                                                                                                                    |
| Slip   | `429 TOO_MANY_REQUESTS`                                             | "Too many requests — try again in {N} s." ("… in {M} min." from 120 s)                                                                                                                                                     |
| Slip   | no answer, `503`                                                    | "Can't reach Relay. Check your connection."                                                                                                                                                                                |
| Slip   | anything else                                                       | "Something went wrong. Reference: {requestId}"                                                                                                                                                                             |
| Upload | `expired` (after the automatic second slip)                         | "The upload link expired before the upload started. Try again: it uses another of today's 20 uploads."                                                                                                                     |
| Upload | `too-large`                                                         | "This file is larger than 50 MB, the most Relay accepts."                                                                                                                                                                  |
| Upload | `refused`, a young slip's `AccessDenied` included                   | "The file storage refused the upload ({code}). Try again: it uses another of today's 20 uploads." — `{code}` is S3's code, or "status {status}" when it gave none                                                          |
| Upload | `network`                                                           | "The upload didn't go through, so the import wasn't started. Check your connection and try again: it uses another of today's 20 uploads. If it keeps failing, the file storage may not accept uploads from this site yet." |
| Upload | `aborted`                                                           | "Upload cancelled: the import wasn't started. Start it again when you're ready: it uses another of today's 20 uploads."                                                                                                    |
| Submit | `422 UPLOAD_NOT_FOUND`                                              | "The upload didn't finish, or has expired. Please choose the file again."                                                                                                                                                  |
| Submit | `429 TOO_MANY_RUNNING_PIPELINES`                                    | "A pipeline is already running. Wait for it to finish." + a link to it when the lookup knows it                                                                                                                            |
| Submit | `429 TOO_MANY_UNFINISHED_JOBS`                                      | `error.message` (it names the cap); without one, "Too many jobs of this type are unfinished. Try again when one of them finishes."                                                                                         |
| Submit | `422 IDEMPOTENCY_KEY_REUSED`                                        | "Something went wrong. Please try again." (and a new key)                                                                                                                                                                  |
| Submit | `400 VALIDATION_FAILED`, `IDEMPOTENCY_KEY_*`, `500` and other codes | "Something went wrong. Reference: {requestId}"                                                                                                                                                                             |
| Submit | `429 TOO_MANY_REQUESTS`                                             | "Too many requests — try again in {N} s."                                                                                                                                                                                  |
| Submit | no answer, `503`                                                    | "Can't reach Relay. Check your connection."                                                                                                                                                                                |

## Failure & edge cases

| Step   | Case                                                                                                       | Expected behavior                                                                                                                                                                                                                                                                                      | User sees                                                                   |
| ------ | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| Check  | Not `.csv`, 0 B, over 50 MB                                                                                | Refused without reading the file; no request                                                                                                                                                                                                                                                           | The check copy                                                              |
| Check  | Semicolon-separated (Excel in many European locales)                                                       | Refused; no request (the API would accept the upload and fail the import)                                                                                                                                                                                                                              | The semicolon copy                                                          |
| Check  | A required column missing                                                                                  | Refused, naming each missing column; no request                                                                                                                                                                                                                                                        | The missing-columns copy                                                    |
| Check  | Header longer than 64 KiB, or a quote in it never closes                                                   | Refused as `no-header`; no request                                                                                                                                                                                                                                                                     | The no-header copy                                                          |
| Check  | A `"` inside an unquoted cell, or text after a closing quote, in a row within the first 64 KiB             | Refused, naming its line and column; no request (the API would accept the upload and fail the import)                                                                                                                                                                                                  | The stray-quote copy                                                        |
| Check  | The same, in a row past the first 64 KiB or in the row the read cuts                                       | Accepted; the import fails after the upload: "The file is not valid CSV near line {n}: …"                                                                                                                                                                                                              | The preview; then the job's error                                           |
| Check  | The file was moved, deleted or saved over after it was picked                                              | The read fails, at the check or at Start (one byte is read again before the slip); refused as `unreadable`, back to idle; no slip is spent                                                                                                                                                             | "This file couldn't be read. Choose it again."                              |
| Check  | Blank lines before the header; a BOM; CRLF; `.CSV`                                                         | Accepted, as the API accepts them                                                                                                                                                                                                                                                                      | The preview                                                                 |
| Check  | The store's products plus the file's rows (estimated past 64 KiB) exceed the plan's store limit            | Accepted; a note above the Start buttons, describing both of them. Nothing when the plan isn't known (billing loading or failed)                                                                                                                                                                       | "Rows past your plan's {limit} are skipped and listed in the error report." |
| Slip   | `429 TOO_MANY_UPLOADS` (20 in 24 h; no `Retry-After`)                                                      | Stops before any upload; never retried on a timer                                                                                                                                                                                                                                                      | The upload-limit copy                                                       |
| Slip   | `429 TOO_MANY_REQUESTS` (10 a minute per account, every tab)                                               | Stops; Start comes back when the countdown ends (a new click, a new key: the old one was never sent)                                                                                                                                                                                                   | The wait copy, counting down                                                |
| Slip   | No answer, `503`                                                                                           | Stops; the slip may or may not have been counted                                                                                                                                                                                                                                                       | "Can't reach Relay. Check your connection."                                 |
| Slip   | `401`                                                                                                      | The session layer refreshes and resends once, or ends the session                                                                                                                                                                                                                                      | Nothing, or the sign-in page                                                |
| Slip   | The file is larger than `slip.maxBytes`                                                                    | Stops before uploading (failed at the upload step, `too-large`); the slip is spent                                                                                                                                                                                                                     | The too-large copy                                                          |
| Upload | The slip expired before the upload started (a slip answer that took 55 s or more)                          | `AccessDenied` → one new slip and upload, same Idempotency-Key, saying it used another upload; a second expiry ends the flow                                                                                                                                                                           | A note, then progress; or the expired copy                                  |
| Upload | `AccessDenied` on a slip that can't have expired yet (a bucket policy change, the API's clock behind S3's) | `refused` with code `AccessDenied`; no automatic slip; the next click spends one                                                                                                                                                                                                                       | The refused copy                                                            |
| Upload | Bucket CORS missing for this origin                                                                        | The browser blocks the answer: `network`. The file may be stored, but the flow can't tell, so it doesn't submit. Tell the operator (IMPORT-20)                                                                                                                                                         | The network copy                                                            |
| Upload | Offline mid-upload                                                                                         | `network`; nothing submitted; S3 stores nothing from a cut-off POST                                                                                                                                                                                                                                    | The network copy                                                            |
| Upload | S3 refuses another way (bad signature, a policy change, a non-204 success)                                 | `refused` with S3's code, or none; nothing submitted                                                                                                                                                                                                                                                   | The refused copy                                                            |
| Upload | The user leaves the tab or reloads                                                                         | `beforeunload` asks first; if they go, the upload stops, nothing is submitted, the slip is spent                                                                                                                                                                                                       | The browser's own "Leave site?" dialog                                      |
| Upload | The user navigates inside the app (the component unmounts)                                                 | The upload is aborted through its signal; nothing submitted. A slip that answers after the unmount isn't used                                                                                                                                                                                          | The new page                                                                |
| Upload | The upload stalls, or the user stops it                                                                    | No timeout: a slow upload that still moves is never cut. **Cancel upload**, beside the bar, aborts it; nothing is submitted, the file stays chosen, and Start makes a new slip and key                                                                                                                 | The cancelled copy                                                          |
| Upload | A late S3 answer after the abort                                                                           | Ignored: the upload already settled as `aborted`                                                                                                                                                                                                                                                       | Nothing                                                                     |
| Submit | No answer, timeout, `5xx`                                                                                  | Ambiguous: **Try again** resends the same body and key, no upload; a first attempt that went through comes back `replayed: true`. The Start buttons stay off; the same file chosen again keeps it so; a different file brings Start back under the may-have-started warning until a submit is answered | "Can't reach Relay. Check your connection." / Reference, Try again          |
| Submit | `replayed: true`                                                                                           | Success                                                                                                                                                                                                                                                                                                | The pipeline or job page                                                    |
| Submit | `422 UPLOAD_NOT_FOUND` (not stored, or older than 7 days)                                                  | Ends; the file must be chosen again (a new click, a new key)                                                                                                                                                                                                                                           | The upload-not-found copy                                                   |
| Submit | `429 TOO_MANY_RUNNING_PIPELINES` (another tab, or a pipeline the lookup missed)                            | Ends; the file stays uploaded; Try again (same key, no upload) is the user's, never a timer's; Import only is a new click (new key, slip and upload)                                                                                                                                                   | The running-pipeline copy and link                                          |
| Submit | `429 TOO_MANY_UNFINISHED_JOBS` (three imports unfinished)                                                  | Ends; as above                                                                                                                                                                                                                                                                                         | `error.message`                                                             |
| Submit | `422 IDEMPOTENCY_KEY_REUSED`                                                                               | A client bug: the key is dropped and no Try again is offered; the next Start uses a new key                                                                                                                                                                                                            | "Something went wrong. Please try again."                                   |
| Submit | `400 VALIDATION_FAILED` (`key: expected a key from POST /uploads`), `IDEMPOTENCY_KEY_REQUIRED`/`RESERVED`  | A client bug; ends                                                                                                                                                                                                                                                                                     | "Something went wrong. Reference: {requestId}"                              |
| Submit | `429 TOO_MANY_REQUESTS` (60 a minute)                                                                      | Try again after the countdown, same key and body; Start is off during the countdown too                                                                                                                                                                                                                | The wait copy, counting down                                                |
| Submit | The tab closes or reloads while the submit is in flight                                                    | The work may have started; the key is gone with the page. The import shows on `/jobs` and in the current-pipeline lookup; a new Start makes a new key (a second pipeline is refused while the first runs)                                                                                              | On return: the running-pipeline hint                                        |
| Any    | Double click on Start, or on Try again                                                                     | One run, one key, one slip; one resend                                                                                                                                                                                                                                                                 | Start disabled                                                              |
| Any    | A file chosen or dropped while busy                                                                        | Ignored: the drop zone is disabled and the flow drops it; the upload in flight is the one submitted                                                                                                                                                                                                    | Nothing                                                                     |
| Any    | The submit answers after the component unmounted                                                           | The work may have started (the cache is upserted), but nothing navigates                                                                                                                                                                                                                               | The page the user went to                                                   |
| Any    | A CSV whose header is thousands of empty columns                                                           | Parsed up to 256 cells a record; 24 columns drawn, then "+ {N} more columns"                                                                                                                                                                                                                           | A narrow preview                                                            |
| Any    | Two tabs start at once                                                                                     | Two keys, two slips, two uploads; for pipelines the second submit gets `TOO_MANY_RUNNING_PIPELINES`                                                                                                                                                                                                    | The second tab: the running-pipeline copy                                   |

## Security & privacy

- **The slip is a short-lived credential.** Its `Policy` and signature let anyone upload up to
  50 MB to that one key until it expires (60 s). It is held only by the flow for its one upload:
  never logged, toasted, put in a URL or stored elsewhere. Upload results carry no field of it.
  `useCreateUploadSlip` dispatches the request untracked (`initiate(undefined, { track: false })`),
  so the slip never lands in the Redux store's mutation cache either; the entity exports no
  tracked mutation hook (`useCreateUploadSlipMutation`) that would bypass it.
- **S3's answer is untrusted.** Only a `<Code>` element is read: the first that holds 1 to 64
  letters and digits; with none, `code` is `null`. S3's message (which can quote the policy) is never read or
  shown. The code is looked up in a `Map`, so a code such as `constructor` can't match an object
  member.
- **No credentials go to S3:** no `Authorization`, no cookies (`withCredentials` stays off), no
  request header at all.
- **The key is the API's.** The browser never chooses it; it sends back exactly the slip's `key`.
- **The file stays local until the upload.** The browser reads at most its first 64 KiB for the
  check and the preview; preview cells and the file's name render as text, on this screen only.
  The file's name goes to S3 as the multipart part's file name only; it is sent nowhere else.
- **Rate limits and caps:** 10 slips a minute and 20 a day per account; 60 submits a minute; one
  running pipeline; three unfinished imports.

## Implementation

- **Pages:** `docs/pages/new-import.md` (`/imports/new`, written with the page), and the pipeline
  and job pages it leads to.
- **Code:** `src/features/start-import`:
  - `config/` — the columns: `REQUIRED_CSV_COLUMNS`, `OPTIONAL_CSV_COLUMNS`, `CSV_COLUMN_NAMES`
    (both, typed `CsvColumn`), `SAMPLE_CSV_HEADER` (built from the names) and `CSV_COLUMNS`, each
    column's label and how the preview draws it (`PreviewColumnKind`), so a new column is one name
    and one entry there, and a missed entry fails type-check. Then `MAX_FILE_MB`, `MAX_FILE_BYTES`,
    `PREVIEW_BYTES`, `PREVIEW_ROWS`, `MAX_PREVIEW_CELLS`, `PREVIEW_COLUMNS`,
    `SLIP_EXPIRY_PLAUSIBLE_MS`; the check and upload copy (`CSV_CHECK_COPY`, `missingColumnsMessage`,
    `strayQuoteMessage`), whose limits and column names come from these constants (`REQUIRED_CSV_COLUMNS_TEXT`, `OPTIONAL_CSV_COLUMNS_TEXT`); the screen's copy
    (`START_IMPORT_COPY`, `previewCaption`, `moreColumnsNote`, `previewRowsNote`,
    `rowsPastLimitNote`). The slice's
    index also exports `MAX_FILE_MB`, `REQUIRED_CSV_COLUMNS`, `OPTIONAL_CSV_COLUMNS`, their two
    `…_TEXT` lists and `CsvColumn`, which the page's rules use, and `IMPORT_CHOICE_LABELS`, the two
    buttons' names, which the Imports page's Kind column uses.
  - `lib/` — `checkCsvFile` (+ `csvProblemMessage`), `readCsvPreview` (with `estimateCsvRows`),
    `csvColumnOf` (a header's column, matched as the API matches it; the file check and the
    preview both use it), `csvColumnHeadings`, `uploadFailureMessage`; `startImportFailureMessage`,
    `isAmbiguousSubmitFailure`, `canResendSubmit` (the submit's failure classes); `isSameFile`;
    `isFileReadable`.
  - `api/` — `uploadToPresignedPost`, `toUploadPercent`.
  - `model/` — `useStartImport()`, returning `state`, `fileProblem`, `failure`, `isWaiting`,
    `lastStartUnsure`, `isBusy`, `canStart`, `canRetrySubmit`, `isResending`, `chooseFiles`,
    `start`, `cancelUpload` and `retrySubmit`; the states in `start-import-state.ts`.
  - `ui/` — `StartImport({ header?, runningPipelineId?, storeCapacity?, className? })`, the slice's
    public component, one panel: the optional header, the drop zone (`CsvDropZone`), the
    store-limit note, the two Start buttons, status, progress, the failure and Try again, then the
    preview (`CsvPreview`) at its foot. The page passes its store usage as `header`, the
    current-pipeline lookup's running id, and `{ products, limit }` from `GET /billing` (or `null`).
  - Entities: `upload` (`createUploadSlip`, untracked), `pipeline` (`startPipeline`), `job`
    (`submitJob`).
- **API:** `POST /uploads` → S3 presigned POST → `POST /pipelines` or `POST /jobs`, the last two with
  `Idempotency-Key` ([`api.md`](../relay/api.md)).
- **Tests:** `lib/check-csv-file.test.ts` (the problems and their order, the stray-quote copy),
  `lib/read-csv-preview.test.ts` (quoting; the row count: line endings, blank lines, quoted line
  breaks, a stray quote, a read cut mid-row or mid-quote; stray quotes: in a cell, after a closing
  quote, in the header, past the preview's rows, CRLF and blank-line numbering, every blank
  `trim()` removes), `lib/estimate-csv-rows.test.ts` (the scaling),
  `lib/upload-failure-message.test.ts`,
  `api/upload-to-presigned-post.test.ts` (MSW on `https://bucket.test/`, Node's `FormData`, `Blob`
  and `File` per test; jsdom's `Blob` has no `arrayBuffer()`, so a test that reads a `File` calls
  `installNodeFormData()` first), `lib/start-import-failure.test.ts`,
  `model/use-start-import-progress.test.tsx` (an unchanged percent renders nothing),
  `model/use-start-import.test.tsx` (the flow against MSW: order, keys, resends, `AccessDenied`,
  caps, double clicks, a file chosen mid-flight or after an ambiguous submit, unmounts,
  `beforeunload`; `performance.now()` is stubbed to age a slip), `ui/start-import.test.tsx`
  (keyboard, drop, preview as text, a 65 000-column header, running pipeline, busy, Try again, the
  may-have-started warning, the store-limit note at and past the limit, estimated or not), `src/entities/upload/model/use-create-upload-slip.test.ts` (the store
  keeps no slip).

## Open questions

- After a `network` upload failure the file may be stored. Submitting anyway would let the API's
  own existence check decide (`422 UPLOAD_NOT_FOUND` when it isn't there) and save a slip per
  retry, but `integration.md` §3 says to submit only after `204`, so the flow doesn't. Revisit if
  CORS failures turn out to be common.
