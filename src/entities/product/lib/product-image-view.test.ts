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

// The whole product, `imageUrl` included, so a test would see the view reach for it.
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
	it('WHEN the product has no image THEN "No image" and nothing to render', () => {
		expect(
			productImageView(product(null), { pipelineRunning: true }),
		).toStrictEqual({
			state: 'none',
			label: 'No image',
			tone: 'neutral',
			src: null,
			reason: null,
		});
	});

	it('WHEN the image is PENDING while a pipeline runs THEN "Processing"', () => {
		const view = productImageView(product({ status: 'PENDING' }), {
			pipelineRunning: true,
		});

		expect(view.state).toBe('processing');
		expect(view.label).toBe('Processing');
		expect(view.tone).toBe('running');
		expect(view.src).toBeNull();
	});

	it('WHEN the image is PENDING and no pipeline runs THEN "Not processed"', () => {
		const view = productImageView(product({ status: 'PENDING' }), {
			pipelineRunning: false,
		});

		expect(view.state).toBe('not-processed');
		expect(view.label).toBe('Not processed');
		expect(view.tone).toBe('waiting');
		expect(view.src).toBeNull();
	});

	it.each([true, false])(
		'WHEN the image is READY (pipeline running: %s) THEN the thumbnail, and never imageUrl',
		(pipelineRunning) => {
			const view = productImageView(product(READY), { pipelineRunning });

			expect(view).toStrictEqual({
				state: 'ready',
				label: 'Ready',
				tone: 'done',
				src: READY.thumb,
				reason: null,
			});
			expect(JSON.stringify(view)).not.toContain(SELLER_LINK);
		},
	);

	it('WHEN the image FAILED THEN a placeholder with the API’s error as its reason', () => {
		const view = productImageView(
			product({ status: 'FAILED', error: 'The server answered 404' }),
			{ pipelineRunning: false },
		);

		expect(view).toStrictEqual({
			state: 'failed',
			label: 'Image failed',
			tone: 'failed',
			src: null,
			reason: 'The server answered 404',
		});
	});

	it('WHEN the image FAILED without an error THEN the reason is null', () => {
		const view = productImageView(product({ status: 'FAILED', error: null }), {
			pipelineRunning: true,
		});

		expect(view.state).toBe('failed');
		expect(view.reason).toBeNull();
	});

	it.each<[string, ProductImage | null]>([
		['none', null],
		['PENDING', { status: 'PENDING' }],
		['FAILED', { status: 'FAILED', error: 'Timed out' }],
	])(
		'WHEN the image is %s and the seller gave a link THEN the link is never the src',
		(_, image) => {
			const withLink = { ...product(image), imageUrl: SELLER_LINK };

			expect(
				productImageView(withLink, { pipelineRunning: false }).src,
			).toBeNull();
		},
	);

	it('WHEN the API sends an image status this build doesn’t know THEN it is shown as it is, with nothing to render', () => {
		const view = productImageView(
			{ image: { status: 'QUARANTINED' } as unknown as ProductImage },
			{ pipelineRunning: false },
		);

		expect(view).toStrictEqual({
			state: 'unknown',
			label: 'QUARANTINED',
			tone: 'neutral',
			src: null,
			reason: null,
		});
	});
});
