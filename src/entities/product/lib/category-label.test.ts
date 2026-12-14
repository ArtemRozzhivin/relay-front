import { describe, expect, it } from 'vitest';

import { CATEGORY_LABELS } from '../config/product-labels';
import { type Category, PRODUCT_CATEGORIES } from '../model/category';
import { categoryLabel } from './category-label';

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
