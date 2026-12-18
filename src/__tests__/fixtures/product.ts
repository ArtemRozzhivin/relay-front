import type {
	Category,
	Product,
	ProductAttributes,
	ProductEnrichment,
	ProductImage,
	ReadyProductEnrichment,
} from '@/entities/product';

import { fakeUuid, FIXTURE_TIMES, FIXTURE_USER_ID } from './ids';

const signedImageUrl = (productId: string, size: string) =>
	`https://example-bucket.s3.eu-central-1.amazonaws.com/images/${productId}/${size}.webp` +
	'?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=3600&X-Amz-Signature=0000test';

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

export function noAttributes(): ProductAttributes {
	return {
		brand: null,
		color: null,
		material: null,
		size: null,
		gender: null,
		ageGroup: null,
	};
}

export function readyEnrichment(
	overrides: Partial<ReadyProductEnrichment> = {},
): ReadyProductEnrichment {
	return {
		status: 'READY',
		category: 'footwear',
		tags: ['running', 'lightweight'],
		attributes: {
			...noAttributes(),
			color: 'black',
			material: 'mesh',
			gender: 'unisex',
			ageGroup: 'adult',
		},
		seo: {
			title: 'Trail Runner 2 | Lightweight Trail Running Shoe',
			description:
				'A light black mesh trail shoe for rough paths, with a grippy sole and a snug, breathable fit.',
		},
		generatedDescription: null,
		...overrides,
	};
}

export function productEnrichment(
	status: ProductEnrichment['status'] = 'READY',
	category: Category = 'footwear',
): ProductEnrichment {
	switch (status) {
		case 'READY':
			return readyEnrichment({ category });
		case 'FAILED':
			return { status, error: 'The model gave no usable answer' };
		default:
			return { status };
	}
}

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
