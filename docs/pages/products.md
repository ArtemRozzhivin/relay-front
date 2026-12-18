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
failed. A product's dialog adds what the AI read and wrote about it: its attributes, a search
listing, and a description where the product has none, to copy into the store.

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
- **Next:** search the catalogue, or open a product.
- **Blocked when:** —

### Search the catalogue

- **Starts from:** the search above the list, labelled "Search by SKU or name".
- **Goal:** find products anywhere in the catalogue, loaded or not.
- **Steps:** type part of a SKU or a name. Upper and lower case don't matter, nor spaces before or
  after the text; `%` and `_` are plain characters. The field takes up to 100 characters.
- **Result:** once typing pauses for a moment, or at once on Enter, Relay is asked for the products
  that match, sorted by SKU, 100 at a time. Until they come, the products shown stay, dimmed, and
  the count under the search is empty. Then they replace the list, and the count says how many
  match in the whole catalogue ("12 match", "1 matches"). **Load more** brings the next matches. A
  search asked within the last minute shows at once. When keyboard focus was on a product the
  matches don't include, it moves to the nearest control left: the nearest product still shown,
  or the search field. The search is kept in the address, so a reload or a shared link opens the same
  search; following a link or going Back while a search is still being typed drops what was typed.
- **Next:** open a product, change the search, or empty it to see the whole catalogue again.
- **Blocked when:** —

### Clear a search that finds nothing

- **Starts from:** the "No product matches “{text}”" message.
- **Goal:** get back to the whole catalogue.
- **Steps:** press **Clear search**, or empty the field.
- **Result:** the search empties and the whole catalogue shows again, with its count; **Clear
  search** puts keyboard focus back in the field.
- **Next:** browse or search again.
- **Blocked when:** —

### Open a product

- **Starts from:** a row of the list.
- **Goal:** see one product in full.
- **Steps:** click the product's name, or anywhere else on its row, a status included. The name is
  the row's only stop for the keyboard. A Ctrl-, Cmd- or Shift-click opens the dialog too: a
  product has no page to open in a new tab.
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
- **Steps:** press **Copy description** beside a description the AI wrote, or the copy button
  beside the search listing's title or description.
- **Result:** the text, exactly as shown, is copied, and screen readers hear "Copied". When the
  browser refuses the clipboard, the text is selected instead, with "Couldn't copy. The text is
  selected: copy it by hand." read out.
- **Next:** paste it into the store. Nothing is saved to the product in Relay.
- **Blocked when:** the product isn't enriched yet, or its enrichment failed: there is nothing to
  copy.

### Import the first catalogue

- **Starts from:** the "No products yet" message, shown when the account has no products.
- **Goal:** fill the catalogue.
- **Steps:** press **Import your first CSV**.
- **Result:** New import opens.
- **Next:** once an import saves them, the products appear here.
- **Blocked when:** —

## What's on the page

