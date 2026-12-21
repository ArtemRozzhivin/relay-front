---
routes:
  - /products
page: products
status: partial
---

# Products

## Purpose

Lists the account's catalogue, by SKU, with each product's thumbnail, price, category and tags, so
its owner can see what the imports produced, which images and categories are ready, and why any
failed. A search, and filters by AI enrichment, category and price, find products anywhere in it.
A product's dialog adds what the AI read and wrote about it: its attributes, a search listing, and
a description where the product has none, to copy into the store. **Export CSV** downloads what
the list shows, the AI's work included, as one file for the store or for the next import. Ticked
products can be sent to the AI, or have their images made, without an import.

## Access

Signed-in users only. Each account sees its own products, whether its imports came from the
dashboard or from the account's API keys. A signed-out visitor is sent to Sign in and comes back to
this page after signing in.

## User flows

### Browse the catalogue

- **Starts from:** Products in the navigation, or a link to this page.
- **Goal:** see the products and the state of their images and categories.
- **Steps:** read the list, 100 products at a time, sorted by SKU from A to Z; press **Load more**
  at the bottom for the next 100.
- **Result:** the next products are added under the ones already shown. **Load more** disappears
  once the last product is shown. Screen readers hear how many came ("Loaded 100 more.", or "Loaded
  {n} more. Nothing more to load." once the last came); when it disappears, focus moves to the last
  row shown (its name).
- **Next:** search or filter the catalogue, or open a product.
- **Blocked when:** —

### Search the catalogue

- **Starts from:** the search at the start of the list's toolbar, "Search by SKU or name".
- **Goal:** find products anywhere in the catalogue, loaded or not.
- **Steps:** type part of a SKU or a name. Upper and lower case don't matter, nor spaces before or
  after the text; `%` and `_` are plain characters. The field takes up to 100 characters.
- **Result:** once typing pauses for a moment, or at once on Enter, Relay is asked for the products
  that match, sorted by SKU, 100 at a time. Until they come, the products shown stay, dimmed, and
  the count at the end of the toolbar keeps its last figure, dimmed, so the toolbar doesn't jump.
  Then they replace the list, and the count says how
  many match in the whole catalogue ("12 match", "1 matches"). **Load more** brings the next matches. A
  search asked within the last minute shows at once. When keyboard focus was on a product the
  matches don't include, it moves to the nearest control left: the nearest product still shown,
  or the last control above the list (**Max price**, or **Clear filters** when it shows; **Filters**
  on a narrow screen while the filters are folded away). The
  search is kept in the address, so a reload or a shared link opens the same search; following a
  link or going Back while a search is still being typed drops what was typed.
- **Next:** open a product, filter the matches, change the search, or empty it to see the whole
  catalogue again.
- **Blocked when:** —

### Filter the catalogue

- **Starts from:** the filters beside the search: **AI enrichment** and **Category**, each showing
  its name beside its choice ("AI enrichment Any"), and **Price**, a range from **Min** to **Max**
  (read out as "Min price" and "Max price"). A set AI enrichment or Category is outlined in blue. On a narrow
  screen they fold away behind **Filters**, which shows how many are set ("Filters 2", read out as
  "Filters 2 set"); pressing it unfolds them under the search, and pressing it again folds them.
- **Goal:** see only the products in an enrichment state, a category or a price range, anywhere in
  the catalogue, loaded or not.
- **Steps:** pick an AI enrichment state (Any, Not enriched yet, Enriched, Couldn't enrich) or a
  category (Any, or one of the 12), or type a price in the main unit with at most two
  decimals ("49.99"; a comma works as the decimal point too). Either price can stay empty, and
  both bounds count: "50" to "100" includes €50.00 and €100.00. The filters and the search apply
  together: a product shows only if it matches all of them.
- **Result:** a pick applies at once; a price once typing pauses for a moment, or at once on Enter
  or on leaving the field. Relay is asked for the matching products, sorted by SKU, 100 at a time,
  as for a search: until they come, the products shown stay, dimmed, and so does the last count; then
  the count says how many match in the whole catalogue ("7 match"), and **Load more** brings the
  next ones. The filters are kept in the address with the search. **Clear filters** shows beside
  them once one is set, or a price is typed, and empties them all; the search stays.
- **Only enriched products have a category**, so the filters never ask for a mix that can match
  nothing: picking a category while AI enrichment reads Not enriched yet or Couldn't enrich turns
  it to Enriched, and picking Not enriched yet or Couldn't enrich puts the category back to Any. A
  link that holds both keeps the AI enrichment and ignores the category.
- **Next:** open a product, change or clear the filters.
- **Blocked when:** a price isn't an amount with at most two decimals, is below 0 or above
  9,999,999.99, or Min price is above Max price. The field is marked, the reason shows under the
  filters (below), still in view while they are folded away, and the list keeps the last valid
  prices until it is fixed. A link with such a
  price, or with a value the filters don't know, filters by none of them.

### Clear a search or filters that find nothing

- **Starts from:** the no-match message: "No product matches “{text}”" for a search, "No products
  match these filters", or "No product matches “{text}” with these filters" for both.
- **Goal:** get back to the whole catalogue.
- **Steps:** press its one button: **Clear search**, **Clear filters** or **Clear search and
  filters**. Emptying the field, or the filters one by one, works too.
- **Result:** the search and the filters empty and the whole catalogue shows again, with its count;
  keyboard focus goes to the search field.
- **Next:** browse, search or filter again.
- **Blocked when:** —

### Open a product

- **Starts from:** a row of the list.
- **Goal:** see one product in full.
- **Steps:** click the product's name, or anywhere else on its row but its box, a status included.
  The box and the name are the row's only stops for the keyboard. A Ctrl-, Cmd- or Shift-click
  opens the dialog too: a product has no page to open in a new tab.
- **Result:** a dialog opens with the product's name, a larger image, **Open the large image**
  (the full-size picture, in a new tab), its SKU, price, category and tags, image status,
  description, and the reason for anything that failed, written out in full. Once the AI has
  enriched the product, the dialog also shows its attributes and its search listing (below). When
  the product failed or is pending, the dialog explains when it is tried again.
- **Next:** close the dialog with its close button, Escape, or a click outside it. When it was opened
  from the product's name, keyboard focus goes back there.
- **Blocked when:** selecting text in a row doesn't open the product.

### Copy what the AI wrote

- **Starts from:** the dialog of a product the AI has enriched. In the list, "AI description" under
  a name marks a product with no description of its own for which the AI wrote one.
- **Goal:** take a description, or a search title and description, into the store.
- **Steps:** press **Copy description**, beside the heading of a description the AI wrote, or the
  copy button beside the search listing's title or description.
- **Result:** the text, exactly as shown, is copied, and screen readers hear "Copied". When the
  browser refuses the clipboard, the text is selected instead, with "Couldn't copy. The text is
  selected: copy it by hand." read out.
- **Next:** paste it into the store. Nothing is saved to the product in Relay.
- **Blocked when:** the product isn't enriched yet, or its enrichment failed: there is nothing to
  copy.

### Export the list as a CSV

- **Starts from:** **Export CSV**, top right, beside **New import**.
- **Goal:** take the catalogue, with what the AI wrote, to the store or a spreadsheet, or edit it
  and import it again.
- **Steps:** set the search and filters, if any, then press **Export CSV**.
- **Result:** the browser saves one file, named by Relay (`products-2026-12-21.csv`, the day in
  UTC), with every product the list's search and filters match, not just the loaded ones, by SKU.
  "Exported {file name}." confirms it, and screen readers hear it. The file has the import's six
  columns first, so it imports back as it is, then the AI enrichment's columns and the image's
  status.
- **Next:** open it in a spreadsheet, or import it back from New import: a row left unchanged
  changes nothing.
- **Blocked when:** the list shows no products ("No products to export." beside the button); a
  wait Relay asked for is running; an export is already on its way. A price typed that can't be
  used doesn't block it: the file holds the last valid filters, the ones the list shows.

### Select products

- **Starts from:** the box at the start of a row, labelled "Select {SKU}", or the box in the
  header, "Select all products shown".
- **Goal:** pick products to send to the AI or to have their images made.
- **Steps:** tick the products one by one, or tick the header box for every product loaded. The
  header box reads mixed when only some are ticked; ticking it then selects them all, and
  unticking it clears them. A click on a box, or anywhere in its cell, never opens the product.
- **Result:** a bar holds to the bottom of the screen at the foot of the list, so it stays in view
  however far down the products were ticked: "{N} selected", **Clear selection**, **Enrich with
  AI** and **Process images**. The rows don't move; scrolled to the end, the bar sits under **Load
  more**. Moving down the list with Tab scrolls each box and name clear of the bar, never under
  it. Screen readers hear "{N} products selected" at each change.
- **Next:** send them (below), or press **Clear selection**: the bar goes, and focus moves to the
  header box.
- **Blocked when:** a new search or filter clears the selection: it would be another list.
  **Load more** keeps it. While the latest import is still running, both actions can't be pressed,
  and the bar says "An import is still enriching and processing products. Wait until it finishes."
  with **See the import**, which opens that import's pipeline (its own AI and image jobs would
  overlap them). The page looks the import up again on each visit; until it first knows, both
  actions wait, and if it can't find out, both stay usable.

### Enrich selected products with AI

- **Starts from:** **Enrich with AI** in the selection bar.
- **Goal:** have the AI read the selected products and write their category, tags, attributes,
  search listing and, where missing, description.
- **Steps:** press **Enrich with AI**. The dialog reads the month's allowance and the latest
  import again (until then, its button reads "Checking your allowance…" and does nothing), then
  asks "Enrich {N} products with AI?" and says "They go to the AI in {J} jobs and use {N} of the
  {L} AI products left on your {Plan} plan this month." Screen readers hear that, and any note
  under it, once the check is done. Press **Enrich {N} products**, or **Cancel**.
- **Result:** the products go to Relay in jobs of up to 20, one job after another. In the bar,
  "Sent {i} of {J} jobs…", then "Enrichment started for {N} products in {J} jobs." with **See them
  in Jobs**, which opens Jobs filtered to AI enrichment. The sent products are unticked; when all
  went, the bar keeps only that message until **Dismiss**. Each row changes once its job is done.
- **Next:** follow the jobs, or wait for the rows to change.
- **Blocked when:** products already enriched are left out ("{n} already enriched are skipped."),
  and so are products sent from this tab whose job hasn't ended ("{n} already on their way are
  skipped."). The allowance left counts those jobs as spent until the allowance read shows them,
  since Relay counts a job only once it has started ("{n} more are set aside for products already
  on their way."); when that alone leaves none, the dialog is titled "No AI products free right
  now" and asks to send these when those jobs finish. When fewer AI products are
  left this month than selected, only those are sent: "Only {L} AI products are left on your
  {Plan} plan this month, so {L} are sent and the other {K} stay selected: sent past the
  allowance, they would come back as “Couldn't enrich”. It resets on {date}.", with "Upgrade to
  Pro for 5,000 AI products a month" on Free. With none left, the dialog says so and sends nothing.
  One press sends at most 10 jobs (200 products), fewer while enrichment jobs this tab sent are
  still unfinished or lost their answer; the rest stay selected "for when these finish". When those jobs already take
  all 10 places, the dialog is titled "Relay is already at its job limit" and sends nothing. When
  the allowance can't be read, nothing is sent: the dialog shows the error with **Retry**.

### Process selected products' images

- **Starts from:** **Process images** in the selection bar.
- **Goal:** make the selected products' images (thumbnail, medium and large) from their image links.
- **Steps:** press **Process images**. There is no dialog: it uses no AI allowance.
- **Result:** the products go in jobs of up to 50, one after another, and "Image processing started
  for {N} products in {J} jobs." shows, with **See them in Jobs** (Jobs filtered to Images).
  Products with no image link, or whose image is already made, are left out and counted ("{n} had
  no image link.", "{n} already had their image.").
- **Next:** a product enriched before its photo was made reads "Not enriched yet" once the photo
  is: "{n} products enriched without a photo will read “Not enriched yet” once their photo is made:
  enrich them again to use it." Images made here don't start an enrichment, as an import's do.
- **Blocked when:** one press sends at most 50 jobs (2,500 products), fewer while image jobs this
  tab sent are still unfinished or lost their answer; the rest stay selected "for when these finish".

### When Relay refuses a job

- **Starts from:** a press of either action.
- **Goal:** know what started and what didn't.
- **Steps:** none: the sending stops at the first job Relay refuses or doesn't answer.
- **Result:** the message says what started, why the next job didn't, and that the products not
  sent stay selected (the exact messages are under States & messages).
- **Next:** press the same action again to send them: when Relay has room, once a wait is over,
  or at once after no answer. A job that may have started is sent again whole, with the same
  products, so it can't start twice; if it had already ended, it goes once more as a new job.
  Until then its products go in no other job: ticked without the rest of that job, they stay
  selected with "{n} stay selected: an earlier send with them got no answer and may have started,
  so they go again only with every product of that send selected." Once the page learns from
  Relay's list of jobs whether that job started (on reconnecting, opening the dialog or pressing
  images), they are free again: on their way if it did, or as if never sent.
- **Blocked when:** while Relay asks to wait, both actions can't be pressed until it ends.

### Import the first catalogue

- **Starts from:** the "No products yet" message, shown when the account has no products.
- **Goal:** fill the catalogue.
- **Steps:** press **Import your first CSV**.
- **Result:** New import opens.
- **Next:** once an import saves them, the products appear here.
- **Blocked when:** —

## What's on the page

The title "Products", with "Your catalogue by SKU, with the category, tags and image each product
has so far.", and **Export CSV** and **New import** on the right. Under it, one panel. At its top, one toolbar: the
search, the filters (**AI enrichment**, **Category**, **Price** from **Min** to **Max**, and
**Clear filters** once one is set) and, at its end, how many products the catalogue holds ("1,240
products") or, with a search or a filter on, how many match ("12 match"). On a wide screen they
share one line, the filters wrapping under the search when they don't fit; on a narrow one the
search takes the first line, the count and **Filters** the second, and the filters unfold under
them. Then the list of products, one row each: a box to select it; the product, its thumbnail
beside its name, with its SKU, quieter, under the name; the price, aligned right; its AI
enrichment, the category followed by its tags on one line, cut short when they don't fit (all of
them show in the dialog), or "Not enriched yet" or "Couldn't enrich"; and the image's status. A
long name is cut short too, and shows in full in the dialog. The header's box selects every product
loaded. While products are selected, the bar (above) holds to the bottom of the screen, and the
selected rows are tinted blue. After a send, its message shows in that bar, until **Dismiss** or
the next send. **Load more** sits at the foot of the panel while more
products remain. Under all of them, when a
loaded product's image or category failed, or is waiting, a short note explains when Relay tries it
again (below): it comes and goes as the products change, so it sits where it can't move the rows.
An account with no products sees no search and no filters.

While the page is open, the list, a searched or filtered one included, reloads by itself after an
import, an image batch or an AI batch finishes successfully, one sent from here included, and so
does its count. It waits a
second for each 100 products the list on screen has loaded first: a second with the first 100, up
to 50 seconds with all 5 000. A search or filter counts only its own matches loaded, not the lists
shown before it. Batches that finish during that wait share its reload, so it never reloads more
often than that.
Thumbnails already on screen don't reload when the list does.

A product with no description of its own, for which the AI wrote one, shows a small "AI
description" beside its SKU, so the seller sees which products have a description to copy. The
list shows no attributes: most are empty for most products.

The browser tab reads "Products · Relay".

The notes, word for word:

- "A failed image or enrichment is tried again only by the next import, or retried batch, that
  includes the product: nothing retries it on its own. Importing the same catalogue again skips the
  products already done but sends the failed ones through again, and when Relay uses a paid AI
  model, their enrichment is paid for again."
- "“Not processed” and “Not enriched yet” can also mean out of date: when an import changes a
  product's name, description or image link, the product waits for the next import to process it
  again."
- "An import enriches a product with an image link only after trying its image: from its photo
  once it's made, or from its text if the image failed." (shown with the note above)

### The product dialog

Beside the image: the SKU and the price, the AI enrichment (its category and every tag, "Not
enriched yet", or "Couldn't enrich") and the image's status. Under them, across the dialog, each
under its heading and a rule: the description, then, once enriched, the attributes and the search
listing. A failure reason is written out under its status in full, however long, and wraps. What
the AI wrote wraps too, even a long link or code with no spaces, so it never widens the dialog; a
long description keeps to a readable width and its paragraphs.

The description shows in one of three ways:

- the product's own description, as imported;
- with none, the description the AI wrote, with **Copy description** beside the heading and
  "Written by AI, not saved to your store" under it. Relay never saves it as the product's
  description;
- with neither, "No description." The AI writes nothing when the name and photo say too little,
  as for a product named just "Mug".

Once the AI has enriched the product, two more parts follow:

- **Attributes:** only those the AI found in the product's text or photo, each labelled: Brand,
  Color, Material, Size, Gender (Male, Female or Unisex, at any age) and Age group (Adults, Kids,
  Toddlers, Infants or Newborns). An attribute it didn't find is left out, never shown as
  "Unknown". With none at all, one quiet line: "No attributes in the text or photo".
- **Search listing:** a preview of a search result, the title over the description, as the AI
  wrote them. Each shows its length against its limit ("54 / 60", "131 / 160"; screen readers hear
  "54 of 60 characters") and has its own copy button ("Copy search title", "Copy search
  description").

While the product is not enriched yet, or its enrichment failed, neither part shows and the status
explains why. Everything the AI wrote shows as plain text: a link in it is never made clickable.
Characters a reader can't see, such as zero-width spaces or text-direction marks, are left out of
it, so they are neither shown, counted nor copied.

## Fields, filters & statuses

| Name           | Type   | Required      | Rules / meaning                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------- | ------ | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Search         | Filter | Optional      | Part of a SKU or a name, in any case, up to 100 characters, searched across the whole catalogue; not the category or the tags. Empty by default; kept in the address. Hidden only when the account has no products                                                                                                                                                                                                                                                                       |
| AI enrichment  | Filter | Optional      | Any · Not enriched yet · Enriched · Couldn't enrich: the state the list shows for the product. Its name shows inside it, beside the choice. Any by default; kept in the address                                                                                                                                                                                                                                                                                                          |
| Category       | Filter | Optional      | Any, or one of the 12. Only an enriched product has one: a category turns AI enrichment to Enriched, Not enriched yet or Couldn't enrich turns the category to Any. Kept in the address                                                                                                                                                                                                                                                                                                  |
| Min price      | Filter | Optional      | Shown as Min beside Price. An amount in the main unit, at most two decimals, from 0 to 9,999,999.99; products priced at it or more, in their own currency. Empty by default; kept in the address, in cents                                                                                                                                                                                                                                                                               |
| Max price      | Filter | Optional      | Shown as Max. As Min price, for products priced at it or less; not below Min price                                                                                                                                                                                                                                                                                                                                                                                                       |
| Clear filters  | Button | Conditional   | Beside the filters once one is set or a price is typed: empties AI enrichment, Category and both prices, not the search                                                                                                                                                                                                                                                                                                                                                                  |
| Filters        | Button | Narrow screen | Folds the filters away under the search and unfolds them; shows how many are set ("Filters 2", read out as "Filters 2 set"). Hidden on a wide screen, where the filters always show                                                                                                                                                                                                                                                                                                      |
| Export CSV     | Button | Always        | In the header, before **New import**: downloads every product the search and filters match as one CSV file. Can't be pressed while the list shows no products, while an export is on its way, or while a wait runs; the reason shows beside it                                                                                                                                                                                                                                           |
| Count          | Text   | Conditional   | At the end of the toolbar, beside **Filters** on a narrow screen: the catalogue's size ("1,240 products"), or with a search or a filter on how many match ("12 match", "1 matches", "None match"). Read out to screen readers as it changes                                                                                                                                                                                                                                              |
| Product        | Column | Always        | The thumbnail, in a small square it fills, beside the name, which opens the product's dialog and is cut short when long, and the SKU under the name. Without a picture, the square shows why, and says it when hovered: empty and dashed, with a crossed-out link, when the product has no image link; grey, with an image, when its image isn't made yet; grey, with a broken image, when it failed (see States). The seller's own image link is never shown. The list is sorted by SKU |
| Price          | Column | Always        | The price in the product's currency ("€89.99"), aligned right                                                                                                                                                                                                                                                                                                                                                                                                                            |
| AI enrichment  | Column | Always        | Once AI enrichment is done, the category (one of Apparel, Footwear, Accessories, Beauty, Home, Kitchen, Electronics, Toys, Sports, Books, Food, Other) and up to 5 tags on one line, cut short when they don't fit · "Not enriched yet" · "Couldn't enrich", with the reason why                                                                                                                                                                                                         |
| Image          | Column | Always        | The image's status: Ready · "No image link" (the import gave the product none, so there is nothing to make) · Processing · Not processed · "Image failed", with its reason                                                                                                                                                                                                                                                                                                               |
| Processing     | Status | Conditional   | A waiting image while the account's newest import is running, or while a batch of its images or categories, retried after it finished, still waits or runs                                                                                                                                                                                                                                                                                                                               |
| Not processed  | Status | Conditional   | A waiting image at any other time                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| AI description | Marker | Conditional   | Beside the SKU, when the product has no description of its own and the AI wrote one (on a phone, its icon alone); absent when it has its own, or neither                                                                                                                                                                                                                                                                                                                                 |
| Description    | Dialog | Always        | The product's own description · with none, the AI's, with **Copy description** beside the heading and "Written by AI, not saved to your store" under it · "No description."                                                                                                                                                                                                                                                                                                              |
| Attributes     | Dialog | Conditional   | Once enriched: the attributes the AI found, each labelled (Brand, Color, Material, Size, Gender, Age group); with none, "No attributes in the text or photo"                                                                                                                                                                                                                                                                                                                             |
| Search listing | Dialog | Conditional   | Once enriched: the search title (at most 60 characters) over the search description (at most 160), each with its length and a copy button                                                                                                                                                                                                                                                                                                                                                |

In the list, a reason shows when the status is hovered, and screen readers read it with the status
("Image failed: {reason}"); a tap on the status opens the dialog, which writes the reason out.

## States & messages

| State                      | When                                                                                       | What the user sees                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading                    | the page opens                                                                             | placeholder rows in the shape of the list, under the search; screen readers hear "Loading products…"                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Searching                  | a search or a filter changes                                                               | the products shown stay, dimmed and marked busy, and so does the last count until the matches come; screen readers hear "Loading products…". After a search or filter that found nothing or failed, placeholder rows instead                                                                                                                                                                                                                                                                                                    |
| Loading more               | **Load more** is pressed                                                                   | a spinner in the button, which can't be pressed again until the products arrive                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Refreshing                 | an import changes them, so they are asked again                                            | **Load more** shows a spinner; a press meanwhile loads more products as soon as the list is in                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Empty                      | the account has no products                                                                | "No products yet" — "Import your catalogue as a CSV, and each product shows up here with its image, category and tags." and the **Import your first CSV** button                                                                                                                                                                                                                                                                                                                                                                |
| Empty                      | no product matches the search                                                              | "No product matches “{text}”" — "The search looks at SKUs and names, not categories or tags." and the **Clear search** button                                                                                                                                                                                                                                                                                                                                                                                                   |
| Empty                      | no product matches the filters                                                             | "No products match these filters" — "Try another price, AI enrichment or category, or clear the filters." and the **Clear filters** button                                                                                                                                                                                                                                                                                                                                                                                      |
| Empty                      | no product matches the search and the filters                                              | "No product matches “{text}” with these filters" — "Try another search or other filters, or clear them both." and the **Clear search and filters** button                                                                                                                                                                                                                                                                                                                                                                       |
| Invalid price              | a price typed can't be used                                                                | the field is marked and, under the filters: "“Min price” needs an amount with at most two decimals, like 49.99.", "“Min price” can’t be below 0.", "“Min price” can’t be above 9,999,999.99." (or "Max price"), or "“Min price” can’t be above “Max price”."                                                                                                                                                                                                                                                                    |
| Error                      | Relay answers with an unexpected error                                                     | "Something went wrong. Please try again.", then "Reference: {reference}" with a copy button, and **Retry**                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Error                      | too many requests                                                                          | "Too many requests — try again in {N} s." ("… in {M} min." for 2 minutes or more), counting down, the reference, and **Retry**, which can't be pressed until the wait ends; then, or when no wait is given, "Too many requests — try again shortly." with **Retry**                                                                                                                                                                                                                                                             |
| Error                      | Relay is unavailable                                                                       | "Can't reach Relay. Check your connection.", the reference, and **Retry**                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Error                      | Relay doesn't answer at all                                                                | "Can't reach Relay. Check your connection." and **Retry**, with no reference                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Error                      | loading more products, or reloading them, fails                                            | the products already shown stay; the error, its reference and **Retry** show under them; after too many requests, **Load more** can't be pressed until the wait ends, then screen readers hear "You can try again now."                                                                                                                                                                                                                                                                                                         |
| No image link              | the product's import gave it no image link                                                 | instead of the thumbnail, an empty square, dashed and unfilled, with a crossed-out link; hovered, "No image link in the import"; the image's status reads "No image link". The dialog shows the same square, larger, and screen readers hear "No image link in the import"                                                                                                                                                                                                                                                      |
| Image not processed        | the product has an image link, but its image isn't made yet, or an import changed the link | a grey square with an image; hovered, "Image not processed yet"; the image's status reads "Not processed" or "Processing". In the dialog, screen readers hear "Image not processed yet"                                                                                                                                                                                                                                                                                                                                         |
| Image failed               | Relay couldn't make the image                                                              | a grey square with a broken image; hovered, the reason ("The server answered 404"), or "Image failed" when Relay gives none; the image's status reads "Image failed". In the dialog, screen readers hear "Image failed"                                                                                                                                                                                                                                                                                                         |
| Image expired              | an image link runs out while the page is open                                              | the image turns into a placeholder and the list reloads, at most once a minute; the image shows again once it has                                                                                                                                                                                                                                                                                                                                                                                                               |
| Link expiring              | the dialog is open as its links near the hour                                              | **Open the large image** hides, and the list reloads; the link comes back with the reloaded list                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Copied                     | a copy button in the dialog is pressed                                                     | screen readers hear "Copied"; when the browser refuses the clipboard, the text is selected and screen readers hear "Couldn't copy. The text is selected: copy it by hand."                                                                                                                                                                                                                                                                                                                                                      |
| Selected                   | one product or more is ticked                                                              | "{N} selected", **Enrich with AI**, **Process images**, **Clear selection** in a bar at the bottom of the screen; screen readers hear "{N} products selected"                                                                                                                                                                                                                                                                                                                                                                   |
| Confirming                 | **Enrich with AI** is pressed                                                              | the dialog (Enrich selected products with AI); while billing and the latest import are read again, "Checking how many AI products are left this month…" and the button reads "Checking your allowance…", busy, and can't be pressed; once they have answered, screen readers hear the title, the text and its notes; when billing can't be read, "How many AI products are left this month couldn’t be checked, so nothing is sent until it is.", the error with **Retry**, and the button can't be pressed                     |
| Import running             | the latest import is still running                                                         | both actions can't be pressed; "An import is still enriching and processing products. Wait until it finishes." and **See the import** beside them                                                                                                                                                                                                                                                                                                                                                                               |
| Nothing to send            | every product picked is already enriched, or no AI products are left                       | "Nothing to enrich" — "{n} already enriched are skipped.", or "No AI products left this month" — "Your {Plan} plan’s {limit} AI products for this month are used, so nothing is sent: products past the allowance come back as “Couldn't enrich”. It resets on {date}.", or, when this tab's own jobs on their way hold the rest, "No AI products free right now" — "The rest of this month’s AI products are set aside for products already on their way, so nothing is sent: send these when those jobs finish."; only **OK** |
| Job limit                  | enrichment jobs this tab sent, still unfinished, take all 10 places                        | "Relay is already at its job limit" — "Relay works on at most 10 enrichment jobs at once, so {K} products stay selected for when these finish."; only **OK**. **Process images** says "Nothing was sent." and the same line with 50 image jobs                                                                                                                                                                                                                                                                                  |
| Sending                    | jobs are going out                                                                         | "Sent {i} of {J} jobs…" in the bar; both actions marked busy and can't be pressed; screen readers hear "Sending {J} jobs for enrichment…" (or "image processing…")                                                                                                                                                                                                                                                                                                                                                              |
| Sent                       | every job started                                                                          | "{Enrichment / Image processing} started for {N} products in {J} jobs." with **See them in Jobs**, then what was left out or held back; read out once                                                                                                                                                                                                                                                                                                                                                                           |
| Refused: too many jobs     | Relay already runs the most jobs of that type it takes                                     | "…" then Relay's own message (by default "Too many jobs of this type are unfinished. Try again when one of them finishes.") and "{K} products weren’t sent and stay selected: send them when some of those jobs finish."                                                                                                                                                                                                                                                                                                        |
| Refused: too many requests | Relay asks to wait                                                                         | "… Too many requests — try again shortly. {K} products weren’t sent and stay selected: send them once the wait is over." and "Too many requests — try again in {N} s.", counting down; both actions can't be pressed until it ends                                                                                                                                                                                                                                                                                              |
| No answer                  | a job gets no answer, or a server error                                                    | "… Can't reach Relay. Check your connection." (or "Something went wrong. Reference: {reference}") "Job {i} may have started: sending it again won’t start it twice. {K} products weren’t sent and stay selected: send them again."                                                                                                                                                                                                                                                                                              |
| Exporting                  | **Export CSV** is pressed                                                                  | the button reads "Exporting…", busy, and can't be pressed again until the file is in; screen readers hear "Exporting…"                                                                                                                                                                                                                                                                                                                                                                                                          |
| Exported                   | the file is in                                                                             | the browser saves it, and "Exported {file name}." shows and is read out                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Nothing to export          | the list shows no products                                                                 | **Export CSV** can't be pressed, with "No products to export." beside it                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Export: too many requests  | Relay asks to wait (10 exports a minute)                                                   | "Too many requests — try again in {N} s." beside **Export CSV**, counting down, read out when it starts; the button can't be pressed until it ends, then screen readers hear "You can try again now." With no wait given: "Too many requests — try again shortly."                                                                                                                                                                                                                                                              |
| Export failed              | Relay answers with an error                                                                | nothing is saved; the shared message, such as "Something went wrong. Reference: {reference}", or "Can't reach Relay. Check your connection." with no answer at all                                                                                                                                                                                                                                                                                                                                                              |
| Export stopped             | the file breaks off before its end                                                         | nothing is saved; "The export stopped before its end, so no file was saved. Try again."                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| No attributes              | the AI found none of the six attributes                                                    | "No attributes in the text or photo" in the dialog                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

**Retry** loads the list again. The table is announced to screen readers as "Products".

## Known limitations

- The search looks at the SKU and the name only. The filters cover price, AI enrichment and
  category: Relay has no filter by tag, attribute or image status.
- A price range applies in each product's own currency: Relay compares the amounts as stored, so in
  a catalogue with euro and dollar prices, 50 to 100 finds €50–€100 and $50–$100 alike. The page
  offers no currency choice.
- A filter takes one value: one enrichment state, one category.
- No other order than by SKU.
- There is no page per product: the dialog shows what the list already holds. It isn't kept in the
  address, so it can't be bookmarked or shared.
- "Processing" depends on finding the account's newest import that started a pipeline, among its
  last five imports, not a read of Relay's list of pipelines. Until it is found, or if it can't be, a waiting
  image reads "Not processed". After a batch is retried with an API key, once the import had
  finished, a waiting image may read "Not processed" until the page is reloaded.
- Image links last an hour. A link that runs out reloads the whole list, each loaded page counting
  as one request, at most once a minute: an image that runs out within a minute of the last reload
  stays a placeholder until that minute is up. **Open the large image** hides 55 minutes after its
  product's page of the list loaded, until the list has reloaded.
- Relay sends the account's products at most 300 times a minute, every open tab together, and each
  page of the list counts once; past that, the "Too many requests" message counts the wait down, and
  **Retry** works again once it ends.
- Nothing in the dialog can be edited, and Relay can't save what the AI wrote to the product or to
  the store: the AI's description and the search listing are offered to **Copy**, never to accept.
- An enriched product can't be sent to the AI again from here, and Relay asks again only about a
  product that isn't enriched yet or failed. A new name, description or photo from an import is what
  makes it ask again.
- Attributes show only in the dialog: there is no attribute column. Relay can't filter products
  by attribute; **Export CSV** has them, one column each.
- **Export CSV** gives Relay's own columns, in Relay's order: there is no choice of columns or
  of format. Relay answers at most 10 exports a minute. The whole file arrives before it is saved,
  with no progress shown meanwhile; a catalogue of 5 000 products is a few MB. A cell that starts
  with `=`, `+`, `-` or `@` (or a tab, or their full-width forms) comes with a `'` before it, so a
  spreadsheet doesn't run it as a formula; an import takes it off again, along with a `'` the
  seller put before one of those characters.
- The page can't say which AI model answered: Relay doesn't tell.
- Products enriched before Relay's richer enrichment (17 December 2026) read "Not enriched yet"
  until their next import: Relay asks the AI again for their attributes and search listing.
- A selection covers the products loaded: the header box ticks those, not the whole catalogue;
  **Load more** to pick further.
- One press enriches at most 200 products (10 jobs of 20) and processes at most 2,500 images (50
  jobs of 50): Relay holds no more unfinished jobs of a type. The page plans around the jobs this
  tab sent that are still unfinished, and those whose answer was lost. Other unfinished jobs of that type count too, from another
  tab, an API-key script or a retried import batch (an import's own batches on their first run
  don't), and the page learns of them only when Relay refuses a job.
- The allowance shown is read when the dialog opens, less what this tab has sent and Relay hasn't
  counted yet. Another tab, or a script with an API key, can use it meanwhile. A job past it is
  refused whole by Relay, and its products read “Couldn't enrich” with Relay's reason.
- What this tab has sent, and the jobs whose answer was lost, are remembered per tab, with the
  account they belong to, until a sign-out or another account signs in; an expired session that
  the same account signs back into keeps them. Another tab doesn't know them. A job that ended
  while the live connection was down keeps its products "on their way" until the connection is
  back, the page is reloaded, the dialog opens or images are pressed (at most every 30 seconds per
  kind of job). A job whose answer was
  lost is looked up among the account's newest 300 jobs of its type: further down, it stays held
  until its products are all ticked and sent again.
- A sent product's row doesn't change until its job finishes: there is no "Queued" mark. A job
  that is cancelled or fails for good doesn't reload the list; reload the page to see what it
  changed before it stopped.
- Images made here don't start an enrichment, as a pipeline's do: press **Enrich with AI** after.

## For developers

- **Code:** `src/_pages/products` — `ui/products.tsx` composes the page's own table
  (`products-table.tsx`, `product-row.tsx`), toolbar (`products-toolbar.tsx`: the search form
  `products-search.tsx`, the filter bar `products-filter-bar.tsx`, the count, and the **Filters**
  toggle that folds the filter controls below `lg`; the selects are `FilterSelect` with
  `labelPosition="inside"`, the toolbar a `flex-wrap` line whose `order` classes move the count up
  beside the toggle on a narrow screen), empty states, `StatusExplainer` and `ProductDetailsModal`
  (the shared `Modal`: its facts in a two-column `FactList` beside the image, then the description,
  attributes and search listing as ruled `section`s) from the product entity's pieces:
  `ProductThumbnail` (a filled 40 px square in the row, the whole picture at `size="medium"` in the
  dialog; with no picture, a placeholder per state with its tooltip: `image: null`, which Relay
  sends only for a product without an image link, is `ImagePlaceholder variant="empty"` in a
  dashed, unfilled box, PENDING the filled default and FAILED its `ImageOff`; a READY image whose
  link failed keeps the filled default, with no tooltip, until the list reloads), `ImageStatus`, `EnrichmentStatus` (READY renders the category and tags: `TagChips` as
  chips in the dialog, as one truncated line with `tagsAs="line"` in the row), `PriceLabel`.
  The statuses render through `StatusBadge` (`@/shared/ui`), as the job status does:
  `reasonAs="text"` in the dialog; the list's default `"tooltip"` is a badge that isn't a control,
  with the reason in visually hidden text and a hover tooltip, so a status never holds focus that a
  refetch could drop. The row thumbnail's `alt` is empty (the name is in the same row), so its
  placeholder is hidden from screen readers too (the Image column says the same); the dialog's
  `alt` is the product's name, and its placeholder is a `role="img"` named for its state. A row click goes through `rowActivation` (`@/shared/ui`), the jobs table's
  rule: clicks on the name button or that end a text selection are left alone. Route file
  `app/(dashboard)/products/page.tsx`.
- **Data:** `useProducts({ limit: 100, q, priceMin, priceMax, enrichment, category })`
  (`src/entities/product`) → the `getProducts` infinite query,
  `GET /products?limit=100&q=…&priceMin=…&priceMax=…&enrichment=…&category=…&cursor=…`, providing
  `{Product,'LIST'}`, and `total` from the newest page. The list itself writes nothing; the
  selection bar's actions send `POST /jobs` and read `GET /billing`, `GET /jobs?type=` and
  `GET /jobs/:id` (Selection and sending, below, and the spec). Each search and filter
  set is its own cache entry, so its cursors (a SKU position) never cross into another and **Load
  more** keeps them. `enrichment` and `category` are arrays (the page sends one value of each);
  the base query's `serializeParams` repeats an array parameter, as Relay requires. Relay refuses
  an empty or blank `q`, or one over 100 characters (`400`), and NUL (`400` too), so
  `toProductSearch` (product entity) drops control characters (`\p{Cc}`) and, through
  `withoutHiddenCharacters` (`@/shared/lib`), bidi, tag and zero-width ones, then trims it, cuts it
  to 100 characters and drops a blank result. A crafted `?q=` link can't make the no-match message show text a reader can't see or
  reorder it. The field also has `maxLength` 100, but a `?q=` link reaches only the cut.
  `ProductRow` is memoised: a keystroke, the dialog or a refetch renders again only the rows whose
  product changed (RTK keeps an unchanged product's object).
- **Search state:** `model/use-products-search.ts` keeps `q` in the address with nuqs, as the jobs
  and failed-jobs filters do, and the typed text in state, applied `PRODUCTS_SEARCH_DELAY_MS`
  (300 ms, `config/products-copy.ts`) after the last key or on Enter. It remembers the `q` it last
  wrote, so applying "mug" while "mug " is typed keeps the space; only an address changed elsewhere
  (a link to the page, Back) rewrites the field, and drops a search still waiting to apply. It
  returns `filters: { q }` and `hasSearch` for the list through `useDeferredValue`, so a long
  cached list renders without holding up a key or a click; the field's `input` stays urgent. Don't
  wrap the nuqs setter in `startTransition` instead: the `q` it last wrote and the address would
  then change in different renders, and the field would be rewritten under the user's typing.
- **Filter state:** `model/use-products-filters.ts` keeps `enrichment` (the API's `PENDING`,
  `READY`, `FAILED`), `category` and `priceMin`/`priceMax` (cents) in the address with nuqs, beside
  `q`. A value its parsers don't know is dropped, never sent: a state in another case, an unknown
  category, a negative, fractional or too-high price. A category beside `PENDING` or `FAILED` is
  ignored, and the setters apply the category rule, so `enrichment=PENDING&category=…` is never
  sent; changing the state writes the category shown, so one the address held but the state ruled
  out goes too. A `priceMin` above `priceMax` from the address reaches the inputs, with its error,
  but neither is sent (the API answers `400`). The list reads the filters through
  `useDeferredValue`, as it reads the search.
- **Price inputs:** `model/use-price-range-draft.ts`, after Failed jobs' date-range draft, holds
  the typed text; `lib/price-input.ts` reads it (`.` or `,`, at most two decimals, 0 to
  `PRODUCT_PRICE_MAX_CENTS`) and shows cents back in the main unit. A valid range applies
  `PRODUCTS_PRICE_DELAY_MS` (the search's 300 ms) after the last key, or at once on Enter or blur;
  an invalid one cancels what was on its way. Like the search, it remembers the range it last
  wrote, so "49.5" isn't rewritten "49.50" when the address comes back, and only an address changed
  elsewhere rewrites the inputs and drops a waiting price. **Clear filters** clears the address
  and the draft, an invalid text included.
- **While a list loads:** `useProducts` keeps the previous list's rows on any change of search or
  filter (`isReplacing`, the named exception in `docs/PATTERNS.md`), and the page dims them, marks
  them `aria-busy` and renders a `LoadingAnnouncer` outside them; the count line keeps its height
  (`h-9`). Not `inert`: it would drop the focus it is there to keep. Each `ProductRow` and the
  toolbar carry `useFocusRescue`, so a row a search, filter or refetch removes, or the toolbar an
  empty account loses, leaves focus by a control or the region around it rather than on the body.
- **Processing (PROD-15):** `lib/are-products-processing.ts` — `useCurrentPipeline().isRunning`
  (`src/features/find-current-pipeline`, M1), **or** the current pipeline's `ai.enrich` /
  `image.process` counts still hold `QUEUED` or `RUNNING` (a batch retried after the pipeline went
  final moves the counts, never the status: PIPE-14). The lead's rule; it covers both batch types
  even though only images show "Processing". The two types are `PIPELINE_BATCH_TYPES`
  (`src/entities/job`), which the pipeline stages, the failed-batch scan and retry-job read too.
- **Held image links:** the list re-signs every link on each fetch, so `ProductThumbnail` keeps a
  link once it has loaded and shows it until it fails, even after a refetch. It holds loaded links
  across remounts too, in a module-level map by image path
  (`src/entities/product/lib/held-image-links.ts`, at most 5 000 paths, the least recently loaded
  dropped first), so a row a search brings back or a reopened dialog uses the browser's copy instead of downloading a re-signed link. A link that
  hasn't loaded yet gives way to a newer one, which may outlast it. A new picture always has a new
  path, so the same path is always the same picture.
- **Expired image links (PROD-09, R17):** when the shown link fails and the list holds a newer one
  for it (a held link after a remount), the thumbnail tries that first; otherwise it calls
  `onExpired` once. `model/use-refetch-on-expiry.ts` (over
  `lib/expiry-refetch-throttle.ts`) turns those calls into list refetches at least
  `IMAGE_EXPIRY_REFETCH_GAP_MS` (60 s, `config/products-copy.ts`) apart, counted from each
  refetch's start: a call while a refetch is in flight or inside the gap is folded into one
  trailing refetch when the gap ends, and none runs if no call came. It awaits
  `useProducts().refetch`, whose promise settles once every loaded page is back or the refetch
  failed, and never rejects. RTK skips a refetch while **Load more** is in flight, and **Load
  more** signs only the page it adds, so `refetch` then waits for it and refetches every page
  after it. Unmounting cancels a pending trailing refetch.
- **The large image link:** nothing would notice it expire, since the dialog's medium image may
  come from the browser's cache and never fail. Each page of the list carries `receivedAt`, when
  it arrived (`getProducts`' `transformResponse`); `useProductLinksFresh(productId, link)`
  (product entity, over `selectProductLinksReceivedAt`) is true while the page that signed this
  link is under 55 minutes old, checked once a minute. It looks the page up by the link, not only
  by the product: for a minute after a search changes, the cache still holds the previous list,
  whose copy of the product was signed at another time. `ui/open-large-image-link.tsx` renders the
  link only then; otherwise it renders nothing and calls `onExpired`, and the link comes back with
  the refetched page. A product in no loaded page gets no link.
- **Live refresh (PROD-11).** This page has no socket code: the realtime connection
  (`src/app/providers/realtime/realtime-connection.ts`) runs `refreshProductsOnJobEvent` (R9),
  which schedules `{Product,'LIST'}` through the invalidation batcher for a `SUCCEEDED` job that
  may write products (any type but Mock job, Charge or Summary, or one the cache doesn't know).
  Every `getProducts` entry provides that tag whatever its `q` and filters, so the list on screen,
  searched, filtered or not, refetches every loaded page with its own arguments. That tag's window
  is one second per loaded page of the product lists on screen, and at least one second
  (`src/app/providers/realtime/invalidation-window.ts`, `src/shared/config/realtime.ts`): the first
  event starts it, later ones don't push it back. `selectLoadedProductPages` adds up only the
  `getProducts` entries a component subscribes to: a search left behind stays cached for a minute,
  but RTK drops it on invalidation instead of refetching it, so it adds no wait. It reads the
  subscriptions RTK copies into the store every 500 ms. Rules:
  [`docs/specs/realtime.md`](../specs/realtime.md).
- **Enrichment in the dialog and the row:** `descriptionView` (product entity) picks the
  description shown, own, generated or none, for the dialog and for the row's "AI description"
  marker; `attributeValues` gives the non-null attributes in a fixed order, gender and age group as
  their labels. `ui/product-description.tsx` renders the dialog's description from that view,
  and `ui/ai-mark.tsx` is the AI mark it shares with the row. `ui/product-attributes-list.tsx` and
  `ui/seo-listing.tsx` (the search listing, from the API's `seo`) render inside
  `ProductDetailsModal` for a READY enrichment only. `attributeValues`, `descriptionView` and
  `SeoListing` drop the characters a reader can't see (`withoutHiddenCharacters`, `@/shared/lib`)
  from what the AI wrote, and `CopyButton` (`@/shared/ui`) gets that same text, so what is copied
  is what shows. A listing line's length is the `length` of the text it shows, against
  `PRODUCT_SEO_MAX_LENGTH` (product entity config). A long failure reason wraps in the dialog
  because `StatusBadge`'s text and tooltip may break inside a word (`wrap-anywhere`);
  the row keeps the badge, as for every reason. The description and the listing lines break the
  same way: `wrap-break-word` still sizes a box to its longest word, so a long unbroken token
  would widen the dialog at 320 px.
- **Selection and sending (PROD-17..19):** `model/use-product-selection.ts` holds the ticked SKUs
  with a `listKey` (the search and filters as JSON): a new key empties it; `selected` is the loaded
  products whose SKU is ticked, in list order. `ui/selection-bar.tsx` is the panel's last child,
  `sticky bottom-0`, shown while products are selected or a send has something to say: in the flow,
  so it adds its height after **Load more** rather than covering it, and the rows above never move.
  The panel is `overflow-clip` here, not the shared `overflow-hidden`: a scroll container would
  hold the sticky bar to the panel instead of the page. While mounted, the bar reserves its height
  as the page's bottom `scroll-padding`, so focus moved down the list is never left under it. A
  `StatusAnnouncer` and the feature's `ProcessAnnouncer` (over the shared `StatusAnnouncer`, keyed
  by each answer so a repeated outcome is read again) stay mounted outside the bar, so the count
  and the run are read out. The bar's actions, the Enrich dialog and the outcome come from
  `src/features/process-products` (`ProductActions`, `ProcessOutcome`, `useProcessProducts`):
  batches, keys, refusals, and the per-tab record of sent jobs and lost-answer batches
  (`model/product-batches.ts`) are in its spec. The dialog mounts on the first press of **Enrich
  with AI**, so ticking products reads no billing. The page passes `importRun` (running, loading or
  none, the pipeline's page and `refresh`) from
  `areProductsProcessing(useCurrentPipeline({ refetchOnMountOrArgChange: true }))`; a failed lookup
  counts as none. Each press of **Enrich with AI** calls `refresh`, and the dialog waits for it. Focus: the bar and
  the dialog fall back to the header box (`Modal`'s `returnFocusTo`, `useFocusRescue`'s `returnFocusToRef`) when a
  send empties the selection. The header row and the loading placeholder share the select-all
  column through `TableColumnsHeader`'s `leading` cell and `TableSkeleton`'s `hasLeadingColumn`;
  the Price head aligns right through its column's `align`.
  The checkbox cell stops its click from reaching the row.
- **Export (PROD-20..22):** `ui/export-products-button.tsx` in `PageShell`'s `action`, before
  **New import**, gets the list's own `listFilters` and `isEmpty` (`total === 0`).
  `model/use-products-export.ts` runs `useExportProducts` (product entity) through
  `useSingleFlight`, blocked while `useRetryAfterCountdown` runs, and saves with
  `saveObjectUrl` (`@/shared/lib`). The entity's `exportProducts` is a mutation on
  `GET /products/export` whose params come from the same `productFilters` pick as `getProducts`
  (no `limit`, no `cursor`); how the file is read, named and saved, and why a cut-off one saves
  nothing, is in [integration.md §4](../relay/integration.md#the-products-export). The hook
  handles `TOO_MANY_REQUESTS` (a countdown when Relay gives a wait) and `UNKNOWN_ERROR` (a body
  cut after `200`, `isAnswerCutShort`, gets its own copy); the entity hook toasts the rest, and
  the network failure comes from `fetchErrorToastMiddleware`. The button is `aria-disabled`, not
  `disabled`, so it keeps focus while busy. Tests: `ui/products-export.test.tsx`; `stubDownloads`
  (`@/__tests__/downloads`) stands in for `URL.createObjectURL` and the link's click.
- **Spec:** [`docs/specs/product-actions.md`](../specs/product-actions.md) — selecting products and
  sending them to enrichment or image processing. Nothing else on the page writes; the export
  only reads, so it has no spec.
- **Gotchas:**
  - An image that never loads (its stored file gone) fails again after each refetch, so each
    refetch brings the next: the 60 s gap caps that loop at one list refetch a minute.
  - The dialog looks its product up by id in the loaded rows of the list on screen, searched or
    not, on every render, so it follows live refetches. When a refetch pushes it off the
    loaded pages (an import adds SKUs that sort before it), it stays open with its last copy
    (`model/use-open-product.ts`); closing it forgets the id, so **Load more** never reopens it.
  - Never render `imageUrl`: the seller's raw link (PROD-07). Every `<img>` uses `image.*`.
  - Everything the AI wrote is plain text from a model that read the seller's photo: render it as
    React text only, never through `dangerouslySetInnerHTML` or a step that turns links into
    anchors. `product-details-modal.test.tsx` checks that `<b>` and links stay literal.
