import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import type { AppStore } from '@/app/store';

import { api } from '@/shared/api';
import {
	apiUrl,
	fail,
	ok,
	pageWithTotal,
	server,
	TEST_REQUEST_ID,
} from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { deferred, settle } from '@/__tests__/async';
import { product } from '@/__tests__/fixtures';
import { renderHookWithProviders, signedInState } from '@/__tests__/test-utils';

import { productApi } from '../api/product';
import type { Product } from './product';
import { useProducts } from './use-products';

const cursorAfter = (last: Product) => btoa(JSON.stringify({ sku: last.sku }));

const FIRST_PAGE = [
	product({ sku: 'BAG-010', name: 'Canvas tote' }),
	product({ sku: 'MUG-001', name: 'Stoneware mug' }),
];
const SECOND_PAGE = [product({ sku: 'TEE-204', name: 'Cotton tee' })];
const SECOND_PAGE_SEARCH = `?cursor=${encodeURIComponent(cursorAfter(FIRST_PAGE[1]))}`;

function answerCatalogue(
	pages: Product[][],
	{ holdLaterPages }: { holdLaterPages?: Promise<unknown> } = {},
) {
	const cursors = pages.map((items) => cursorAfter(items[items.length - 1]));
	const total = pages.flat().length;
	const searches: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, async ({ request }) => {
			const url = new URL(request.url);
			searches.push(url.search);
			const cursor = url.searchParams.get('cursor');
			if (cursor !== null) await holdLaterPages;
			const index = cursor === null ? 0 : cursors.indexOf(cursor) + 1;
			const isLast = index === pages.length - 1;
			return ok(
				pageWithTotal(pages[index], isLast ? null : cursors[index], total),
			);
		}),
	);
	return searches;
}

const MUG = FIRST_PAGE[1];
const TOTE = product({ sku: 'TOTE-002', name: 'Linen tote' });

// A search the map doesn't hold fails, as an unexpected error would.
function answerSearches(found: Record<string, Product[]>) {
	const searches: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, ({ request }) => {
			const url = new URL(request.url);
			searches.push(url.search);
			const items = found[url.searchParams.get('q') ?? ''];
			return items === undefined
				? fail(500, 'INTERNAL_ERROR', 'Internal server error')
				: ok(pageWithTotal(items));
		}),
	);
	return searches;
}

function refuseCatalogue() {
	server.use(
		http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, () =>
			fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
				headers: { 'Retry-After': '30' },
			}),
		),
	);
}

type ProductsCacheEntry = ReturnType<
	ReturnType<typeof productApi.endpoints.getProducts.select>
>;

// The store, not the hook: RTK batches its render notifications, so the hook can lag the promise.
const productsEntry = (store: AppStore): ProductsCacheEntry =>
	productApi.endpoints.getProducts.select({})(store.getState());

function renderProducts(limit?: number) {
	return renderHookWithProviders(
		({ limit: current }: { limit?: number }) =>
			useProducts(current === undefined ? undefined : { limit: current }),
		{ preloadedState: signedInState(), initialProps: { limit } },
	);
}

function renderSearch(q: string) {
	return renderHookWithProviders(
		({ q: current }: { q: string }) => useProducts({ q: current }),
		{ preloadedState: signedInState(), initialProps: { q } },
	);
}

async function renderTwoLoadedPages() {
	const searches = answerCatalogue([FIRST_PAGE, SECOND_PAGE]);
	const rendered = renderProducts();
	await waitFor(() => expect(rendered.result.current.hasMore).toBe(true));
	act(() => rendered.result.current.loadMore());
	await waitFor(() => expect(rendered.result.current.products).toHaveLength(3));
	return { ...rendered, searches };
}

