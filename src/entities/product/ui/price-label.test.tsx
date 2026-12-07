import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/__tests__/test-utils';

import { PriceLabel } from './price-label';

describe('PriceLabel', () => {
	it('WHEN a JPY price THEN priceCents / 100 with no decimals', () => {
		renderWithProviders(<PriceLabel priceCents={199_900} currency="JPY" />);

		expect(screen.getByText('¥1,999')).toBeInTheDocument();
	});

	it('WHEN a USD price THEN priceCents / 100 with two decimals', () => {
		renderWithProviders(<PriceLabel priceCents={1999} currency="USD" />);

		expect(screen.getByText('$19.99')).toBeInTheDocument();
	});

	it('WHEN a locale is given THEN it decides the form', () => {
		renderWithProviders(
			<PriceLabel priceCents={123_450} currency="EUR" locale="de-DE" />,
		);

		expect(screen.getByText(/^1\.234,50\s€$/)).toBeInTheDocument();
	});

	it('WHEN the price is zero THEN it is shown, not hidden', () => {
		renderWithProviders(<PriceLabel priceCents={0} currency="USD" />);

		expect(screen.getByText('$0.00')).toBeInTheDocument();
	});
});
