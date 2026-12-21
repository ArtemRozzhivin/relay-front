---
routes:
  - /imports/new
page: new-import
status: real
---

# New import

## Purpose

Turns a CSV file of products on the user's computer into an import: the file is checked and
previewed in the browser, uploaded, and then either imported alone or imported and enriched (the
images stored, then each product categorised, tagged and described by AI from its text and photo).
It also explains what a file needs, and offers a sample file to start from.

## Access

Signed-in users only. A signed-out visitor is sent to Sign in and comes back to this page after
signing in. The page is reached from **New import** in the navigation, the overview's **New
import** (top right) or **Start an import** (Latest pipeline), and **Import your first CSV** on an
empty Products page.

## User flows

### Get the sample file

- **Starts from:** **Download the sample CSV**, under "What the file needs".
- **Goal:** have a file that imports as it is, or a template to copy.
- **Steps:** press the link.
- **Result:** the browser saves `relay-sample-products.csv`: ten products (a watch, headphones,
  a running shoe, an instant camera, sunglasses, a perfume, a backpack, a mug, a succulent and a
  brogue) with every column filled in, prices in euros, and image links on the public internet.
  The download works even when signed out.
- **Next:** drop the file on the page.
- **Blocked when:** —

### Check a file

- **Starts from:** the drop zone, "Drop a CSV file here, or choose one".
- **Goal:** know the file is one Relay can read, before anything is sent.
- **Steps:** drop one file on the drop zone, or click it (or reach it with Tab and press Enter or
  Space) and pick a file.
- **Result:** "Checking the file…", then either "File checked: {file}. Choose Import and enrich or
  Import only." under the start buttons with the preview below them, or a boxed message under the
  drop zone saying why the file was refused (below), with the drop zone's edge in red. While a
  file is checked, and once it passes, the drop zone shrinks to one line, so the buttons and the
  preview come up; a refused file leaves it full size, its edge in red. The preview
  shows the file's name, how many rows the file holds ("First 10 of 87 rows"; "of about …" past
  its first 64 KB, where the rows are estimated; "3 rows" when every row shows), the columns and up
  to the first 10 rows, as plain text, with "+ {N} more columns" past the 24th column. The columns
  keep the file's order. SKUs show in a code font, names in bold, prices right-aligned and
  descriptions in grey. Text past two lines of its column is cut to two, except SKUs, which never
  wrap. Whenever some text is cut (checked as the table is drawn and again whenever it changes
  size), **Show full text** beside the row count shows every cell whole and turns into **Cut long
  text**, which cuts them again. Screen readers always hear the whole text. On a narrow screen the
  table scrolls sideways. Each column Relay reads is headed in plain words, whatever its case or the
  spaces around it in the file: sku as SKU, name as Name, price as Price, currency as Currency,
  description as Description and imageUrl as Image. A column Relay doesn't read keeps the file's
  own name in a lighter heading with "not imported" under it, and its cells are greyed; so is the
  earlier of two columns with one name (sku and SKU), since Relay reads the last. Screen readers
  hear the heading as "{name} not imported". An http or https link in the imageUrl column Relay
  reads shows as the picture instead, 36 px square, opening the link in a new tab; a picture that
  doesn't load shows a broken-image mark and the link's text, at least 160 px wide and cut like any
  other text. Other text in that column is as wide as in any other column. Screen readers hear each
  picture as its link followed by "(opens in a new tab)". They
  also hear the drop zone described as "Chosen file: {file}.", and the table's caption: "The header
  and the first {n} rows of the file." ("…the first row…" for one row, "The header row of the file."
  for none). Nothing is sent to Relay for a refused file, so it doesn't use an upload.
- **Next:** start the import, or choose another file.
- **Blocked when:** an import is being started (the drop zone is off until it ends).

### See whether the file fits the store

- **Starts from:** "{used} of {limit} products in your store." at the top of the upload panel,
  above the drop zone, with a bar showing how full the store is, once the plan has loaded.
