import { act, waitFor } from '@testing-library/react';
import { parseAsString, useQueryState } from 'nuqs';
import type { OnUrlUpdateFunction } from 'nuqs/adapters/testing';
import { describe, expect, it, vi } from 'vitest';

import { renderHookWithProviders } from '@/__tests__/test-utils';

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
	const lastQ = () =>
		onUrlUpdate.mock.lastCall?.[0].searchParams.get('q') ?? null;
	return { ...rendered, lastQ };
}

describe('useProductsSearch', () => {
	it('WHEN text is typed THEN the field shows it at once, and the search and the address take it, trimmed, once typing pauses', async () => {
		const { result, lastQ } = renderSearch();

		act(() => result.current.field.change(' mug'));

		expect(result.current.field).toMatchObject({ input: ' mug', search: null });
		await waitFor(() => expect(result.current.field.search).toBe('mug'));
		await waitFor(() => expect(lastQ()).toBe('mug'));
	});

	it('WHEN the search applies while the text ends in a space THEN the space stays in the field', async () => {
		const { result } = renderSearch();

		act(() => result.current.field.change('stoneware '));
		await waitFor(() => expect(result.current.field.search).toBe('stoneware'));

		expect(result.current.field.input).toBe('stoneware ');
	});

	it('WHEN submit is called THEN the typed search applies at once', () => {
		const { result } = renderSearch();

		act(() => result.current.field.change('lamp'));
		act(() => result.current.field.submit());

		expect(result.current.field.search).toBe('lamp');
	});

	it('WHEN clear is called while a search waits THEN the field empties, the waiting search is dropped and the address loses q', async () => {
		const { result, lastQ } = renderSearch('?q=mug');

		act(() => result.current.field.change('mug cup'));
		act(() => result.current.field.clear());

		expect(result.current.field).toMatchObject({ input: '', search: null });
		await waitFor(() => expect(lastQ()).toBeNull());
		await new Promise((done) => setTimeout(done, 400));
		expect(result.current.field.search).toBeNull();
	});

	it('WHEN the address changes elsewhere, as a link to the page does THEN the field shows its search', () => {
		const { result } = renderSearch('?q=mug');
		expect(result.current.field.input).toBe('mug');

		act(() => {
			void result.current.address[1]('lamp');
		});
		expect(result.current.field).toMatchObject({
			input: 'lamp',
			search: 'lamp',
		});

		act(() => {
			void result.current.address[1](null);
		});
		expect(result.current.field).toMatchObject({ input: '', search: null });
	});
});
