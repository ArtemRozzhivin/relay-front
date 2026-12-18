import { act, waitFor } from '@testing-library/react';
import type { OnUrlUpdateFunction } from 'nuqs/adapters/testing';
import { describe, expect, it, vi } from 'vitest';

import { renderHookWithProviders } from '@/__tests__/test-utils';

import { useProductsFilters } from './use-products-filters';

function renderFilters(searchParams = '') {
	const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
	const view = renderHookWithProviders(() => useProductsFilters(), {
		searchParams,
		onUrlUpdate,
	});
	const lastUrl = () => onUrlUpdate.mock.lastCall?.[0].searchParams.toString();
	return { ...view, lastUrl };
}

const NO_FILTERS = {
	priceMin: undefined,
	priceMax: undefined,
	enrichment: undefined,
	category: undefined,
};

describe('useProductsFilters', () => {
	it('WHEN the address holds every filter THEN the list asks with each, a state and a category as one-value lists', () => {
		const { result } = renderFilters(
			'?enrichment=READY&category=footwear&priceMin=5000&priceMax=12999',
		);

		expect(result.current.filters).toStrictEqual({
			priceMin: 5000,
			priceMax: 12999,
			enrichment: ['READY'],
			category: ['footwear'],
		});
		expect(result.current).toMatchObject({
			enrichment: 'READY',
			category: 'footwear',
			price: { min: 5000, max: 12999 },
			hasFilters: true,
		});
	});

	it.each([
		['a state in lower case', '?enrichment=ready'],
		['an unknown category', '?category=garden'],
		['a category by its label', '?category=Footwear'],
		['an empty state', '?enrichment='],
		['a negative price', '?priceMin=-1'],
		['a price with decimals', '?priceMin=49.99'],
		['a price in another form', '?priceMax=1e3'],
		['a price above the most Relay takes', '?priceMax=1000000000'],
	])(
		'WHEN the address holds %s THEN it is ignored and nothing is sent',
		(_, search) => {
			const { result } = renderFilters(search);

			expect(result.current.filters).toStrictEqual(NO_FILTERS);
			expect(result.current.hasFilters).toBe(false);
		},
	);

	it('WHEN the address holds the most Relay takes and 0 THEN both are sent', () => {
		const { result } = renderFilters('?priceMin=0&priceMax=999999999');

		expect(result.current.filters).toMatchObject({
			priceMin: 0,
			priceMax: 999_999_999,
		});
	});

	it('WHEN the address holds a minimum above the maximum THEN the inputs get both, but neither is sent', () => {
		const { result } = renderFilters('?priceMin=9000&priceMax=100');

		expect(result.current.price).toStrictEqual({ min: 9000, max: 100 });
		expect(result.current.filters).toStrictEqual(NO_FILTERS);
		expect(result.current.hasFilters).toBe(false);
	});

	it.each(['PENDING', 'FAILED'])(
		'WHEN the address holds a category beside %s THEN the category is ignored, as it would match nothing',
		(state) => {
			const { result } = renderFilters(`?enrichment=${state}&category=kitchen`);

			expect(result.current.category).toBeUndefined();
			expect(result.current.filters).toStrictEqual({
				...NO_FILTERS,
				enrichment: [state],
			});
		},
	);

	it('WHEN filters are set THEN the address gets them, and reading it back gives the same filters', async () => {
		const { result, lastUrl } = renderFilters('?q=mug');

		await act(async () => {
			result.current.setEnrichment('READY');
		});
		await act(async () => {
			result.current.setCategory('kitchen');
		});
		await act(async () => {
			result.current.setPrice({ min: 0, max: 4999 });
		});

		await waitFor(() =>
			expect(lastUrl()).toBe(
				'q=mug&enrichment=READY&category=kitchen&priceMin=0&priceMax=4999',
			),
		);
		const reread = renderFilters(`?${lastUrl()}`);
		expect(reread.result.current.filters).toStrictEqual(result.current.filters);
	});

	it('WHEN a category is picked while the state is Not enriched yet THEN the state turns to Enriched', async () => {
		const { result, lastUrl } = renderFilters('?enrichment=PENDING');

		await act(async () => {
			result.current.setCategory('toys');
		});

		await waitFor(() =>
			expect(lastUrl()).toBe('enrichment=READY&category=toys'),
		);
		expect(result.current).toMatchObject({
			enrichment: 'READY',
			category: 'toys',
		});
	});

	it('WHEN a category is picked while the state is Any or Enriched THEN the state stays', async () => {
		const { result, lastUrl } = renderFilters('?enrichment=READY');

		await act(async () => {
			result.current.setCategory('books');
		});
		await act(async () => {
			result.current.setEnrichment(null);
		});

		await waitFor(() => expect(lastUrl()).toBe('category=books'));
		expect(result.current).toMatchObject({
			enrichment: undefined,
			category: 'books',
		});
	});

	it.each(['PENDING', 'FAILED'] as const)(
		'WHEN %s is picked while a category is set THEN the category leaves the address',
		async (state) => {
			const { result, lastUrl } = renderFilters('?category=sports');

			await act(async () => {
				result.current.setEnrichment(state);
			});

			await waitFor(() => expect(lastUrl()).toBe(`enrichment=${state}`));
			expect(result.current.category).toBeUndefined();
		},
	);

	it('WHEN the state changes while the address holds a category it ruled out THEN that category leaves the address instead of coming back', async () => {
		const { result, lastUrl } = renderFilters(
			'?enrichment=FAILED&category=kitchen',
		);

		await act(async () => {
			result.current.setEnrichment('READY');
		});

		await waitFor(() => expect(lastUrl()).toBe('enrichment=READY'));
		expect(result.current.filters.category).toBeUndefined();
	});

	it('WHEN a price bound is emptied THEN it leaves the address', async () => {
		const { result, lastUrl } = renderFilters('?priceMin=100&priceMax=200');

		await act(async () => {
			result.current.setPrice({ max: 200 });
		});

		await waitFor(() => expect(lastUrl()).toBe('priceMax=200'));
	});

	it('WHEN the filters are cleared THEN they leave the address, an ignored value included, and the search stays', async () => {
		const { result, lastUrl } = renderFilters(
			'?q=mug&enrichment=FAILED&category=kitchen&priceMin=abc&priceMax=100',
		);

		await act(async () => {
			result.current.clearFilters();
		});

		await waitFor(() => expect(lastUrl()).toBe('q=mug'));
		expect(result.current.hasFilters).toBe(false);
	});
});
