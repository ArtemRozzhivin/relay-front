# Relay — richer AI enrichment: the integration task

Written 2026-12-17, against the API on `dev` and `main`. The API side is done: an enriched product
now has attributes, a title and description for search results, and a description the model wrote
when the product has none. The model also looks at the product's photo. This file is the task:
what to build in the dashboard, in what order, and how to check it. The product shape is in
[api.md §6](api.md#6-products), changed by the 2026-12-17 entries in
[api.md §11](api.md#11-changed-since-this-guide-was-written). Where this file and api.md disagree,
api.md wins: tell the user.

[screens.md](screens.md)'s **Products** and **Pipeline** sections are older than this change. Where
they disagree with this file, this file is current.

---

## 1. What the API offers now

### A READY enrichment

`GET /products` answers the same `Product`. Only `enrichment`, when `READY`, has more fields:

```ts
type Gender = 'male' | 'female' | 'unisex';
type AgeGroup = 'adult' | 'kids' | 'toddler' | 'infant' | 'newborn';

type ReadyProductEnrichment = {
	status: 'READY';
	category: Category;
	tags: string[]; // 0–5, each ≤ 30 chars
	attributes: {
		brand: string | null; // ≤ 50 chars
		color: string | null; // ≤ 40, as a shopper says it: 'black', 'navy/white'
		material: string | null; // ≤ 60
		size: string | null; // ≤ 30, as the product's text writes it: '42', 'M', '500 ml'
		gender: Gender | null;
		ageGroup: AgeGroup | null;
	};
	seo: { title: string; description: string }; // ≤ 60 and ≤ 160 chars; always both
	generatedDescription: string | null; // ≤ 1 000 chars
};
```

`PENDING` and `FAILED` are unchanged. `gender` and `ageGroup` use Google Shopping's values.

### How each field is made

- **Attributes are facts, never guesses.** Each comes from the product's name, description or
  photo. Where none of them shows it, the field is `null`. So `null` is common and normal: a mug
  has no gender and usually no brand. Never show "Unknown" for a `null`; leave it out.
- **The photo counts.** The model sees the product's `medium` image beside its text. A color that
  only the photo shows can appear in `color` and in the text it writes.
- **`seo`** is a title and a description for a search result. A READY product always has both.
- **`generatedDescription`** is written only when the product's own `description` is `null`. It
  never replaces the seller's description, and the API doesn't save it as the description. It is
  also `null` when the name and photo say too little: for a product named just `Mug`, the model
  writes nothing rather than invent.
- **Everything the model writes is plain text.** The API refuses an answer that adds a link, an
  email, a phone number or `<`/`>` the product's own text doesn't have, for example one copied off a
  label in the photo. Still render all of it as text: no HTML, and don't turn links into anchors.

### When it is `PENDING`

`PENDING` means there is no answer yet for what the product has **now**. A READY product goes back
to `PENDING` when:

- a re-import changes its name or description;
- its image is made or replaced, so the model hasn't seen the new photo yet;
- it was enriched before this change reached the server. The new instructions ask for more, so
  every older product reads `PENDING` until its next pipeline or `ai.enrich` job.

In a running pipeline, a product with an image stays `PENDING` until its image batch finishes (see
below).

### New failure reasons

A `FAILED` enrichment keeps `error` as a sentence. Show it as it is; don't parse it. New examples:

- `seoDescription: holds a link, "deals.example", that the product's text does not give; never copy text printed in a photo`
- `seoTitle: Too big: expected string to have <=60 characters`
- `The model declined to answer (…)`. The model may refuse a photo. The API then asks once more
  without photos, so this is rare.

### A pipeline makes photos first

This changes the pipeline screen, and the dashboard's current logic gets it wrong (task E5).

- The import sends a product **with** an image link to an image batch only. It goes to an
  `ai.enrich` batch only after that image batch finishes, so the model sees the photo.
- A product **without** an image link goes straight to an `ai.enrich` batch, as before.
- So `ai.enrich` batches keep appearing while image batches run. `jobs["ai.enrich"]` in
  `GET /pipelines/:id` grows: it can be absent at first, and can read "all done" before the next
  image batch adds more.
- **The rule:** enrichment isn't finished while any `image.process` job of the pipeline is
  `QUEUED` or `RUNNING`. The rule is exact: an image batch writes its `ai.enrich` batches before it
  reads `SUCCEEDED`.
- An image batch that is dead-lettered or cancelled hands nothing on. Its products aren't enriched
  by this pipeline, and the pipeline ends `COMPLETED_WITH_ERRORS`. A retry of that batch hands
  nothing on either. Those products are enriched by their next pipeline or `ai.enrich` job.

### What the API doesn't offer

Don't change the API to get these. Build around them as said, and list them for the user.

- **No editing.** No route changes a product or its enrichment. The seller can't "accept"
  `generatedDescription` into the store from the dashboard: offer **Copy** instead.
- **No re-asking a READY product.** `POST /jobs` with `ai.enrich` and up to 20 skus asks again
  only about `PENDING` or `FAILED` products. A READY one counts as `alreadyReady`.
- **No filter by category, attribute or status.** `GET /products?q=` searches the sku and name
  only (api.md §11, 2026-12-15).
- **The enriched fields export only as a file.** `GET /products/export` (api.md §11, 2026-12-21)
  has a column for each, filled for a READY enrichment only; Relay still can't write them to a store.
- **No way to tell which model answered.** The deployed server runs Claude Haiku 5.5. Locally it is
  whatever `../relay-api/.env` says, possibly the built-in fake (§2).

---

## 2. Run it locally

After pulling the API's `dev`: `npx prisma migrate deploy` in `../relay-api`, then restart the API
and the worker. Then run `npm run contract:update` here, with that API on `localhost:3000`, to
refresh `src/shared/api/msw/relay-openapi.json`.

Ask the user which model their local worker uses (`LLM_PROVIDER` in `../relay-api/.env`). Never ask
for the key itself.

- **`fake`** costs nothing and answers the same shape:
  - `brand` is the name's first word, lower-cased, when the name has two or more words;
  - `color`, `material` and `size` come from short word lists (`red`, `cotton`, `M`…);
  - `gender` comes from `men's`, `women's` or `unisex` in the name, and `ageGroup` from `kids`;
  - `seo.title` is `<name> | <category>`;
  - `generatedDescription` is written only when `description` is empty and the name has two or
    more words;
  - a product whose photo was shown gets the tag `pictured`.
- **`claude`** is the real model, billed to the user's key: about $0.0002 a product on Haiku. Use it
  to see real answers once the fake has covered the states.

To make every state on purpose with the fake, the user sets `FAKE_LLM_DIRECTIVES=true` in
`../relay-api/.env` and restarts the worker. A product name containing one of these gets that
result:

| In the name            | What the product ends as                                                |
| ---------------------- | ----------------------------------------------------------------------- |
| `[llm:injected]`       | `FAILED`: `seoDescription: holds a link, "deals.example", …`            |
| `[llm:overlong]`       | `FAILED`: an SEO title one character too long                           |
| `[llm:off-taxonomy]`   | `FAILED`: `category: "gadgets" is not one of the categories`            |
| `[llm:declines-photo]` | `READY`: the model refused the photo, then answered from the text alone |
| `[llm:slow]`           | `READY` after 3 s, so you can watch `PENDING` on the pipeline screen    |

A CSV that covers the screen:

- a product with a description and one without (with a two-word name);
- one named just `Mug` with no description, so `generatedDescription` is `null`;
- one with `men's` in the name, and one with `kids`;
- products with an `imageUrl`, to see photos first in the pipeline. The link must be a public
  `https` address: the worker refuses `localhost` and private addresses.

---

## 3. The tasks, in order

### Task E1 — the data

- In `entities/product`, extend `ReadyProductEnrichment` with `attributes`, `seo` and
  `generatedDescription`, and add `Gender` and `AgeGroup`.
- Add display labels in one config map, beside the category labels:
  - gender: `male` → "Men", `female` → "Women", `unisex` → "Unisex";
  - age group: `adult` → "Adults", `kids` → "Kids", `toddler` → "Toddlers", `infant` →
    "Infants", `newborn` → "Newborns".
- Update the product fixture in `src/__tests__/fixtures/product.ts` and the tests that build a
  READY enrichment.

### Task E2 — the details modal

`product-details-modal.tsx` gets three new parts, shown only when the enrichment is `READY`:

- **Attributes:** only the non-`null` ones, labelled (Brand, Color, Material, Size, For, Age). If
  all six are `null`, one quiet line: "No attributes in the text or photo".
- **Search listing:** a preview of a search result, with the title on the first line and the
  description under it. Show the length against the limit ("54 / 60", "131 / 160"). Each line gets
  a Copy button.
- **Description:**
  - the product has its own `description`: show it, as now;
  - it has none, and `generatedDescription` isn't `null`: show the generated text, marked "Written
    by AI · not saved to your store", with a Copy button;
  - it has neither: "No description", as now.

The category fact stays as it is. On `PENDING` or `FAILED`, the three parts are absent and
`EnrichmentStatus` explains why, as now.

### Task E3 — the products list

- Keep the row light: the category badge and tags stay.
- Add one small marker where the product has no description but has a generated one, such as
  "AI description". It tells the seller which products have something to copy.
- Don't add attribute columns: most are `null` for most products.

### Task E4 — the status copy

- `status-explainer.tsx` and the `PENDING` labels: add that a product goes back to `PENDING` when
  its photo is made or replaced, and that a pipeline enriches a product with an image after the
  image is made. "Not enriched yet" can stay the label.
- `FAILED` shows `error` as it is (§1). The `[llm:injected]` and `[llm:overlong]` messages are long:
  make sure they wrap in the modal and are truncated with a tooltip in the row.

### Task E5 — the pipeline screen

`widgets/pipeline-stages/lib/derive-pipeline-stages.ts` assumes "Relay creates all of a pipeline's
batches at once". That is no longer true (§1, "A pipeline makes photos first"), and it causes two
bugs:

1. **"Nothing to do" too early.** When every product has an image, the import writes only image
   batches. `ai.enrich` is absent while they run, and `absentBatchState` calls that
   `nothing-to-do`. It should be **waiting**, with copy like "Waiting for images. Products with a
   photo are enriched once it is made."
2. **"Done" too early, and a percent that goes back.** The text-only products' batches can all
   finish while image batches still run. The stage reads `done` at 100 %, then more batches appear
   and it drops back. While any `image.process` job is `QUEUED` or `RUNNING`:
   - the enrichment stage is **running**, not `done`;
   - its detail is a running count ("4 batches done so far");
   - it shows no percent, because the total isn't known yet.

Once no image batch is `QUEUED` or `RUNNING`, or the pipeline is final, today's logic is right.

- Optional: when the image stage has failed or cancelled batches, add to the enrichment detail
  "Products from a failed image batch weren't enriched". Their products are the reason the pipeline
  ends `COMPLETED_WITH_ERRORS`.
- Fix the comment, and add tests to `derive-pipeline-stages.test.ts` for both cases: images
  running with `ai.enrich` absent, and images running with every present `ai.enrich` batch
  `SUCCEEDED`.

### Task E6 — search and total on the products list (from 2026-12-15)

This is on the same screen, and was missing from this guide. `GET /products` takes `q` and answers
`total` (api.md §11, 2026-12-15):

- Replace the client-side filter of loaded rows (`filter-products.ts`) with `?q=`. Debounce typing,
  and keep `q` on every "Load more".
- Show `total` ("1 240 products", or "12 match").
- Remove the "filtering the loaded products" note.

---

## 4. Done when

- [ ] A READY product's modal shows its attributes (only those not `null`), the search listing with
      lengths and Copy buttons, and the right one of the three description states.
- [ ] `Mug` with no description shows "No description", and no AI description marker in the list.
- [ ] Nothing the model wrote is rendered as HTML or as a link.
- [ ] A pipeline where every product has an image shows enrichment **waiting**, never "Nothing to
      do", while its image batches run. Enrichment never reads `done` while an image batch is
      `QUEUED` or `RUNNING`.
- [ ] A pipeline with an image batch that is cancelled ends `COMPLETED_WITH_ERRORS`, and the screen
      doesn't say its products were enriched.
- [ ] `[llm:injected]`, `[llm:overlong]` and `[llm:off-taxonomy]` show as `FAILED` with their
      reasons, wrapped in the modal.
- [x] The products list searches with `?q=`, shows `total`, and keeps `q` on "Load more".
- [ ] `relay-openapi.json` is refreshed, and the unit tests pass.
