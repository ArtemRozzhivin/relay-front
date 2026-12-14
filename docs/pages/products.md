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
failed.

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
  row shown (its name), or to **Clear filter** when nothing matches the filter.
- **Next:** filter the loaded products, or open one.
- **Blocked when:** —

### Filter the loaded products

- **Starts from:** the filter above the list, labelled "Filter the {n} loaded products", with "Only
  the products loaded on this page are filtered. Load more to filter further." under it.
- **Goal:** find a product among the ones already on the page.
- **Steps:** type part of a SKU, a name, a category or a tag. Upper and lower case don't matter.
- **Result:** only the loaded products that match stay in the list, and "{m} of the {n} loaded
  products match." shows under the filter. Nothing is asked of Relay: the filter never looks at
  products that aren't loaded yet. **Load more** stays under the list, and the products it adds are
  filtered too.
- **Next:** open a product, change the filter, or empty it.
- **Blocked when:** —

### Clear the filter when nothing matches

- **Starts from:** the "No loaded product matches “{text}”" message.
- **Goal:** get back to every loaded product, or look further.
- **Steps:** press **Clear filter**, or **Load more** to filter more products.
- **Result:** the filter empties and every loaded product shows again, with keyboard focus back in
  the filter; or more products are loaded and filtered.
- **Next:** browse or filter again.
- **Blocked when:** —

### Open a product

- **Starts from:** a row of the list.
- **Goal:** see one product in full.
- **Steps:** click the product's name, or anywhere else on its row, a status included. The name is
  the row's only stop for the keyboard. A Ctrl-, Cmd- or Shift-click opens the dialog too: a
  product has no page to open in a new tab.
- **Result:** a dialog opens with the product's name, a larger image, **Open the large image**
  (the full-size picture, in a new tab), its SKU, price, category and tags, image status,
  description, and the reason for anything that failed, written out. When the product failed or is
  pending, the dialog explains when it is tried again.
- **Next:** close the dialog with its close button, Escape, or a click outside it. When it was opened
  from the product's name, keyboard focus goes back there.
- **Blocked when:** selecting text in a row doesn't open the product.

### Import the first catalogue

- **Starts from:** the "No products yet" message, shown when the account has no products.
- **Goal:** fill the catalogue.
- **Steps:** press **Import your first CSV**.
- **Result:** New import opens.
- **Next:** once an import saves them, the products appear here.
- **Blocked when:** —

## What's on the page

The title "Products". Under it, the filter, and the list of products: each row shows the thumbnail,
the SKU, the name, the price, the category with its tags, and the image's status. **Load more** sits
under the list while more products remain. Under all of them, when a loaded product's image or
category failed, or is waiting, a short note explains when Relay tries it again (below): it comes
and goes as the products change, so it sits where it can't move the rows. The list never says how
many products there are in total.

While the page is open, the list reloads by itself after an import, an image batch or an AI batch
finishes successfully. It waits a second for each 100 products loaded first: a second with the
first 100, up to 50 seconds with all 5 000. Batches that finish during that wait share its reload,
so it never reloads more often than that.
Thumbnails already on screen don't reload when the list does.

The browser tab reads "Products · Relay".

The notes, word for word:

- "A failed image or category is tried again only by the next import, or retried batch, that
  includes the product: nothing retries it on its own. Importing the same catalogue again skips the
  products already done but sends the failed ones through again, and when Relay uses a paid AI
  model, their enrichment is paid for again."
- "“Not processed” and “Not enriched yet” can also mean out of date: when an import changes a
  product's name, description or image link, the product waits for the next import to process it
  again."

## Fields, filters & statuses

