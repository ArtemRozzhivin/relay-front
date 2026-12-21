import { describe, expect, it } from 'vitest';

import { csvColumnHeadings } from './csv-column-headings';

describe('csvColumnHeadings', () => {
	it('WHEN a header names the columns Relay reads, in any case or with spaces around it THEN each gets its label and kind and is imported', () => {
		expect(
			csvColumnHeadings([
				' SKU ',
				'name',
				'PRICE',
				'Currency',
				'description',
				'ImageUrl',
			]),
		).toStrictEqual([
			{ label: 'SKU', kind: 'sku', isImported: true },
			{ label: 'Name', kind: 'name', isImported: true },
			{ label: 'Price', kind: 'price', isImported: true },
			{ label: 'Currency', kind: 'other', isImported: true },
			{ label: 'Description', kind: 'description', isImported: true },
			{ label: 'Image', kind: 'image', isImported: true },
		]);
	});

	it("WHEN a column isn't one Relay reads THEN it keeps the file's own name, is drawn as plain text and is not imported", () => {
		expect(
			csvColumnHeadings(['Image', 'Brand', '', 'constructor']),
		).toStrictEqual([
			{ label: 'Image', kind: 'other', isImported: false },
			{ label: 'Brand', kind: 'other', isImported: false },
			{ label: '', kind: 'other', isImported: false },
			{ label: 'constructor', kind: 'other', isImported: false },
		]);
	});

	it('WHEN two columns share a name THEN only the last is imported, as Relay keeps the last, and the earlier is drawn as plain text', () => {
		expect(
			csvColumnHeadings(['imageUrl', 'sku', ' ImageURL ', 'IMAGEURL']),
		).toStrictEqual([
			{ label: 'Image', kind: 'other', isImported: false },
			{ label: 'SKU', kind: 'sku', isImported: true },
			{ label: 'Image', kind: 'other', isImported: false },
			{ label: 'Image', kind: 'image', isImported: true },
		]);
	});
});
