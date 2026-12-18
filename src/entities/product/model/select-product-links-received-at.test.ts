import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiUrl, ok, pageWithTotal, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { product } from '@/__tests__/fixtures';
import { renderHookWithProviders, signedInState } from '@/__tests__/test-utils';

import { selectProductLinksReceivedAt } from './select-product-links-received-at';
import { useProducts } from './use-products';

const START = new Date('2026-12-14T10:00:00.000Z').getTime();
const MINUTE = 60_000;

const FIRST = product({ sku: 'MUG-001' });
const SECOND = product({ sku: 'TEE-204' });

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

		const receivedAt = (id: string) =>
			selectProductLinksReceivedAt(store.getState(), id);
		expect(receivedAt(FIRST.id)).toBe(START);
		expect(receivedAt(SECOND.id)).toBe(START + 10 * MINUTE);
		expect(receivedAt(product().id)).toBeNull();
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

		expect(selectProductLinksReceivedAt(store.getState(), FIRST.id)).toBe(
			START + 50 * MINUTE,
		);
		expect(selectProductLinksReceivedAt(store.getState(), SECOND.id)).toBe(
			START + 50 * MINUTE,
		);
	});
});
