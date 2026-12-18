import { describe, expect, it } from 'vitest';

import {
	product,
	productEnrichment,
	readyEnrichment,
} from '@/__tests__/fixtures';

import { filterProducts } from './filter-products';

const mug = product({
	sku: 'MUG-01',
	name: 'Stoneware mug',
	enrichment: readyEnrichment({ category: 'kitchen', tags: ['ceramic'] }),
});
const shoe = product({
	sku: 'SHOE-07',
	name: 'Trail Runner 2',
	enrichment: productEnrichment('READY', 'footwear'),
});
const lamp = product({
	sku: 'LAMP-3',
	name: 'Desk lamp',
	enrichment: productEnrichment('FAILED'),
});
const loaded = [mug, shoe, lamp];

describe('filterProducts', () => {
	it.each([
		['', loaded],
		['   ', loaded],
	])(
		'WHEN the query is %j THEN every loaded product is kept, in order',
		(query, expected) => {
			expect(filterProducts(loaded, query)).toStrictEqual(expected);
		},
	);

	it.each([
		['the sku', 'shoe-0', [shoe]],
		['the name', 'STONEWARE', [mug]],
		['the category label', 'Kitchen', [mug]],
		['a tag', 'lightweight', [shoe]],
		['text around spaces', '  lamp ', [lamp]],
	])(
		'WHEN the query matches %s THEN only those products are kept',
		(_, query, expected) => {
			expect(filterProducts(loaded, query)).toStrictEqual(expected);
		},
	);

	it('WHEN the enrichment failed THEN its error text is not searched', () => {
		expect(filterProducts(loaded, 'usable answer')).toStrictEqual([]);
	});

	it('WHEN nothing matches THEN the result is empty', () => {
		expect(filterProducts(loaded, 'teapot')).toStrictEqual([]);
	});
});