- **Goal:** know before importing whether the plan's store limit will cut the file short.
- **Steps:** check a file. When the products already in the store and the file's rows together
  go past the plan's limit, "Rows past your plan's {limit} are skipped and listed in the error
  report." shows above the start buttons; screen readers also hear it on both of them. On Free,
  **Upgrade to Pro for 5,000 products** after the count opens Billing.
- **Result:** nothing is refused: the import still runs, and Relay counts the rows past the limit
  as invalid, each with its reason in the error report.
- **Next:** start the import, upgrade on Billing first, or trim the file.
- **Blocked when:** —

### Import and enrich

- **Starts from:** **Import and enrich**, once a file passed the check.
- **Goal:** import the products and store their images, then have AI categorise, tag and describe
  each one from its text and photo.
- **Steps:** press **Import and enrich**. The page shows "Getting an upload link…", then
  "Uploading the file…" with a progress bar and **Cancel upload**, then "Starting the import…"
  and "Import started. Opening it…". **Cancel upload** stops a slow or stuck upload: the import
  isn't started and the file stays chosen. Nothing stops an upload by itself, however slow.
- **Result:** the import runs as a pipeline, and its page opens.
- **Next:** watch the pipeline on its page.
- **Blocked when:** a pipeline of the account is already running: the button is off and "A
  pipeline is already running: Import and enrich waits until it finishes. Import only still works."
  shows under it, with **Open the running pipeline**. A checked file then reads "File checked:
  {file}. Choose Import only: Import and enrich waits until the running pipeline finishes."

### Import only

- **Starts from:** **Import only**, once a file passed the check.
- **Goal:** save or update the products without AI or images.
- **Steps:** press **Import only**; the same steps show as above.
- **Result:** the import runs on its own, and its job page opens.
- **Next:** watch the import on its job page.
- **Blocked when:** three imports of the account are still waiting or running (Relay refuses the
  fourth; the message is below). A running pipeline doesn't block it.

### Try again after a start that may have gone through

- **Starts from:** a start that got no clear answer from Relay ("Can't reach Relay. Check your
  connection." or "Something went wrong. Reference: {reference}"), with **Try again** under it.
- **Goal:** finish starting the import without starting it twice.
- **Steps:** press **Try again**. The file isn't uploaded again.
- **Result:** if the first start had gone through, Relay recognises it and the page opens it; if
  not, the import starts now.
- **Next:** the pipeline or job page.
- **Blocked when:** the two start buttons stay off while **Try again** is offered. Choosing the
  same file again changes nothing; dropping several files only shows "Drop one file at a time.".
  Choosing another file brings the start buttons back, with
  "Your last start may have gone through. Check Jobs before you start again." (**Jobs** opens the
  jobs list) until a later start gets an answer from Relay, even a refusal. A start that stops
  before it reaches Relay (at the upload, say) leaves it.

## What's on the page

The title "New import" and a line saying what the page is for. Below, three panels: on wide screens
the upload panel with "Importing again" under it, and "What the file needs" beside them; on
narrower ones the upload panel, "What the file needs", then "Importing again", one above the other.

The upload panel, in the order of the flow: once the plan has loaded, "{used} of {limit} products in
your store." (on Free, with **Upgrade to Pro for 5,000 products**) and a bar of how full the store
is; the drop zone ("One .csv file with a header row, up to 50 MB."); the store-limit note when the
file may not fit; the two start buttons with "Import and enrich imports the products and stores
their images, then AI categorises, tags and describes each one from its text and photo. Import only
imports them." under them (while a pipeline runs, the running-pipeline hint shows over that line,
which keeps its space, so the page doesn't move when the lookup answers); the status line, with a
green tick once the file is checked and a turning mark while a start is under way; while the file
uploads, its progress and **Cancel upload**; any failure, boxed in red (a cancelled upload in grey),
and **Try again**; and, at
the foot, the preview once a file is checked.

"What the file needs":

- **Columns:** required sku, name, price, currency; optional description, imageUrl; "Named in the
  first row, in any order and any case, and separated by commas."
- **Formats:** price "Like 19.99, with no thousands separators"; currency "Three letters, such as
  EUR or USD"; imageUrl "A public http or https link to an image".
- "Not sure where to start? The sample holds ten products with every column filled in, ready to
  import as it is." and **Download the sample CSV**.
- **File rules**, closed until pressed: the full rules below.

"Importing again": four short notes, below.

The browser tab reads "New import · Relay".

The rules under **File rules**, word for word:

- "The first row names the columns: sku, name, price and currency are required, description and
  imageUrl are optional. Any order and any upper or lower case work; other columns are ignored."
- "Relay finds the columns by these names only: rename yours in the file before you upload it."
- "Commas separate the columns, not semicolons. Put a cell that holds a comma or a " in double
  quotes, and write each " inside it twice."
- "price is written like 19.99: up to 7 digits before the point and 2 after, with no thousands
  separators and no decimal comma."
- "currency is a three-letter code, such as EUR or USD."
- "imageUrl is a public http or https link, on port 80 or 443 and with no user name or password in
  it, to a JPEG, PNG, WebP, GIF or AVIF image of up to 10 MB. Links to your own computer or a
  private network fail."
- "A sku holds up to 100 characters, a name up to 500, a description up to 5 000 and an imageUrl up
  to 2 000. An empty description or imageUrl is fine."
- "The file can be up to 50 MB."
- "A row with a missing or wrong value is skipped and counted as invalid, and the other rows are
  still imported. The import then shows some skipped rows with their reason, and offers the full
  list as a report to download."
- "A whole file is refused when more than half of its first 100 rows (of all its rows, in a
  shorter file) are invalid, or when a row is over 64 KB or has more than 1 000 cells."
