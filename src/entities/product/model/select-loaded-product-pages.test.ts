import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl, fail, ok, pageWithTotal, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { product } from '@/__tests__/fixtures';
import { renderHookWithProviders, signedInState } from '@/__tests__/test-utils';

import { type GetProductsArgs, productApi } from '../api/product';
import { selectLoadedProductPages } from './select-loaded-product-pages';
import { useProducts } from './use-products';

const CATALOGUE = ['BAG-010', 'MUG-001', 'TEE-204'].map((sku) =>
	product({ sku }),
);

function answerOneProductPerPage() {
	server.use(
		http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, ({ request }) => {
			const cursor = new URL(request.url).searchParams.get('cursor');
			const index =
				cursor === null
					? 0
					: CATALOGUE.findIndex(({ sku }) => btoa(sku) === cursor) + 1;
			const isLast = index === CATALOGUE.length - 1;
			return ok(
				pageWithTotal(
					[CATALOGUE[index]],
					isLast ? null : btoa(CATALOGUE[index].sku),
					CATALOGUE.length,
				),
			);
		}),
	);
}

function renderStore() {
	return renderHookWithProviders(() => null, {
		preloadedState: signedInState(),
	});
}

type Store = ReturnType<typeof renderStore>['store'];

async function loadPages(store: Store, pages: number, args?: GetProductsArgs) {
	const rendered = renderHookWithProviders(
		(current: GetProductsArgs | undefined) => useProducts(current),
		{ store, initialProps: args },
	);
	await waitFor(() => expect(rendered.result.current.products).toHaveLength(1));
	for (let loaded = 1; loaded < pages; loaded += 1) {
		act(() => rendered.result.current.loadMore());
		await waitFor(() =>
			expect(rendered.result.current.products).toHaveLength(loaded + 1),
		);
	}
	return rendered;
}

// RTK copies its subscriptions into the store every 500 ms, past waitFor's default second under load.
const expectShownPages = (store: Store, pages: number) =>
	waitFor(
		() => expect(selectLoadedProductPages(store.getState())).toBe(pages),
		{
			timeout: 3_000,
		},
	);

describe('selectLoadedProductPages', () => {
	it('WHEN no products list is cached THEN 0', () => {
		const { store } = renderStore();

		expect(selectLoadedProductPages(store.getState())).toBe(0);
	});

	it('WHEN a list on screen has loaded one page THEN 1, and after Load more THEN 2', async () => {
		answerOneProductPerPage();
		const { store } = renderStore();

		const { result } = await loadPages(store, 1);
		await expectShownPages(store, 1);

		act(() => result.current.loadMore());
		await waitFor(() => expect(result.current.products).toHaveLength(2));

		expect(selectLoadedProductPages(store.getState())).toBe(2);
	});

	it('WHEN two lists on screen use different limits THEN their loaded pages add up', async () => {
		answerOneProductPerPage();
		const { store } = renderStore();

		await loadPages(store, 2, { limit: 20 });
		await loadPages(store, 3, { limit: 50 });

		await expectShownPages(store, 5);
	});

	it('WHEN a search replaces the full list on screen THEN only the search’s pages count, though the full list is still cached', async () => {
		answerOneProductPerPage();
		const { store } = renderStore();
		const { result, rerender } = await loadPages(store, 2);
		await expectShownPages(store, 2);

		rerender({ q: 'mug' });
		await waitFor(() => expect(result.current.products).toHaveLength(1));

		await expectShownPages(store, 1);
		expect(
			productApi.util.selectCachedArgsForQuery(store.getState(), 'getProducts'),
		).toHaveLength(2);
	});

	it('WHEN the list is unmounted but still cached THEN its pages no longer count', async () => {
		answerOneProductPerPage();
		const { store } = renderStore();
		const { unmount } = await loadPages(store, 2);
		await expectShownPages(store, 2);

		unmount();

		await expectShownPages(store, 0);
		expect(
			productApi.util.selectCachedArgsForQuery(store.getState(), 'getProducts'),
		).toHaveLength(1);
	});

	it('WHEN the first page is still loading THEN 0', async () => {
		let release = () => {};
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, async () => {
				await held;
				return ok(pageWithTotal([CATALOGUE[0]]));
			}),
		);
		const { store } = renderStore();
		const { result } = renderHookWithProviders(() => useProducts(), {
			store,
		});
		await waitFor(() => expect(result.current.isLoading).toBe(true));

		expect(selectLoadedProductPages(store.getState())).toBe(0);

		release();
		await waitFor(() => expect(result.current.products).toHaveLength(1));
		await expectShownPages(store, 1);
	});

	it('WHEN the first page failed THEN 0', async () => {
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, () =>
				fail(500, 'INTERNAL_ERROR', 'Internal server error'),
			),
		);
		const { store } = renderStore();
		const { result } = renderHookWithProviders(() => useProducts(), {
			store,
		});
		await waitFor(() => expect(result.current.error).not.toBeNull());

		expect(selectLoadedProductPages(store.getState())).toBe(0);
	});
});
