import { describe, expect, it } from 'vitest';

import { BADGE_TONES } from '@/shared/ui';

import { PRODUCT_CATEGORIES } from '../model/category';
import {
	CATEGORY_LABELS,
	ENRICHMENT_STATE_TONES,
	ENRICHMENT_STATES,
	PRODUCT_IMAGE_STATE_LABELS,
	PRODUCT_IMAGE_STATE_TONES,
	PRODUCT_IMAGE_STATES,
} from './product-labels';

describe('product labels — PROD-06, X-FMT-02', () => {
	it('WHEN the 12 categories are labelled THEN each has its own name, in one map', () => {
		const labels = PRODUCT_CATEGORIES.map(
			(category) => CATEGORY_LABELS[category],
		);

		expect(PRODUCT_CATEGORIES).toHaveLength(12);
		expect(labels).toStrictEqual([
			'Apparel',
			'Footwear',
			'Accessories',
			'Beauty',
			'Home',
			'Kitchen',
			'Electronics',
			'Toys',
			'Sports',
			'Books',
			'Food',
			'Other',
		]);
		expect(Object.keys(CATEGORY_LABELS)).toHaveLength(12);
	});

	it('WHEN any image state is shown THEN it has a label and one of the badge tones', () => {
		for (const state of PRODUCT_IMAGE_STATES) {
			expect(PRODUCT_IMAGE_STATE_LABELS[state]).not.toBe('');
			expect(BADGE_TONES).toContain(PRODUCT_IMAGE_STATE_TONES[state]);
		}
	});

	it('WHEN any enrichment state is shown THEN its tone is one of the badge tones', () => {
		for (const state of ENRICHMENT_STATES) {
			expect(BADGE_TONES).toContain(ENRICHMENT_STATE_TONES[state]);
		}
	});
});
