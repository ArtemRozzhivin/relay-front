import { describe, expect, it } from 'vitest';

import type { AgeGroup, Gender, ProductAttributes } from '../model/product';
import { attributeValues } from './attribute-values';

const NONE: ProductAttributes = {
	brand: null,
	color: null,
	material: null,
	size: null,
	gender: null,
	ageGroup: null,
};

describe('attributeValues', () => {
	it('WHEN every attribute is set THEN all six, in a fixed order, gender and age group by their labels', () => {
		expect(
			attributeValues({
				brand: 'Acme',
				color: 'navy/white',
				material: 'cotton',
				size: 'M',
				gender: 'female',
				ageGroup: 'kids',
			}),
		).toStrictEqual([
			{ key: 'brand', value: 'Acme' },
			{ key: 'color', value: 'navy/white' },
			{ key: 'material', value: 'cotton' },
			{ key: 'size', value: 'M' },
			{ key: 'gender', value: 'Women' },
			{ key: 'ageGroup', value: 'Kids' },
		]);
	});

	it('WHEN some attributes are null THEN only the others', () => {
		expect(
			attributeValues({ ...NONE, color: 'black', gender: 'unisex' }),
		).toStrictEqual([
			{ key: 'color', value: 'black' },
			{ key: 'gender', value: 'Unisex' },
		]);
	});

	it('WHEN every attribute is null THEN none', () => {
		expect(attributeValues(NONE)).toStrictEqual([]);
	});

	it('WHEN the API sends a gender or age group this build doesn’t know THEN it is shown as it is', () => {
		expect(
			attributeValues({
				...NONE,
				gender: 'other' as Gender,
				ageGroup: 'teen' as AgeGroup,
			}),
		).toStrictEqual([
			{ key: 'gender', value: 'other' },
			{ key: 'ageGroup', value: 'teen' },
		]);
	});
});
