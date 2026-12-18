import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiUrl, ok, pageWithTotal, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { product } from '@/__tests__/fixtures';
import { renderHookWithProviders, signedInState } from '@/__tests__/test-utils';

import type { GetProductsArgs } from '../api/product';
import type { Product, ProductImage } from './product';
import { selectProductLinksReceivedAt } from './select-product-links-received-at';
import { useProducts } from './use-products';

const START = new Date('2026-12-14T10:00:00.000Z').getTime();
const MINUTE = 60_000;

const FIRST = product({ sku: 'MUG-001' });
const SECOND = product({ sku: 'TEE-204' });

const largeOf = ({ image }: Product): string =>
	image?.status === 'READY' ? image.large : 'no large image';

const signedAs = (item: Product, signature: string): Product => {
	const link = (size: string) =>
		`https://example-bucket.s3.eu-central-1.amazonaws.com/images/${item.id}/${size}.webp?X-Amz-Signature=${signature}`;
	const image: ProductImage = {
		status: 'READY',
		thumb: link('thumb'),
		medium: link('medium'),
		large: link('large'),
	};
	return { ...item, image };
};

function answerTwoPages() {
	const cursor = btoa(JSON.stringify({ sku: FIRST.sku }));
	server.use(
		http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, ({ request }) =>
			new URL(request.url).searchParams.has('cursor')
				? ok(pageWithTotal([SECOND], null, 2))
				: ok(pageWithTotal([FIRST], cursor, 2)),
		),
	);
}

describe('selectProductLinksReceivedAt', () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(START);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('WHEN a Load more page arrives later than the first THEN each product is dated by its own page, and a product in no page by nothing', async () => {
		answerTwoPages();
		const { result, store } = renderHookWithProviders(() => useProducts(), {
			preloadedState: signedInState(),
		});
		await waitFor(() => expect(result.current.hasMore).toBe(true));

		vi.setSystemTime(START + 10 * MINUTE);
		act(() => result.current.loadMore());
		await waitFor(() => expect(result.current.products).toHaveLength(2));

		const receivedAt = (item: Product) =>
			selectProductLinksReceivedAt(store.getState(), item.id, largeOf(item));
		expect(receivedAt(FIRST)).toBe(START);
		expect(receivedAt(SECOND)).toBe(START + 10 * MINUTE);
		expect(receivedAt(product())).toBeNull();
	});

	it('WHEN the list is refetched THEN every page is dated by the refetch', async () => {
		answerTwoPages();
		const { result, store } = renderHookWithProviders(() => useProducts(), {
			preloadedState: signedInState(),
		});
		await waitFor(() => expect(result.current.hasMore).toBe(true));
		act(() => result.current.loadMore());
		await waitFor(() => expect(result.current.products).toHaveLength(2));

		vi.setSystemTime(START + 50 * MINUTE);
		await act(() => result.current.refetch());

		const receivedAt = (item: Product) =>
			selectProductLinksReceivedAt(store.getState(), item.id, largeOf(item));
		expect(receivedAt(FIRST)).toBe(START + 50 * MINUTE);
		expect(receivedAt(SECOND)).toBe(START + 50 * MINUTE);
	});

	it('WHEN the full list and a later search both hold the product THEN each of its links is dated by the answer that signed it, and a link no answer holds by nothing', async () => {
		const fromList = signedAs(FIRST, 'list');
		const fromSearch = signedAs(FIRST, 'search');
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, ({ request }) =>
				ok(
					pageWithTotal([
						new URL(request.url).searchParams.has('q') ? fromSearch : fromList,
					]),
				),
			),
		);
		const { result, store, rerender } = renderHookWithProviders(
			(args: GetProductsArgs) => useProducts(args),
			{ preloadedState: signedInState(), initialProps: {} },
		);
		await waitFor(() =>
			expect(result.current.products).toStrictEqual([fromList]),
		);

		vi.setSystemTime(START + 54 * MINUTE);
		rerender({ q: 'mug' });
		await waitFor(() =>
			expect(result.current.products).toStrictEqual([fromSearch]),
		);

		const receivedAt = (link: string) =>
			selectProductLinksReceivedAt(store.getState(), FIRST.id, link);
		expect(receivedAt(largeOf(fromList))).toBe(START);
		expect(receivedAt(largeOf(fromSearch))).toBe(START + 54 * MINUTE);
		expect(receivedAt(largeOf(signedAs(FIRST, 'never')))).toBeNull();
	});
});