- "Your store holds as many products as your plan allows: rows past that are skipped as invalid,
  and the error report says why."

Importing again, word for word:

- "A sku already in your store updates that product, never adds it twice."
- "When a sku appears twice in one file, its last row wins."
- "Products missing from the file are never deleted."
- "Import and enrich skips the products already enriched and imaged as they are now. Every other
  product in the file goes through: new ones, ones never enriched (imported with Import only, say),
  and ones whose enrichment or image failed or whose name, description or image link changed. When
  Relay uses a paid AI model, their enrichment is paid for."

## Fields, filters & statuses

| Name                              | Type   | Required    | Rules / meaning                                                                                                                                                                                                                                                                                                                                                                        |
| --------------------------------- | ------ | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CSV file                          | Field  | Always      | One file whose name ends in .csv (any case), 1 byte to 50 MB, whose first row with content names sku, name, price and currency, separated by commas. Several files dropped at once: none is taken                                                                                                                                                                                      |
| Import and enrich                 | Button | —           | On once a file passed the check; off while a start is under way, while a pipeline runs, and after a start that may have gone through                                                                                                                                                                                                                                                   |
| Import only                       | Button | —           | On once a file passed the check; off while a start is under way and after a start that may have gone through. Never held by a running pipeline                                                                                                                                                                                                                                         |
| Products in your store            | Status | Conditional | "{used} of {limit} products in your store.": the products the account holds now, of what its plan allows (500 on Free, 5,000 on Pro, as Relay says). Can read more than the limit after a move to Free. With a bar of how full the store is, red once the store holds more than the limit; screen readers get the line only. Not shown while the plan loads or when it can't be loaded |
| Upgrade to Pro for 5,000 products | Link   | Conditional | After the count, on Free only, when Relay has billing on: opens Billing                                                                                                                                                                                                                                                                                                                |
| Store-limit note                  | Status | Conditional | Above the start buttons when the store's products plus the file's rows go past the plan's limit. The rows are counted exactly in a file of up to 64 KB, and estimated from its first 64 KB in a larger one                                                                                                                                                                             |
| Show full text                    | Button | Conditional | Beside the preview's row count, when some cell's text is cut to two lines (checked as the table is drawn and whenever it changes size): shows every cell whole and turns into **Cut long text**, which cuts them to two lines again. Once pressed, it stays until focus leaves it, even when nothing is cut any more                                                                   |
| Try again                         | Button | Conditional | Shown after a start that may have gone through, or that Relay refused for a limit; sends the same start again without a new upload                                                                                                                                                                                                                                                     |
| Upload progress                   | Status | Conditional | While the file uploads: a bar and its percentage. At 100 % every byte has left the browser and the page waits for the file storage's answer                                                                                                                                                                                                                                            |
| Cancel upload                     | Button | Conditional | While the file uploads: stops the upload. The import isn't started, the file stays chosen, and a start button starts over                                                                                                                                                                                                                                                              |
| sku                               | Column | Always      | Up to 100 characters. A sku already in the store updates that product                                                                                                                                                                                                                                                                                                                  |
| name                              | Column | Always      | Up to 500 characters                                                                                                                                                                                                                                                                                                                                                                   |
| price                             | Column | Always      | Like 19.99: up to 7 digits, then up to 2 decimals; no thousands separators, no decimal comma                                                                                                                                                                                                                                                                                           |
| currency                          | Column | Always      | Three letters, any case (eur reads as EUR)                                                                                                                                                                                                                                                                                                                                             |
| description                       | Column | Optional    | Up to 5 000 characters; empty means none                                                                                                                                                                                                                                                                                                                                               |
| imageUrl                          | Column | Optional    | A public http or https link, up to 2 000 characters; empty means no image                                                                                                                                                                                                                                                                                                              |

