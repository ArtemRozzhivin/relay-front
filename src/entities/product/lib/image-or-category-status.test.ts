import { describe, expect, it } from 'vitest';

import { product, productEnrichment, productImage } from '@/__tests__/fixtures';

import {
	hasFailedImageOrCategory,
	hasPendingImageOrCategory,
} from './image-or-category-status';

describe('image or category status', () => {
	it.each([
		['the image failed', product({ image: productImage('FAILED') }), true],
		[
			'the category failed',
			product({ enrichment: productEnrichment('FAILED') }),
			true,
		],
		['both are ready', product(), false],
		['there is no image', product({ imageUrl: null }), false],
	])('WHEN %s THEN failed is %s', (_, given, failed) => {
		expect(hasFailedImageOrCategory(given)).toBe(failed);
	});

	it.each([
		['the image waits', product({ image: productImage('PENDING') }), true],
		[
			'the category waits',
			product({ enrichment: productEnrichment('PENDING') }),
			true,
		],
		['both are ready', product(), false],
		['the image failed', product({ image: productImage('FAILED') }), false],
	])('WHEN %s THEN pending is %s', (_, given, pending) => {
		expect(hasPendingImageOrCategory(given)).toBe(pending);
	});
});
