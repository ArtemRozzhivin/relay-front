import { describe, expect, it } from 'vitest';

import {
	AGE_GROUP_LABELS,
	CATEGORY_LABELS,
	GENDER_LABELS,
} from '../config/product-labels';
import { type Category, PRODUCT_CATEGORIES } from '../model/category';
import type { AgeGroup, Gender } from '../model/product';
import { ageGroupLabel, categoryLabel, genderLabel } from './value-label';

describe('categoryLabel', () => {
	it.each(PRODUCT_CATEGORIES)(
		'WHEN the category is %s THEN it reads its label from the one label map',
		(category) => {
			expect(categoryLabel(category)).toBe(CATEGORY_LABELS[category]);
		},
	);

	it.each(['garden', 'constructor'])(
		'WHEN the API sends a category this build doesn’t know (%s) THEN it is shown as it is',
		(category) => {
			expect(categoryLabel(category as Category)).toBe(category);
		},
	);
});

describe('genderLabel and ageGroupLabel', () => {
	it('WHEN a gender or age group is known THEN it reads its label from its label map', () => {
		expect(genderLabel('unisex')).toBe(GENDER_LABELS.unisex);
		expect(ageGroupLabel('newborn')).toBe(AGE_GROUP_LABELS.newborn);
	});

	it.each(['other', 'constructor'])(
		'WHEN the API sends a gender or age group this build doesn’t know (%s) THEN it is shown as it is',
		(value) => {
			expect(genderLabel(value as Gender)).toBe(value);
			expect(ageGroupLabel(value as AgeGroup)).toBe(value);
		},
	);
});
