import { describe, expect, it } from 'vitest';

import { formatPrice } from './format-price';

describe('formatPrice — PROD-03, X-FMT-01', () => {
	it('WHEN a USD price THEN priceCents / 100 with two decimals', () => {
		expect(formatPrice({ priceCents: 1999, currency: 'USD' })).toBe('$19.99');
	});

	it('WHEN a JPY price THEN priceCents / 100 with no decimals, as the currency has none', () => {
		expect(formatPrice({ priceCents: 199_900, currency: 'JPY' })).toBe(
			'¥1,999',
		);
	});

	it('WHEN a whole USD price THEN the cents still show', () => {
		expect(formatPrice({ priceCents: 2000, currency: 'USD' })).toBe('$20.00');
	});

	it('WHEN a locale is given THEN it decides the form', () => {
		// \s: ICU puts a no-break space before the sign.
		expect(
			formatPrice(
				{ priceCents: 123_450, currency: 'EUR' },
				{ locale: 'de-DE' },
			),
		).toMatch(/^1\.234,50\s€$/);
	});

	it('WHEN the price is zero THEN it is shown, not hidden', () => {
		expect(formatPrice({ priceCents: 0, currency: 'USD' })).toBe('$0.00');
	});
});
