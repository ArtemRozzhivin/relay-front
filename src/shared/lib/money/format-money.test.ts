import { describe, expect, it } from 'vitest';

import { formatMoney } from './format-money';

describe('formatMoney', () => {
	it('WHEN a USD price (priceCents / 100) THEN two decimals with the symbol', () => {
		expect(formatMoney(1999 / 100, 'USD')).toBe('$19.99');
	});

	it('WHEN a JPY price THEN no decimals, as the currency has none', () => {
		expect(formatMoney(199_900 / 100, 'JPY')).toBe('¥1,999');
	});

	it('WHEN a EUR price with a German locale THEN the locale decides the form', () => {
		// \s: ICU puts a no-break space before the sign.
		expect(formatMoney(1234.5, 'EUR', { locale: 'de-DE' })).toMatch(
			/^1\.234,50\s€$/,
		);
	});

	it('WHEN a tiny AI cost with maximumFractionDigits 4 THEN the cents do not hide it', () => {
		expect(formatMoney(0.0012, 'USD')).toBe('$0.00');
		expect(formatMoney(0.0012, 'USD', { maximumFractionDigits: 4 })).toBe(
			'$0.0012',
		);
	});

	it('WHEN the currency code is malformed THEN the number and code, without throwing', () => {
		expect(formatMoney(19.99, 'EURO')).toBe('19.99 EURO');
	});

	it('WHEN the amount is not finite THEN an empty string', () => {
		expect(formatMoney(Number.NaN, 'USD')).toBe('');
		expect(formatMoney(Number.POSITIVE_INFINITY, 'USD')).toBe('');
	});
});
