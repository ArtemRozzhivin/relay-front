import { act } from '@testing-library/react';
import { parseAsString, useQueryState } from 'nuqs';
import type { OnUrlUpdateFunction } from 'nuqs/adapters/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderHookWithProviders } from '@/__tests__/test-utils';

import { PRODUCTS_SEARCH_DELAY_MS } from '../config';
import { useProductsSearch } from './use-products-search';

function renderSearch(searchParams?: string) {
	const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
	const rendered = renderHookWithProviders(
		() => ({
			field: useProductsSearch(),
			address: useQueryState('q', parseAsString),
		}),
		{ searchParams, onUrlUpdate },
	);
	// undefined until the address is first written.
	const lastQ = () => onUrlUpdate.mock.lastCall?.[0].searchParams.get('q');
	return { ...rendered, lastQ };
}

const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('useProductsSearch', () => {
	it('WHEN text is typed THEN the field shows it at once, and the search and the address take it, trimmed, once typing pauses', async () => {
		const { result, lastQ } = renderSearch();

		act(() => result.current.field.change(' mug'));

		expect(result.current.field).toMatchObject({
			input: ' mug',
			filters: { q: undefined },
			hasSearch: false,
		});
		advance(PRODUCTS_SEARCH_DELAY_MS - 1);
		expect(result.current.field.hasSearch).toBe(false);

		advance(1);

		expect(result.current.field).toMatchObject({
			filters: { q: 'mug' },
			hasSearch: true,
		});
		await vi.waitFor(() => expect(lastQ()).toBe('mug'));
	});

	it('WHEN the search applies while the text ends in a space THEN the space stays in the field', () => {
		const { result } = renderSearch();

		act(() => result.current.field.change('stoneware '));
		advance(PRODUCTS_SEARCH_DELAY_MS);

		expect(result.current.field).toMatchObject({
			input: 'stoneware ',
			filters: { q: 'stoneware' },
		});
	});

	it('WHEN submit is called THEN the typed search applies at once', () => {
		const { result } = renderSearch();

		act(() => result.current.field.change('lamp'));
		act(() => result.current.field.submit());

		expect(result.current.field.filters).toStrictEqual({ q: 'lamp' });
	});

	it('WHEN clear is called while a search waits THEN the field empties, the waiting search is dropped and the address loses q', async () => {
		const { result, lastQ } = renderSearch('?q=mug');

		act(() => result.current.field.change('mug cup'));
		act(() => result.current.field.clear());

		expect(result.current.field).toMatchObject({
			input: '',
			filters: { q: undefined },
			hasSearch: false,
		});
		await vi.waitFor(() => expect(lastQ()).toBeNull());
		advance(PRODUCTS_SEARCH_DELAY_MS);
		expect(result.current.field.hasSearch).toBe(false);
	});

	it('WHEN the address changes elsewhere, as a link to the page does THEN the field shows its search', () => {
		const { result } = renderSearch('?q=mug');
		expect(result.current.field.input).toBe('mug');

		act(() => {
			void result.current.address[1]('lamp');
		});
		expect(result.current.field).toMatchObject({
			input: 'lamp',
			filters: { q: 'lamp' },
		});

		act(() => {
			void result.current.address[1](null);
		});
		expect(result.current.field).toMatchObject({
			input: '',
			filters: { q: undefined },
		});
	});

	it('WHEN the address changes elsewhere while a typed search waits THEN that search is dropped with the text it was typed over', async () => {
		const { result, lastQ } = renderSearch('?q=lamp');

		act(() => result.current.field.change('mug'));
		act(() => {
			void result.current.address[1](null);
		});
		await vi.waitFor(() => expect(lastQ()).toBeNull());
		advance(PRODUCTS_SEARCH_DELAY_MS);
		await act(() => vi.runOnlyPendingTimersAsync());

		expect(result.current.field).toMatchObject({
			input: '',
			filters: { q: undefined },
		});
		expect(lastQ()).toBeNull();
	});
});
