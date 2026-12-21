import { describe, expect, it } from 'vitest';

import { csvColumnOf } from './csv-column-of';

describe('csvColumnOf', () => {
	it('WHEN a header names a column Relay reads, in any case or with spaces around it THEN it is that column', () => {
		expect(
			[' SKU ', 'name', 'PRICE', 'Currency', 'description', ' imageurl '].map(
				csvColumnOf,
			),
		).toStrictEqual([
			'sku',
			'name',
			'price',
			'currency',
			'description',
			'imageUrl',
		]);
	});

	it.each(['Image', 'image url', 'image_url', 'imageUrl2', '', 'constructor'])(
		'WHEN the header is %j THEN it is no column Relay reads',
		(header) => {
			expect(csvColumnOf(header)).toBeNull();
		},
	);
});