The title "Products", with "Your catalogue by SKU, with the category, tags and image each product
has so far.", and **New import** on the right. Under it, one panel: the search at its top, with how
many products the catalogue holds ("1,240 products") or, during a search, how many match ("12
match"), then the list of products: each row shows the thumbnail, the SKU, the name, the price, the
category with its tags, and the image's status. **Load more** sits at the foot of the panel while
more products remain. Under all of them, when a
loaded product's image or category failed, or is waiting, a short note explains when Relay tries it
again (below): it comes and goes as the products change, so it sits where it can't move the rows.
An account with no products sees no search.

While the page is open, the list, a searched one included, reloads by itself after an import, an
image batch or an AI batch finishes successfully, and so does its count. It waits a second for each
100 products the list on screen has loaded first: a second with the first 100, up to 50 seconds
with all 5 000. A search counts only its own matches loaded, not the lists shown before it. Batches
that finish during that wait share its reload, so it never reloads more often than that.
Thumbnails already on screen don't reload when the list does.

A product with no description of its own, for which the AI wrote one, shows a small "AI
description" under its name, so the seller sees which products have a description to copy. The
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

Beside the image: the SKU, the price, the AI enrichment (its category and tags, "Not enriched yet",
or "Couldn't enrich"), the image's status, and the description. A failure reason is written out
under its status in full, however long, and wraps. What the AI wrote wraps too, even a long link or
code with no spaces, so it never widens the dialog.

The description shows in one of three ways:

- the product's own description, as imported;
- with none, the description the AI wrote, under "Written by AI · not saved to your store" and a
  **Copy description** button. Relay never saves it as the product's description;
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

| Name              | Type   | Required    | Rules / meaning                                                                                                                                                                                                                       |
| ----------------- | ------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Search            | Filter | Optional    | Part of a SKU or a name, in any case, up to 100 characters, searched across the whole catalogue; not the category or the tags. Empty by default; kept in the address. Hidden only when the account has no products                    |
| Count             | Text   | Conditional | Under the search: the catalogue's size ("1,240 products"), or during a search how many match ("12 match", "1 matches", "None match"). Read out to screen readers as it changes                                                        |
| Image             | Column | Always      | The thumbnail, in a small square. A placeholder when there is no image yet; a broken-image placeholder when the image failed, whose reason shows when hovered. The seller's own image link is never shown                             |
| SKU               | Column | Always      | The product's SKU, as imported. The list is sorted by it                                                                                                                                                                              |
| Name              | Column | Always      | The product's name; opens its dialog                                                                                                                                                                                                  |
| Price             | Column | Always      | The price in the product's currency ("€89.99")                                                                                                                                                                                        |
| Category and tags | Column | Always      | The category (one of Apparel, Footwear, Accessories, Beauty, Home, Kitchen, Electronics, Toys, Sports, Books, Food, Other) and up to 5 tags, once AI enrichment is done · "Not enriched yet" · "Couldn't enrich", with the reason why |
| Image status      | Column | Always      | Ready · "No image" (the product has no image link) · Processing · Not processed · "Image failed", with its reason                                                                                                                     |
| Processing        | Status | Conditional | A waiting image while the account's newest import is running, or while a batch of its images or categories, retried after it finished, still waits or runs                                                                            |
| Not processed     | Status | Conditional | A waiting image at any other time                                                                                                                                                                                                     |
| AI description    | Marker | Conditional | Under the name, when the product has no description of its own and the AI wrote one; absent when it has its own, or neither                                                                                                           |
| Description       | Dialog | Always      | The product's own description · with none, the AI's, under "Written by AI · not saved to your store", with **Copy description** · "No description."                                                                                   |
| Attributes        | Dialog | Conditional | Once enriched: the attributes the AI found, each labelled (Brand, Color, Material, Size, Gender, Age group); with none, "No attributes in the text or photo"                                                                          |
| Search listing    | Dialog | Conditional | Once enriched: the search title (at most 60 characters) over the search description (at most 160), each with its length and a copy button                                                                                             |

In the list, a reason shows when the status is hovered, and screen readers read it with the status
("Image failed: {reason}"); a tap on the status opens the dialog, which writes the reason out.

## States & messages

| State         | When                                            | What the user sees                                                                                                                                                                                                                                                  |
| ------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading       | the page opens                                  | placeholder rows in the shape of the list, under the search; screen readers hear "Loading products…"                                                                                                                                                                |
| Searching     | a search changes                                | the products shown stay, dimmed and marked busy, and the count under the search is empty until the matches come; screen readers hear "Loading products…". After a search that found nothing or failed, placeholder rows instead                                     |
| Loading more  | **Load more** is pressed                        | a spinner in the button, which can't be pressed again until the products arrive                                                                                                                                                                                     |
| Refreshing    | an import changes them, so they are asked again | **Load more** shows a spinner; a press meanwhile loads more products as soon as the list is in                                                                                                                                                                      |
| Empty         | the account has no products                     | "No products yet" — "Products show up here, by SKU, once an import saves them." and the **Import your first CSV** button                                                                                                                                            |
| Empty         | no product matches the search                   | "No product matches “{text}”" — "The search looks at SKUs and names, not categories or tags." and the **Clear search** button                                                                                                                                       |
| Error         | Relay answers with an unexpected error          | "Something went wrong. Please try again.", then "Reference: {reference}" with a copy button, and **Retry**                                                                                                                                                          |
| Error         | too many requests                               | "Too many requests — try again in {N} s." ("… in {M} min." for 2 minutes or more), counting down, the reference, and **Retry**, which can't be pressed until the wait ends; then, or when no wait is given, "Too many requests — try again shortly." with **Retry** |
| Error         | Relay is unavailable                            | "Can't reach Relay. Check your connection.", the reference, and **Retry**                                                                                                                                                                                           |
| Error         | Relay doesn't answer at all                     | "Can't reach Relay. Check your connection." and **Retry**, with no reference                                                                                                                                                                                        |
| Error         | loading more products, or reloading them, fails | the products already shown stay; the error, its reference and **Retry** show under them; after too many requests, **Load more** can't be pressed until the wait ends, then screen readers hear "You can try again now."                                             |
| Image expired | an image link runs out while the page is open   | the image turns into a placeholder and the list reloads, at most once a minute; the image shows again once it has                                                                                                                                                   |
| Link expiring | the dialog is open as its links near the hour   | **Open the large image** hides, and the list reloads; the link comes back with the reloaded list                                                                                                                                                                    |
| Copied        | a copy button in the dialog is pressed          | screen readers hear "Copied"; when the browser refuses the clipboard, the text is selected and screen readers hear "Couldn't copy. The text is selected: copy it by hand."                                                                                          |
| No attributes | the AI found none of the six attributes         | "No attributes in the text or photo" in the dialog                                                                                                                                                                                                                  |

**Retry** loads the list again. The table is announced to screen readers as "Products".

## Known limitations

- The search looks at the SKU and the name only: a product can't be found by its category or a tag,
  and Relay has no filter by category, tag or status.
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
  by category, attribute or status, and there is no export of what the AI wrote.
- The page can't say which AI model answered: Relay doesn't tell.
- Products enriched before Relay's richer enrichment (17 December 2026) read "Not enriched yet"
  until their next import: Relay asks the AI again for their attributes and search listing.

## For developers

- **Code:** `src/_pages/products` — `ui/products.tsx` composes the page's own table
  (`products-table.tsx`, `product-row.tsx`), search (`products-search.tsx`), empty states,
  `StatusExplainer` and `ProductDetailsModal` (the shared `Modal`, its facts in one column of `FactList`) from the product
  entity's pieces: `ProductThumbnail` (`size="medium"` in the dialog), `ImageStatus`,
  `EnrichmentStatus` (READY renders the category and tags, so they share one column), `PriceLabel`.
  The statuses render through `StatusBadge` (`@/shared/ui`), as the job status does:
  `reasonAs="text"` in the dialog; the list's default `"tooltip"` is a badge that isn't a control,
  with the reason in visually hidden text and a hover tooltip, so a status never holds focus that a
  refetch could drop. The row thumbnail's `alt` is empty (the name is in the same row); the dialog's
  is the product's name. A row click goes through `rowActivation` (`@/shared/ui`), the jobs table's
  rule: clicks on the name button or that end a text selection are left alone. Route file
  `app/(dashboard)/products/page.tsx`.
- **Data:** `useProducts({ limit: 100, q })` (`src/entities/product`) → the `getProducts` infinite
  query, `GET /products?limit=100&q=…&cursor=…`, providing `{Product,'LIST'}`, and `total` from
  the newest page. Nothing is written. Each search is its own cache entry, so its cursors never
  cross into another search and **Load more** keeps `q`. Relay refuses an empty or blank `q`, or
  one over 100 characters (`400`), and NUL (`400` too), so `toProductSearch` (product entity)
  drops control characters (`\p{Cc}`) and, through `withoutHiddenCharacters` (`@/shared/lib`),
  bidi, tag and zero-width ones, then trims it, cuts it to 100 characters and drops a blank
  result. A crafted `?q=` link can't make the no-match message show text a reader can't see or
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
- **While a search loads:** `useProducts` keeps the previous search's rows (`isReplacing`, the
  named exception in `docs/PATTERNS.md`), and the page dims them, marks them `aria-busy` and renders
  a `LoadingAnnouncer` outside them; the count line keeps its height (`min-h-5`). Not `inert`: it
  would drop the focus it is there to keep. Each `ProductRow` and the search form carry
  `useFocusRescue`, so a row a search or refetch removes, or the field an empty account loses,
  leaves focus by a control or the region around it rather than on the body.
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
  Every `getProducts` entry provides that tag whatever its `q`, so the list on screen, searched or
  not, refetches every loaded page with its own `q`. That tag's window is one second per loaded page
  of the product lists on screen, and at least one second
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
- **Spec:** none; the page writes nothing.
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
