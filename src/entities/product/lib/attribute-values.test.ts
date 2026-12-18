import { describe, expect, it } from 'vitest';

import { noAttributes } from '@/__tests__/fixtures';

import type { AgeGroup, Gender } from '../model/product';
import { attributeValues } from './attribute-values';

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
			{ key: 'gender', value: 'Female' },
			{ key: 'ageGroup', value: 'Kids' },
		]);
	});

	it('WHEN some attributes are null THEN only the others', () => {
		expect(
			attributeValues({ ...noAttributes(), color: 'black', gender: 'unisex' }),
		).toStrictEqual([
			{ key: 'color', value: 'black' },
			{ key: 'gender', value: 'Unisex' },
		]);
	});

	it('WHEN an attribute holds characters a reader can’t see THEN they are dropped, and one made only of them is left out', () => {
		expect(
			attributeValues({
				...noAttributes(),
				brand: 'Ac\u200Bme',
				color: '\u202Eblack\u{E0041}',
				material: '\u200B\u2066',
			}),
		).toStrictEqual([
			{ key: 'brand', value: 'Acme' },
			{ key: 'color', value: 'black' },
		]);
	});

	it('WHEN every attribute is null THEN none', () => {
		expect(attributeValues(noAttributes())).toStrictEqual([]);
	});

	it('WHEN the API sends a gender or age group this build doesn’t know THEN it is shown as it is', () => {
		expect(
			attributeValues({
				...noAttributes(),
				gender: 'other' as Gender,
				ageGroup: 'teen' as AgeGroup,
			}),
		).toStrictEqual([
			{ key: 'gender', value: 'other' },
			{ key: 'ageGroup', value: 'teen' },
		]);
	});
});
