import { describe, expect, it } from 'vitest';

import { BADGE_TONES } from '@/shared/ui';

import { PRODUCT_CATEGORIES } from '../model/category';
import { PRODUCT_AGE_GROUPS, PRODUCT_GENDERS } from '../model/product';
import {
	AGE_GROUP_LABELS,
	CATEGORY_LABELS,
	ENRICHMENT_STATE_TONES,
	ENRICHMENT_STATES,
	GENDER_LABELS,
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

	it('WHEN each gender is labelled THEN by sex, a wording that holds at any age', () => {
		expect(
			PRODUCT_GENDERS.map((gender) => GENDER_LABELS[gender]),
		).toStrictEqual(['Male', 'Female', 'Unisex']);
		expect(Object.keys(GENDER_LABELS)).toHaveLength(PRODUCT_GENDERS.length);
	});

	it('WHEN each age group is labelled THEN it has its own name', () => {
		expect(
			PRODUCT_AGE_GROUPS.map((ageGroup) => AGE_GROUP_LABELS[ageGroup]),
		).toStrictEqual(['Adults', 'Kids', 'Toddlers', 'Infants', 'Newborns']);
		expect(Object.keys(AGE_GROUP_LABELS)).toHaveLength(
			PRODUCT_AGE_GROUPS.length,
		);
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