## States & messages

| State             | When                                                            | What the user sees                                                                                                                                                                                                         |
| ----------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Empty             | the page opens                                                  | the drop zone; both start buttons off                                                                                                                                                                                      |
| Pipeline running  | the account's newest pipeline is running                        | "A pipeline is already running: Import and enrich waits until it finishes. Import only still works." and **Open the running pipeline**, before any file is chosen                                                          |
| Checking          | a file was chosen                                               | "Checking the file…"                                                                                                                                                                                                       |
| Checked           | the file passed                                                 | under the buttons, "File checked: {file}. Choose Import and enrich or Import only." (for a running pipeline: see Import and enrich); below, "Preview", the file's name, its row count and the table                        |
| Checked, no rows  | the file has a header and nothing under it                      | "The file has a header row but no products under it."                                                                                                                                                                      |
| Rows may not fit  | the store's products and the file's rows pass the plan's limit  | "Rows past your plan's {limit} are skipped and listed in the error report." above the start buttons; both start buttons stay on                                                                                            |
| Plan unknown      | the plan is still loading, or can't be loaded                   | no product count and no store-limit note; no error. The import works as usual                                                                                                                                              |
| Refused           | several files dropped                                           | "Drop one file at a time."                                                                                                                                                                                                 |
| Refused           | the name doesn't end in .csv                                    | "Choose a CSV file: its name must end in .csv."                                                                                                                                                                            |
| Refused           | the file is empty                                               | "This file is empty."                                                                                                                                                                                                      |
| Refused           | the file is over 50 MB                                          | "This file is larger than 50 MB, the most Relay accepts."                                                                                                                                                                  |
| Refused           | the file can't be read (moved, deleted or changed since picked) | "This file couldn't be read. Choose it again."                                                                                                                                                                             |
| Refused           | no header row can be found                                      | "This file has no header row Relay can read. Its first row must name the columns sku, name, price and currency."                                                                                                           |
| Refused           | the columns are separated by semicolons                         | "This file separates its columns with semicolons. Relay reads commas only: save it again with commas between the columns."                                                                                                 |
| Refused           | a required column is missing                                    | "The first row must name the columns sku, name, price and currency. Missing: {columns}."                                                                                                                                   |
| Refused           | a cell holds a " where Relay refuses it, in the first 64 KB     | "Line {n} has a " that Relay can't read, in the {column} column. Put the whole cell in double quotes and write each " inside it twice, as in "12"" Pizza pan"." ("in column {n}" in the header or a column Relay ignores)  |
| Starting          | a start button was pressed                                      | "Getting an upload link…", "Uploading the file…" with the progress bar, "Starting the import…"                                                                                                                             |
| Starting          | the upload link expired before the upload began, the first time | "The upload link expired before the upload started, so a new one was used: that's another of today's 20 uploads." and the start goes on                                                                                    |
| Success           | the import started                                              | "Import started. Opening it…", then the pipeline or job page                                                                                                                                                               |
| Error             | the day's uploads are used up                                   | "You've reached today's upload limit (20 in 24 hours)."                                                                                                                                                                    |
| Error             | too many requests                                               | "Too many requests — try again in {N} s." ("… in {M} min." from 2 minutes), counting down, also after another file is chosen; read out once. At the end the buttons come back; "You can try again now." is read out        |
| Error             | Relay can't be reached, or is unavailable                       | "Can't reach Relay. Check your connection."; when Relay doesn't answer at all, a pop-up with the same message too                                                                                                          |
| Error             | the upload link expired twice in one start                      | "The upload link expired before the upload started. Try again: it uses another of today's 20 uploads."                                                                                                                     |
| Error             | the file storage refused the upload                             | "The file storage refused the upload ({code}). Try again: it uses another of today's 20 uploads."                                                                                                                          |
| Error             | the upload didn't go through                                    | "The upload didn't go through, so the import wasn't started. Check your connection and try again: it uses another of today's 20 uploads. If it keeps failing, the file storage may not accept uploads from this site yet." |
| Cancelled         | **Cancel upload** was pressed                                   | "Upload cancelled: the import wasn't started. Start it again when you're ready: it uses another of today's 20 uploads.", in grey: it isn't an error; the preview stays                                                     |
| Error             | the uploaded file can't be found any more                       | "The upload didn't finish, or has expired. Please choose the file again."                                                                                                                                                  |
| Error             | another pipeline is running (started elsewhere, or not spotted) | "A pipeline is already running. Wait for it to finish." (with **Open the running pipeline** when the page knows it) and **Try again**                                                                                      |
| Error             | three imports are already unfinished                            | Relay's own message, or "Too many jobs of this type are unfinished. Try again when one of them finishes.", and **Try again**                                                                                               |
| Error             | anything unexpected                                             | "Something went wrong. Reference: {reference}" (or "Something went wrong. Please try again.")                                                                                                                              |
| Leaving mid-start | the tab is closed or reloaded while a start is under way        | the browser's own "Leave site?" question                                                                                                                                                                                   |

