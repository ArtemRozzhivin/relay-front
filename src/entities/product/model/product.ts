import type { Category } from './category';

// An image's and an enrichment's `status` say where the product stands **for
// its current input**: `PENDING` also means "out of date", after a re-import
// changed the image link, the name or the description
// (`relay-api/src/products/product-state.ts:9-43`). Nothing retries a `FAILED`
// one on its own: the next pipeline or batch that names the product does
// (`docs/relay/domain.md` §5).

export type PendingProductImage = { status: 'PENDING' };

/**
 * Signed S3 links to three WebP sizes, by their longest side: `thumb` 200 px,
 * `medium` 600 px, `large` 1 200 px (`relay-api/src/images/image-output.ts:9-13`).
 * Valid one hour from the `GET` that returned them, and different on every
 * fetch (`relay-api/src/products/products.service.ts:31-33, 338-354`).
 */
export type ReadyProductImage = {
	status: 'READY';
	thumb: string;
	medium: string;
	large: string;
};

/**
 * `error` says why, written for the owner (e.g. "The server answered 404");
 * nullable, as the API's schema has it.
 */
export type FailedProductImage = { status: 'FAILED'; error: string | null };

/** `relay-api/src/products/products.responses.ts:5-21` */
export type ProductImage =
	PendingProductImage | ReadyProductImage | FailedProductImage;

export type PendingProductEnrichment = { status: 'PENDING' };

/**
 * One of the 12 categories and 0–5 tags of at most 30 characters each
 * (`relay-api/src/enrichment/enrichment-reply.ts:10-23`).
 */
export type ReadyProductEnrichment = {
	status: 'READY';
	category: Category;
	tags: string[];
};

/** `error` says why, written for the owner; nullable, as the API's schema has it. */
export type FailedProductEnrichment = {
	status: 'FAILED';
	error: string | null;
};

/** `relay-api/src/products/products.responses.ts:23-35` */
export type ProductEnrichment =
	PendingProductEnrichment | ReadyProductEnrichment | FailedProductEnrichment;

/**
 * One product of the account's catalog, as `GET /products` answers it
 * (`docs/relay/api.md` §6; `relay-api/src/products/products.responses.ts:37-52`,
 * built at `relay-api/src/products/products.service.ts:318-373`). Ids are UUID
 * strings; timestamps ISO-8601 in UTC.
 */
export type Product = {
	id: string;
	userId: string;
	/** The store's own id, unique per account; the list is sorted by it, A→Z. */
	sku: string;
	name: string;
	description: string | null;
	/**
	 * The price × 100 for every currency, JPY included: the import reads two
	 * decimals whatever the currency
	 * (`relay-api/src/jobs/handlers/import-csv/import-csv.row.ts:51-61`). Show
	 * it with `formatPrice`.
	 */
	priceCents: number;
	/** ISO 4217, upper-case. */
	currency: string;
	/**
	 * The seller's original link, as written in the CSV: untrusted. **Never
	 * render it** (PROD-07); show `image` through `productImageView`.
	 */
	imageUrl: string | null;
	/**
	 * `null` exactly when `imageUrl` is `null`
	 * (`relay-api/src/products/products.service.ts:332-334`).
	 */
	image: ProductImage | null;
	enrichment: ProductEnrichment;
	createdAt: string;
	updatedAt: string;
};
