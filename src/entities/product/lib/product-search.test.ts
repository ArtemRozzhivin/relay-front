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

	it('WHEN the text holds control characters, NUL included THEN they are dropped', () => {
		expect(toProductSearch('mu\u0000g\u0007')).toBe('mug');
	});

	it('WHEN the text holds a bidi override, a tag or a zero-width character THEN it is dropped', () => {
		expect(toProductSearch('\u202Emug\u{E0041}\u200B cup')).toBe('mug cup');
	});

	it.each(['\u0000', '\u202E\u2066', ' \u200B\uFEFF ', '\u{E0041}\u0000'])(
		'WHEN the text is only hidden or control characters (%j) THEN there is no search',
		(text) => {
			expect(toProductSearch(text)).toBeNull();
		},
	);

	it('WHEN hidden characters come before a long text THEN the cut counts only what is shown', () => {
		expect(
			toProductSearch(`\u202E${'x'.repeat(PRODUCT_SEARCH_MAX_LENGTH)}`),
		).toBe('x'.repeat(PRODUCT_SEARCH_MAX_LENGTH));
	});

	it('WHEN the text holds % or _ THEN they are kept as typed, as Relay matches them literally', () => {
		expect(toProductSearch('50%_off')).toBe('50%_off');
	});
});