## Known limitations

- Relay has no column mapping: a file whose columns have other names must be renamed before it is
  uploaded. There is no separate switch for AI or images: the only choices are **Import and
  enrich** and **Import only**.
- Relay offers no preview: the page previews the file itself, from its first 64 KB, so it shows
  at most 10 rows and can't say whether they are valid. Bad rows show only once the import has
  run. For the store-limit note it counts the rows of a file up to 64 KB, and estimates a larger
  one's from its first 64 KB (rows much longer or shorter further on make the estimate off).
- Quotes are checked only in the rows within the first 64 KB. A `"` Relay can't read further on
  (inside a cell that doesn't start with one, or after a cell's closing quote) passes the check,
  and Relay then fails the whole import after the upload: "The file is not valid CSV near line
  {n}: …" on its job.
- A picture in the preview is the browser's own fetch: one that shows may still fail in Relay, which
  follows no redirect and takes only an image answer, and a link Relay would take may not show (a
  site that refuses pictures shown on other sites). The browser asks each link's site for the
  picture as soon as the file is checked, without the page's address.
- The store-limit note can't know which of the file's skus are already in the store: those update
  a product and take no room, so the note may show for a file that fits. Relay decides, and the
  error report lists any row it skipped for the limit.
- The page finds a running pipeline among the account's five newest imports, not in Relay's list
  of pipelines. While it looks, or if it can't ask, nothing is held: Relay then refuses a second
  pipeline when it is started, with the message above.
- Every upload uses one of the account's 20 a day, whether or not the import then starts.
- If the file storage doesn't accept uploads from this site yet (its operator sets that once),
  every upload ends with "The upload didn't go through, …". The page can't tell this from a lost
  connection.
