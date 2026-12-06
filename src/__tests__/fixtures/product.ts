// Product fixtures, shaped like `GET /products` in the API's OpenAPI document
// captured at F0.6 (the captured account had no products). Types only, so
// this file loads no app code.
import type {
	Category,
	Product,
	ProductEnrichment,
	ProductImage,
} from '@/entities/product';

import { fakeUuid, FIXTURE_TIMES, FIXTURE_USER_ID } from './ids';

// Made-up signed links: a fake bucket and signature, never a captured one.
const signedImageUrl = (productId: string, size: string) =>
	`https://example-bucket.s3.eu-central-1.amazonaws.com/images/${productId}/${size}.webp` +
	'?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=3600&X-Amz-Signature=0000test';

/**
 * A product image in `status`: `READY` with three signed WebP links,
 * `FAILED` with the owner's reason, or `PENDING`.
 *
 * @param productId - Used in the `READY` links, so each product's differ.
 */
export function productImage(
	status: ProductImage['status'] = 'READY',
	productId: string = fakeUuid(),
): ProductImage {
	switch (status) {
		case 'READY':
			return {
				status,
				thumb: signedImageUrl(productId, 'thumb'),
				medium: signedImageUrl(productId, 'medium'),
				large: signedImageUrl(productId, 'large'),
			};
		case 'FAILED':
			return { status, error: 'The server answered 404' };
		default:
			return { status };
	}
}

/**
 * An AI enrichment in `status`: `READY` with a category and tags, `FAILED`
 * with the owner's reason, or `PENDING`.
 */
export function productEnrichment(
	status: ProductEnrichment['status'] = 'READY',
	category: Category = 'footwear',
): ProductEnrichment {
	switch (status) {
		case 'READY':
			return { status, category, tags: ['running', 'lightweight'] };
		case 'FAILED':
			return { status, error: 'The model gave no usable answer' };
		default:
			return { status };
	}
}

/**
 * A product as `GET /products` answers it: imaged and enriched by default.
 * Give `imageUrl: null` and `image` follows it to `null`, as the API keeps
 * them (`image` is `null` exactly when `imageUrl` is).
 *
 * @param fixture - Any field to set; set fields win.
 */
export function product(fixture: Partial<Product> = {}): Product {
	const id = fixture.id ?? fakeUuid();
	const imageUrl =
		fixture.imageUrl === undefined
			? 'https://cdn.example.com/catalog/trail-runner.jpg'
			: fixture.imageUrl;

	return {
		id,
		userId: FIXTURE_USER_ID,
		sku: 'SKU-001',
		name: 'Trail Runner 2',
		description: 'A light shoe for rough paths.',
		priceCents: 8999,
		currency: 'EUR',
		imageUrl,
		image: imageUrl === null ? null : productImage('READY', id),
		enrichment: productEnrichment('READY'),
		createdAt: FIXTURE_TIMES.created,
		updatedAt: FIXTURE_TIMES.finished,
		...fixture,
	};
}