| Name              | Type   | Required    | Rules / meaning                                                                                                                                                                                                                       |
| ----------------- | ------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Filter            | Filter | Optional    | Free text matched against the SKU, the name, the category and the tags of the **loaded** products only. Empty by default; not kept in the address. Shown once there is at least one product                                           |
| Image             | Column | Always      | The thumbnail, in a small square. A placeholder when there is no image yet; a broken-image placeholder when the image failed, whose reason shows when hovered. The seller's own image link is never shown                             |
| SKU               | Column | Always      | The product's SKU, as imported. The list is sorted by it                                                                                                                                                                              |
| Name              | Column | Always      | The product's name; opens its dialog                                                                                                                                                                                                  |
| Price             | Column | Always      | The price in the product's currency ("€89.99")                                                                                                                                                                                        |
| Category and tags | Column | Always      | The category (one of Apparel, Footwear, Accessories, Beauty, Home, Kitchen, Electronics, Toys, Sports, Books, Food, Other) and up to 5 tags, once AI enrichment is done · "Not enriched yet" · "Couldn't categorise", with its reason |
| Image status      | Column | Always      | Ready · "No image" (the product has no image link) · Processing · Not processed · "Image failed", with its reason                                                                                                                     |
| Processing        | Status | Conditional | A waiting image while the account's newest import is running, or while a batch of its images or categories, retried after it finished, still waits or runs                                                                            |
| Not processed     | Status | Conditional | A waiting image at any other time                                                                                                                                                                                                     |

In the list, a reason shows when the status is hovered, and screen readers read it with the status
("Image failed: {reason}"); a tap on the status opens the dialog, which writes the reason out.

## States & messages

| State         | When                                            | What the user sees                                                                                                                                                                                                                                                  |
| ------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading       | the page opens                                  | placeholder rows in the shape of the list; screen readers hear "Loading products…"                                                                                                                                                                                  |
| Loading more  | **Load more** is pressed                        | a spinner in the button, which can't be pressed again until the products arrive                                                                                                                                                                                     |
| Refreshing    | an import changes them, so they are asked again | **Load more** shows a spinner; a press meanwhile loads more products as soon as the list is in                                                                                                                                                                      |
| Empty         | the account has no products                     | "No products yet" — "Products show up here, by SKU, once an import saves them." and the **Import your first CSV** button                                                                                                                                            |
| Empty         | no loaded product matches the filter            | "No loaded product matches “{text}”" — "Only the loaded products are filtered. Load more, or clear the filter." and the **Clear filter** button                                                                                                                     |
| Error         | Relay answers with an unexpected error          | "Something went wrong. Please try again.", then "Reference: {reference}" with a copy button, and **Retry**                                                                                                                                                          |
| Error         | too many requests                               | "Too many requests — try again in {N} s." ("… in {M} min." for 2 minutes or more), counting down, the reference, and **Retry**, which can't be pressed until the wait ends; then, or when no wait is given, "Too many requests — try again shortly." with **Retry** |
| Error         | Relay is unavailable                            | "Can't reach Relay. Check your connection.", the reference, and **Retry**                                                                                                                                                                                           |
| Error         | Relay doesn't answer at all                     | "Can't reach Relay. Check your connection." and **Retry**, with no reference                                                                                                                                                                                        |
| Error         | loading more products, or reloading them, fails | the products already shown stay; the error, its reference and **Retry** show under them; after too many requests, **Load more** can't be pressed until the wait ends, then screen readers hear "You can try again now."                                             |
| Image expired | an image link runs out while the page is open   | the image turns into a placeholder and the list reloads, at most once a minute; the image shows again once it has                                                                                                                                                   |
| Link expiring | the dialog is open as its links near the hour   | **Open the large image** hides, and the list reloads; the link comes back with the reloaded list                                                                                                                                                                    |

**Retry** loads the list again. The table is announced to screen readers as "Products".

## Known limitations

- Relay has no search, filter, sort or total for products: the filter looks only at the products
  already loaded, and says so; the page never loads every product by itself. A catalogue holds at
  most 5 000 products, so finding one far down the list can take many presses of **Load more**.
- No other order than by SKU, and no product count.
- There is no page per product: the dialog shows what the list already holds. It isn't kept in the
  address, so it can't be bookmarked or shared.
- "Processing" depends on finding the account's newest import that started a pipeline, among its
  last five imports: Relay has no list of pipelines. Until it is found, or if it can't be, a waiting
  image reads "Not processed". After a batch is retried with an API key, once the import had
  finished, a waiting image may read "Not processed" until the page is reloaded.