- **Import and enrich** sends through AI every product in the file not yet enriched as it is now:
  new ones, ones imported with **Import only** and never enriched, and failed and changed ones.
  That costs money when Relay uses a paid AI model; the page says so but can't say which model
  Relay uses.
- The sample's pictures are on a public photo site: if one is taken down, that product's image
  fails.

## For developers

- **Code:** `src/_pages/new-import` — `ui/new-import.tsx` composes `StartImport`
  (`src/features/start-import`: the upload panel, with the drop zone, the store-limit note, the
  two buttons, the hint, upload and submit, and the preview at its foot) with
  `useCurrentPipeline()` (`src/features/find-current-pipeline`) and `useGetBilling()`
  (`src/entities/billing`); `ui/store-usage.tsx` is the product count, its bar and its upgrade
  link, passed to `StartImport` as its `header`; `ui/csv-rules.tsx` is the "What the file needs"
  panel and `ui/reimport-notes.tsx` the "Importing again" one; the copy and the sample's path are
  in `config/new-import-copy.ts`. The preview (`src/features/start-import/ui/csv-preview.tsx`)
  draws each column Relay reads by its kind (`CSV_COLUMNS`, in the feature's
  `config/csv-columns.ts`) and cuts every body cell but a SKU to two lines. **Show full text**
  appears when a cut block's text overflows it, measured after layout and again whenever a cell
  changes size (a `ResizeObserver` on the cells). Route file `app/(dashboard)/imports/new/page.tsx`.
- **Data:** the lookup reads `GET /jobs?type=import.csv&limit=5`, then `GET /pipelines/:id` for
  the newest import with a `pipelineId` (M1). The page passes the pipeline's id as
  `runningPipelineId` only while `isRunning`; loading and errors pass `null`, as the spec allows
  (`TOO_MANY_RUNNING_PIPELINES` at submit is the backstop). The start writes `POST /uploads`, the
  S3 presigned POST, then `POST /pipelines` or `POST /jobs`. `GET /billing` is read on every mount
  and refreshed live (R10 in [`realtime.md`](../specs/realtime.md)); the page passes
  `{ products: usage.products, limit: limits.products }` as `storeCapacity`, or `null` while it
  loads or after it fails. Pro's figure in the upgrade link is `PRO_OFFER`, since `GET /billing`
  gives only the account's own plan.
- **Spec:** [`docs/specs/csv-import.md`](../specs/csv-import.md) — the checks, the row estimate
  and the store-limit note, the slip, the S3 upload, the submit and every failure;
  [`docs/specs/billing.md`](../specs/billing.md) — the plan, its limits and usage.
- **The sample:** `public/samples/relay-sample-products.csv`, header `SAMPLE_CSV_HEADER`
  (`sku,name,price,currency,description,imageUrl`). `config/sample-csv.test.ts` runs it through
  `checkCsvFile` and the API's row rules, and allows only the twelve Unsplash links the developer
  approved (U15); the ten it uses answered `200 image/jpeg` without a redirect on 2026-12-08. `proxy.ts`'s
  matcher skips `/samples/` (and any path with a dot), so the file downloads without a session.
- **Gotchas:**
  - The sample's SKUs aren't sequential on purpose: Relay's built-in fake AI model picks a
    category from a hash of the SKU, and each SKU was chosen so that it picks a fitting one
    (accessories for the watch, footwear for the shoes…). Changing a SKU changes its category with
    the fake model.
  - Leaving the page mid-start ends the start: if the page is ever kept while hidden (Next's
    `cacheComponents`), it comes back with the file chosen and the start buttons on, under the
    may-have-started warning when the start had reached Relay.
  - The bucket's CORS rule must name the dashboard's origin (`docs/relay/README.md`); without it
    the upload fails as `network` and nothing is submitted (IMPORT-20).
  - Re-import costs (AD7): the fan-out batches every product not `READY` for its current name,
    description or image link (relay-api's `isEnrichedForCurrentInput`), so new, never-enriched,
    failed and changed products are enriched, and with Claude billed. "Importing again" says so;
    **Import only** starts no batches.
