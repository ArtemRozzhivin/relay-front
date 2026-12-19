import { describe, expect, it } from 'vitest';

import { previewColumnKind } from './preview-column-kind';

describe('previewColumnKind', () => {
	it('WHEN a header names a column Relay reads, in any case or with spaces around it THEN it gets that column’s kind', () => {
		expect(
			['SKU', ' name ', 'Price', 'DESCRIPTION', ' imageURL '].map(
				previewColumnKind,
			),
		).toStrictEqual(['sku', 'name', 'price', 'description', 'image']);
	});

	it('WHEN a header names currency or a column Relay ignores THEN it is drawn as plain text', () => {
		expect(
			['currency', 'Brand', 'image url', 'constructor'].map(previewColumnKind),
		).toStrictEqual(['other', 'other', 'other', 'other']);
	});
});