- Image links last an hour. A link that runs out reloads the whole list, each loaded page counting
  as one request, at most once a minute: an image that runs out within a minute of the last reload
  stays a placeholder until that minute is up. **Open the large image** hides 55 minutes after its
  product's page of the list loaded, until the list has reloaded.
- Relay sends the account's products at most 300 times a minute, every open tab together, and each
  page of the list counts once; past that, the "Too many requests" message counts the wait down, and
  **Retry** works again once it ends.

## For developers

- **Code:** `src/_pages/products` — `ui/products.tsx` composes the page's own table
  (`products-table.tsx`, `product-row.tsx`), filter, empty states, `StatusExplainer` and
  `ProductDetailsModal` (the shared `Modal`, its facts in one column of `FactList`) from the product
  entity's pieces: `ProductThumbnail` (`size="medium"` in the dialog), `ImageStatus`,
  `EnrichmentStatus` (READY renders the category and tags, so they share one column), `PriceLabel`.
  The statuses render through `StatusBadge` (`@/shared/ui`), as the job status does:
  `reasonAs="text"` in the dialog; the list's default `"tooltip"` is a badge that isn't a control,
  with the reason in visually hidden text and a hover tooltip, so a status never holds focus that a
  refetch could drop. The row thumbnail's `alt` is empty (the name is in the same row); the dialog's
  is the product's name. A row click goes through `rowActivation` (`@/shared/ui`), the jobs table's
  rule: clicks on the name button or that end a text selection are left alone. Route file
  `app/(dashboard)/products/page.tsx`.
- **Data:** `useProducts({ limit: 100 })` (`src/entities/product`) → the `getProducts` infinite
  query, `GET /products?limit=100&cursor=…`, providing `{Product,'LIST'}`. Nothing is written. The
  filter is `lib/filter-products.ts`, over the loaded rows (M4), run on `useDeferredValue(query)`
  so the input answers each keystroke before the list. `ProductRow` is memoised: a keystroke, the
  dialog or a refetch renders again only the rows whose product changed (RTK keeps an unchanged
  product's object).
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
  dropped first), so a row the filter brings back or a
  reopened dialog uses the browser's copy instead of downloading a re-signed link. A link that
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
  it arrived (`getProducts`' `transformResponse`); `useProductLinksFresh(productId)` (product
  entity, over `selectProductLinksReceivedAt`) is true while the product's page is under 55
  minutes old, checked once a minute. `ui/open-large-image-link.tsx` renders the link only then;
  otherwise it renders nothing and calls `onExpired`, and the link comes back with the refetched
  page. A product in no loaded page gets no link.
- **Live refresh (PROD-11).** This page has no socket code: the realtime connection
  (`src/app/providers/realtime/realtime-connection.ts`) runs `refreshProductsOnJobEvent` (R9),
  which schedules `{Product,'LIST'}` through the invalidation batcher for a `SUCCEEDED` job that
  may write products (any type but Mock job, Charge or Summary, or one the cache doesn't know). That
  tag's window is one second per loaded page of every cached product list (each `getProducts`
  entry, added up), and at least one second (`src/app/providers/realtime/invalidation-window.ts`,
  `src/shared/config/realtime.ts`): the first event starts it, later ones don't push it back.
  Rules: [`docs/specs/realtime.md`](../specs/realtime.md).
- **Spec:** none; the page writes nothing.
- **Gotchas:**
  - An image that never loads (its stored file gone) fails again after each refetch, so each
    refetch brings the next: the 60 s gap caps that loop at one list refetch a minute.
  - The dialog looks its product up by id in the loaded rows on every render, so it follows live
    refetches and stays open while the filter hides its row. When a refetch pushes it off the
    loaded pages (an import adds SKUs that sort before it), it stays open with its last copy
    (`model/use-open-product.ts`); closing it forgets the id, so **Load more** never reopens it.
  - Never render `imageUrl`: the seller's raw link (PROD-07). Every `<img>` uses `image.*`.