describe('useProducts', () => {
	it('WHEN mounted THEN it GETs /products with no cursor and no other parameter, and returns the items in the API’s sku order', async () => {
		const searches = answerCatalogue([FIRST_PAGE, SECOND_PAGE]);

		const { result } = renderProducts();

		expect(result.current.isLoading).toBe(true);
		await waitFor(() =>
			expect(result.current.products).toStrictEqual(FIRST_PAGE),
		);
		expect(result.current).toMatchObject({
			hasMore: true,
			isLoading: false,
			isLoadingMore: false,
			error: null,
		});
		expect(searches).toStrictEqual(['']);
	});

	it('WHEN loadMore is called THEN the next request sends the last page’s nextCursor and its products are appended', async () => {
		let release = () => {};
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		const searches = answerCatalogue([FIRST_PAGE, SECOND_PAGE], {
			holdLaterPages: held,
		});
		const { result } = renderProducts();
		await waitFor(() => expect(result.current.hasMore).toBe(true));

		act(() => result.current.loadMore());

		await waitFor(() => expect(result.current.isLoadingMore).toBe(true));
		expect(result.current.isLoading).toBe(false);
		expect(result.current.products).toStrictEqual(FIRST_PAGE);

		release();
		await waitFor(() =>
			expect(result.current.products).toStrictEqual([
				...FIRST_PAGE,
				...SECOND_PAGE,
			]),
		);
		expect(result.current).toMatchObject({
			hasMore: false,
			isLoadingMore: false,
		});
		expect(searches).toStrictEqual(['', SECOND_PAGE_SEARCH]);
	});

	it('WHEN the last page is loaded THEN hasMore is false and loadMore sends nothing', async () => {
		const searches = answerCatalogue([FIRST_PAGE]);
		const { result } = renderProducts();
		await waitFor(() => expect(result.current.products).toHaveLength(2));

		expect(result.current.hasMore).toBe(false);
		act(() => result.current.loadMore());
		await act(settle);

		expect(searches).toStrictEqual(['']);
		expect(result.current.products).toStrictEqual(FIRST_PAGE);
	});

	it('WHEN a limit is given THEN every page asks for it', async () => {
		const searches = answerCatalogue([FIRST_PAGE, SECOND_PAGE]);
		const { result } = renderProducts(50);
		await waitFor(() => expect(result.current.hasMore).toBe(true));

		act(() => result.current.loadMore());

		await waitFor(() => expect(result.current.products).toHaveLength(3));
		expect(searches).toStrictEqual([
			'?limit=50',
			`?limit=50&${SECOND_PAGE_SEARCH.slice(1)}`,
		]);
	});

	it('WHEN a limit above 100 is asked for THEN the request asks for 100, the most the API allows', async () => {
		const searches = answerCatalogue([FIRST_PAGE]);
		const { result } = renderProducts(500);

		await waitFor(() => expect(result.current.products).toHaveLength(2));
		expect(searches).toStrictEqual(['?limit=100']);
	});

	it('WHEN the API refuses the list THEN error carries its code, requestId and Retry-After, with no products and not loading', async () => {
		refuseCatalogue();

		const { result } = renderProducts();

		await waitFor(() => expect(result.current.error).not.toBeNull());
		expect(result.current.error).toMatchObject({
			kind: 'api',
			status: 429,
			code: 'TOO_MANY_REQUESTS',
			requestId: TEST_REQUEST_ID,
			retryAfterSeconds: 30,
		});
		expect(result.current).toMatchObject({
			products: [],
			hasMore: false,
			isLoading: false,
		});
	});

	it('WHEN a refetch fails THEN its promise still resolves, once the failure is in the store, and the loaded products stay with the error beside them', async () => {
		const { result, store } = await renderTwoLoadedPages();
		refuseCatalogue();

		const atSettle: ProductsCacheEntry[] = [];
		act(() => {
			void result.current.refetch().then(() => {
				atSettle.push(productsEntry(store));
			});
		});

		await waitFor(() => expect(atSettle).toHaveLength(1));
		expect(atSettle[0]).toMatchObject({
			isError: true,
			error: { status: 429 },
		});
		await waitFor(() =>
			expect(result.current.error).toMatchObject({ code: 'TOO_MANY_REQUESTS' }),
		);
		expect(result.current.products).toStrictEqual([
			...FIRST_PAGE,
			...SECOND_PAGE,
		]);
		expect(result.current.isLoading).toBe(false);
	});

	it('WHEN refetch is called THEN its promise resolves only once every loaded page is back, with the new pages in the store', async () => {
		const { result, store } = await renderTwoLoadedPages();
		let release = () => {};
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		const renamed = [FIRST_PAGE, SECOND_PAGE].map((items) =>
			items.map((item) => ({ ...item, name: `${item.name} (new)` })),
		);
		const searches = answerCatalogue(renamed, { holdLaterPages: held });

		const atSettle: ProductsCacheEntry[] = [];
		act(() => {
			void result.current.refetch().then(() => {
				atSettle.push(productsEntry(store));
			});
		});
		await waitFor(() => expect(searches).toHaveLength(2));
		await act(settle);
		expect(atSettle).toHaveLength(0);

		release();

		await waitFor(() => expect(atSettle).toHaveLength(1));
		expect(
			atSettle[0].data?.pages.flatMap((loaded) => loaded.items),
		).toStrictEqual(renamed.flat());
		await waitFor(() =>
			expect(result.current.products).toStrictEqual(renamed.flat()),
		);
	});

	it('WHEN the limit changes THEN the previous limit’s products never show while the new list loads', async () => {
		const searches = answerCatalogue([FIRST_PAGE, SECOND_PAGE]);
		const { result, rerender } = renderProducts(20);
		await waitFor(() =>
			expect(result.current.products).toStrictEqual(FIRST_PAGE),
		);

		rerender({ limit: 50 });

		expect(result.current.products).toStrictEqual([]);
		expect(result.current.isLoading).toBe(true);
		expect(result.current.hasMore).toBe(false);
		await waitFor(() => expect(result.current.isLoading).toBe(false));
		expect(result.current.products).toStrictEqual(FIRST_PAGE);
		expect(searches).toStrictEqual(['?limit=20', '?limit=50']);
	});

	it('WHEN a search is given THEN the first page asks with it as q, and Load more with the same q and the cursor', async () => {
		const searches = answerCatalogue([FIRST_PAGE, SECOND_PAGE]);
		const { result } = renderSearch('Mug 50%');
		await waitFor(() => expect(result.current.hasMore).toBe(true));

		act(() => result.current.loadMore());

		await waitFor(() => expect(result.current.products).toHaveLength(3));
		expect(searches).toStrictEqual([
			'?q=Mug+50%25',
			`?q=Mug+50%25&${SECOND_PAGE_SEARCH.slice(1)}`,
		]);
	});

	it('WHEN the search changes THEN the previous search’s products stay, marked as being replaced, until the new one’s come with their own total', async () => {
		const searches = answerSearches({ mug: [MUG], tote: [TOTE] });
		const { result, rerender } = renderSearch('mug');
		await waitFor(() => expect(result.current.products).toStrictEqual([MUG]));

		rerender({ q: 'tote' });

		expect(result.current).toMatchObject({
			products: [MUG],
			total: null,
			hasMore: false,
			isLoading: false,
			isReplacing: true,
		});
		await waitFor(() => expect(result.current.isReplacing).toBe(false));
		expect(result.current).toMatchObject({ products: [TOTE], total: 1 });
		expect(searches).toStrictEqual(['?q=mug', '?q=tote']);
	});

	it('WHEN filters are given THEN every page asks with each, several values as the parameter repeated, and Load more keeps them beside the cursor', async () => {
		const searches = answerCatalogue([FIRST_PAGE, SECOND_PAGE]);
		const { result } = renderHookWithProviders(
			() =>
				useProducts({
					limit: 100,
					q: 'mug',
					priceMin: 0,
					priceMax: 4999,
					enrichment: ['READY', 'FAILED'],
					category: ['kitchen', 'home'],
				}),
			{ preloadedState: signedInState() },
		);
		await waitFor(() => expect(result.current.hasMore).toBe(true));

		act(() => result.current.loadMore());

		await waitFor(() => expect(result.current.products).toHaveLength(3));
		const filters =
			'?limit=100&q=mug&priceMin=0&priceMax=4999&enrichment=READY&enrichment=FAILED&category=kitchen&category=home';
		expect(searches).toStrictEqual([
			filters,
			`${filters}&${SECOND_PAGE_SEARCH.slice(1)}`,
		]);
	});

	it('WHEN a filter changes THEN the previous list stays, marked as being replaced, and the new one starts with no cursor', async () => {
		const searches = answerCatalogue([FIRST_PAGE, SECOND_PAGE]);
		const { result, rerender } = renderHookWithProviders(
			({ category }: { category: 'kitchen' | 'home' }) =>
				useProducts({ category: [category] }),
			{
				preloadedState: signedInState(),
				initialProps: { category: 'kitchen' as 'kitchen' | 'home' },
			},
		);
		await waitFor(() => expect(result.current.hasMore).toBe(true));
		act(() => result.current.loadMore());
		await waitFor(() => expect(result.current.products).toHaveLength(3));

		rerender({ category: 'home' });

		expect(result.current).toMatchObject({
			products: [...FIRST_PAGE, ...SECOND_PAGE],
			total: null,
			isReplacing: true,
		});
		await waitFor(() => expect(result.current.isReplacing).toBe(false));
		expect(result.current.products).toStrictEqual(FIRST_PAGE);
		expect(searches.at(-1)).toBe('?category=home');
	});

	it('WHEN the new search fails THEN no products show beside its error, and the search after it loads from nothing', async () => {
		answerSearches({ mug: [MUG] });
		const { result, rerender } = renderSearch('mug');
		await waitFor(() => expect(result.current.products).toStrictEqual([MUG]));

		rerender({ q: 'tote' });

		await waitFor(() => expect(result.current.error).not.toBeNull());
		expect(result.current).toMatchObject({
			products: [],
			isLoading: false,
			isReplacing: false,
		});

		rerender({ q: 'cup' });

		expect(result.current).toMatchObject({
			products: [],
			isLoading: true,
			isReplacing: false,
		});
	});

	it('WHEN the previous search found nothing THEN the next one loads from nothing', async () => {
		answerSearches({ mug: [MUG], teapot: [] });
		const { result, rerender } = renderSearch('teapot');
		await waitFor(() => expect(result.current.total).toBe(0));

		rerender({ q: 'mug' });

		expect(result.current).toMatchObject({
			products: [],
			isLoading: true,
			isReplacing: false,
		});
		await waitFor(() => expect(result.current.products).toStrictEqual([MUG]));
	});

	it('WHEN pages arrive THEN total is the newest page’s, and null before the first', async () => {
		const cursor = cursorAfter(FIRST_PAGE[1]);
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, ({ request }) =>
				new URL(request.url).searchParams.has('cursor')
					? ok(pageWithTotal(SECOND_PAGE, null, 4))
					: ok(pageWithTotal(FIRST_PAGE, cursor, 3)),
			),
		);
		const { result } = renderProducts();
		expect(result.current.total).toBeNull();
		await waitFor(() => expect(result.current.total).toBe(3));

		act(() => result.current.loadMore());

		await waitFor(() => expect(result.current.products).toHaveLength(3));
		expect(result.current.total).toBe(4);
	});

	it('WHEN loadMore is called THEN it returns nothing, so no promise reaches a click handler', async () => {
		answerCatalogue([FIRST_PAGE, SECOND_PAGE]);
		const { result } = renderProducts();
		await waitFor(() => expect(result.current.hasMore).toBe(true));

		let fromLoadMore: unknown = 'not called';
		act(() => {
			fromLoadMore = result.current.loadMore();
		});
		await waitFor(() => expect(result.current.products).toHaveLength(3));

		expect(fromLoadMore).toBeUndefined();
	});

	it('WHEN refetch is called THEN every loaded page is fetched again, from the first', async () => {
		const { result, searches } = await renderTwoLoadedPages();

		act(() => {
			void result.current.refetch();
		});

		await waitFor(() => expect(searches).toHaveLength(4));
		await act(settle);
		expect(searches).toStrictEqual([
			'',
			SECOND_PAGE_SEARCH,
			'',
			SECOND_PAGE_SEARCH,
		]);
		expect(result.current.products).toStrictEqual([
			...FIRST_PAGE,
			...SECOND_PAGE,
		]);
	});

	it('WHEN refetch is called while Load more is in flight THEN every loaded page is fetched again once Load more settles, before the promise resolves', async () => {
		const later = deferred();
		const searches = answerCatalogue([FIRST_PAGE, SECOND_PAGE], {
			holdLaterPages: later.promise,
		});
		const { result } = renderProducts();
		await waitFor(() => expect(result.current.hasMore).toBe(true));
		act(() => result.current.loadMore());
		await waitFor(() => expect(result.current.isLoadingMore).toBe(true));

		let refetched = false;
		act(() => {
			void result.current.refetch().then(() => {
				refetched = true;
			});
		});
		later.resolve();

		await waitFor(() => expect(refetched).toBe(true));
		expect(searches).toStrictEqual([
			'',
			SECOND_PAGE_SEARCH,
			'',
			SECOND_PAGE_SEARCH,
		]);
	});

	it('WHEN refetch is called 20 times at once THEN the loaded pages are fetched once', async () => {
		const { result, searches } = await renderTwoLoadedPages();

		act(() => {
			for (let i = 0; i < 20; i += 1) void result.current.refetch();
		});
		await waitFor(() => expect(searches).toHaveLength(4));
		await act(settle);

		expect(searches).toHaveLength(4);
	});

	it('WHEN {Product,LIST} is invalidated THEN the mounted list refetches every loaded page, and another type’s LIST leaves it alone', async () => {
		const { store, searches } = await renderTwoLoadedPages();

		store.dispatch(api.util.invalidateTags([{ type: 'Job', id: 'LIST' }]));
		await act(settle);
		expect(searches).toHaveLength(2);

		store.dispatch(api.util.invalidateTags([{ type: 'Product', id: 'LIST' }]));
		await waitFor(() => expect(searches).toHaveLength(4));
		await act(settle);
		expect(searches.slice(2)).toStrictEqual(['', SECOND_PAGE_SEARCH]);
	});

	it('WHEN {Product,LIST} is invalidated while a search is mounted THEN every loaded page is asked again with its q', async () => {
		const searches = answerCatalogue([FIRST_PAGE, SECOND_PAGE]);
		const { result, store } = renderSearch('mug');
		await waitFor(() => expect(result.current.hasMore).toBe(true));
		act(() => result.current.loadMore());
		await waitFor(() => expect(result.current.products).toHaveLength(3));

		store.dispatch(api.util.invalidateTags([{ type: 'Product', id: 'LIST' }]));

		await waitFor(() => expect(searches).toHaveLength(4));
		await act(settle);
		expect(searches.slice(2)).toStrictEqual([
			'?q=mug',
			`?q=mug&${SECOND_PAGE_SEARCH.slice(1)}`,
		]);
	});
});
