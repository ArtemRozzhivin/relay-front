import { describe, expect, it } from 'vitest';

import { csvColumnHeadings } from './csv-column-headings';

describe('csvColumnHeadings', () => {
	it('WHEN a header names the columns Relay reads, in any case or with spaces around it THEN each gets its label and is imported', () => {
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
			{ label: 'SKU', isImported: true },
			{ label: 'Name', isImported: true },
			{ label: 'Price', isImported: true },
			{ label: 'Currency', isImported: true },
			{ label: 'Description', isImported: true },
			{ label: 'Image', isImported: true },
		]);
	});

	it("WHEN a column isn't one Relay reads THEN it keeps the file's own name and is not imported", () => {
		expect(
			csvColumnHeadings(['Image', 'Brand', '', 'constructor']),
		).toStrictEqual([
			{ label: 'Image', isImported: false },
			{ label: 'Brand', isImported: false },
			{ label: '', isImported: false },
			{ label: 'constructor', isImported: false },
		]);
	});

	it('WHEN two columns share a name THEN only the last is imported, as Relay keeps the last', () => {
		expect(
			csvColumnHeadings(['name', 'sku', ' Name ', 'NAME']).map(
				(heading) => heading.isImported,
			),
		).toStrictEqual([false, true, false, true]);
	});
});
