import { describe, expect, it } from 'vitest';

import { PRODUCT_SEARCH_MAX_LENGTH } from '../config/product-limits';
import { toProductSearch } from './product-search';

describe('toProductSearch', () => {
	it('WHEN the text has spaces around it THEN they are dropped, and the case and inner spaces stay', () => {
		expect(toProductSearch('  Stoneware Mug ')).toBe('Stoneware Mug');
	});

	it.each(['', '   ', '\t\n'])(
		'WHEN the text is blank (%j) THEN there is no search',
		(text) => {
			expect(toProductSearch(text)).toBeNull();
		},
	);

	it('WHEN the text is longer than Relay takes THEN it is cut to the limit, with no space left at its end', () => {
		const words = `${'a'.repeat(PRODUCT_SEARCH_MAX_LENGTH - 1)} tail`;

		expect(toProductSearch(words)).toBe(
			'a'.repeat(PRODUCT_SEARCH_MAX_LENGTH - 1),
		);
		expect(toProductSearch('x'.repeat(150))).toHaveLength(
			PRODUCT_SEARCH_MAX_LENGTH,
		);
	});

	it('WHEN the text holds % or _ THEN they are kept as typed, as Relay matches them literally', () => {
		expect(toProductSearch('50%_off')).toBe('50%_off');
	});
});
