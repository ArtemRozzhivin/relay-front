import { describe, expect, it } from 'vitest';

import type {
	Product,
	ProductImage,
	ReadyProductImage,
} from '../model/product';
import { productImageView } from './product-image-view';

const SELLER_LINK = 'https://seller.example.com/images/mug.png';
const READY: ReadyProductImage = {
	status: 'READY',
	thumb:
		'https://bucket.s3.eu-central-1.amazonaws.com/products/u/p/thumb.webp?X-Amz-Signature=t',
	medium:
		'https://bucket.s3.eu-central-1.amazonaws.com/products/u/p/medium.webp?X-Amz-Signature=m',
	large:
		'https://bucket.s3.eu-central-1.amazonaws.com/products/u/p/large.webp?X-Amz-Signature=l',
};

function product(image: ProductImage | null): Product {
	return {
		id: '5b1e0c55-8a4f-4f0e-9c1a-2d3e4f5a6b7c',
		userId: '0f6b9a2e-6c1d-4e8f-9a0b-1c2d3e4f5a6b',
		sku: 'MUG-001',
		name: 'Stoneware mug',
		description: null,
		priceCents: 1999,
		currency: 'USD',
		imageUrl: image === null ? null : SELLER_LINK,
		image,
		enrichment: { status: 'PENDING' },
		createdAt: '2026-12-01T10:00:00.000Z',
		updatedAt: '2026-12-01T10:00:00.000Z',
	};
}

describe('productImageView — PROD-04, PROD-07', () => {
	it('WHEN the product has no image link THEN "No image link"', () => {
		expect(productImageView(product(null), { processing: true })).toStrictEqual(
			{
				state: 'none',
				label: 'No image link',
				tone: 'neutral',
				reason: null,
			},
		);
	});

	it('WHEN the image is PENDING while the products are being processed THEN "Processing"', () => {
		const view = productImageView(product({ status: 'PENDING' }), {
			processing: true,
		});

		expect(view.state).toBe('processing');
		expect(view.label).toBe('Processing');
		expect(view.tone).toBe('running');
	});

	it('WHEN the image is PENDING and nothing is being processed THEN "Not processed"', () => {
		const view = productImageView(product({ status: 'PENDING' }), {
			processing: false,
		});

		expect(view.state).toBe('not-processed');
		expect(view.label).toBe('Not processed');
		expect(view.tone).toBe('waiting');
	});

	it.each([true, false])(
		'WHEN the image is READY (processing: %s) THEN "Ready", and never imageUrl',
		(processing) => {
			const view = productImageView(product(READY), { processing });

			expect(view).toStrictEqual({
				state: 'ready',
				label: 'Ready',
				tone: 'done',
				reason: null,
			});
			expect(JSON.stringify(view)).not.toContain(SELLER_LINK);
		},
	);

	it('WHEN the image FAILED THEN "Image failed" with the API’s error as its reason', () => {
		const view = productImageView(
			product({ status: 'FAILED', error: 'The server answered 404' }),
			{ processing: false },
		);

		expect(view).toStrictEqual({
			state: 'failed',
			label: 'Image failed',
			tone: 'failed',
			reason: 'The server answered 404',
		});
	});

	it('WHEN the image FAILED without an error THEN the reason is null', () => {
		const view = productImageView(product({ status: 'FAILED', error: null }), {
			processing: true,
		});

		expect(view.state).toBe('failed');
		expect(view.reason).toBeNull();
	});

	it.each<[string, ProductImage | null]>([
		['none', null],
		['PENDING', { status: 'PENDING' }],
		['FAILED', { status: 'FAILED', error: 'Timed out' }],
	])(
		'WHEN the image is %s and the seller gave a link THEN the view never mentions it',
		(_, image) => {
			const withLink = { ...product(image), imageUrl: SELLER_LINK };

			expect(
				JSON.stringify(productImageView(withLink, { processing: false })),
			).not.toContain(SELLER_LINK);
		},
	);

	it('WHEN the API sends an image status this build doesn’t know THEN it is shown as it is', () => {
		const view = productImageView(
			{ image: { status: 'QUARANTINED' } as unknown as ProductImage },
			{ processing: false },
		);

		expect(view).toStrictEqual({
			state: 'unknown',
			label: 'QUARANTINED',
			tone: 'neutral',
			reason: null,
		});
	});
});
