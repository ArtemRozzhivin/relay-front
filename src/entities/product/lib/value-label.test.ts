import { describe, expect, it } from 'vitest';

import {
	AGE_GROUP_LABELS,
	CATEGORY_LABELS,
	GENDER_LABELS,
} from '../config/product-labels';
import { type Category, PRODUCT_CATEGORIES } from '../model/category';
import {
	type AgeGroup,
	type Gender,
	PRODUCT_AGE_GROUPS,
	PRODUCT_GENDERS,
} from '../model/product';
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
	it.each(PRODUCT_GENDERS)(
		'WHEN the gender is %s THEN it reads its label from its label map',
		(gender) => {
			expect(genderLabel(gender)).toBe(GENDER_LABELS[gender]);
		},
	);

	it.each(PRODUCT_AGE_GROUPS)(
		'WHEN the age group is %s THEN it reads its label from its label map',
		(ageGroup) => {
			expect(ageGroupLabel(ageGroup)).toBe(AGE_GROUP_LABELS[ageGroup]);
		},
	);

	it.each(['other', 'constructor'])(
		'WHEN the API sends a gender or age group this build doesn’t know (%s) THEN it is shown as it is',
		(value) => {
			expect(genderLabel(value as Gender)).toBe(value);
			expect(ageGroupLabel(value as AgeGroup)).toBe(value);
		},
	);
});
