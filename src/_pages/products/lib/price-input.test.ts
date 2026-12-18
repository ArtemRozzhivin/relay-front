import { describe, expect, it } from 'vitest';

import {
	isInvertedPriceRange,
	parsePriceInput,
	priceInputOf,
} from './price-input';

describe('parsePriceInput', () => {
	it.each([
		['49.99', 4999],
		['49.9', 4990],
		['49', 4900],
		['49.', 4900],
		['.5', 50],
		['0', 0],
		['  12.30  ', 1230],
		['12,30', 1230],
		['007', 700],
		['9999999.99', 999_999_999],
	])('WHEN %s is typed THEN it is %i cents', (text, cents) => {
		expect(parsePriceInput(text)).toStrictEqual({ cents, error: null });
	});

	it.each(['', '   '])(
		'WHEN the input is %j THEN there is no bound and no error',
		(text) => {
			expect(parsePriceInput(text)).toStrictEqual({
				cents: undefined,
				error: null,
			});
		},
	);

	it.each([
		['49.999', 'format'],
		['1,000', 'format'],
		['1,000.50', 'format'],
		['€50', 'format'],
		['1e3', 'format'],
		['.', 'format'],
		['-', 'format'],
		['5 0', 'format'],
		['-5', 'negative'],
		['-0.50', 'negative'],
		['10000000', 'tooHigh'],
		['9999999.991', 'format'],
		['99999999999999999999', 'tooHigh'],
	])('WHEN %s is typed THEN it is refused as %s', (text, error) => {
		expect(parsePriceInput(text)).toStrictEqual({ cents: undefined, error });
	});
});

describe('priceInputOf', () => {
	it.each([
		[undefined, ''],
		[0, '0'],
		[5000, '50'],
		[4999, '49.99'],
		[4950, '49.50'],
		[5, '0.05'],
		[999_999_999, '9999999.99'],
	])('WHEN the bound is %s cents THEN the input reads %j', (cents, text) => {
		expect(priceInputOf(cents)).toBe(text);
	});

	it.each([0, 5, 4950, 999_999_999])(
		'WHEN %i cents is shown and read back THEN it is the same',
		(cents) => {
			expect(parsePriceInput(priceInputOf(cents)).cents).toBe(cents);
		},
	);
});

describe('isInvertedPriceRange', () => {
	it.each([
		[{ min: 5000, max: 4999 }, true],
		[{ min: 5000, max: 5000 }, false],
		[{ min: 5000 }, false],
		[{ max: 0 }, false],
		[{}, false],
	])('WHEN the range is %o THEN inverted is %s', (range, inverted) => {
		expect(isInvertedPriceRange(range)).toBe(inverted);
	});
});
