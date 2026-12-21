import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { Product } from '@/entities/product';

import { product } from '@/__tests__/fixtures';

import { useProductSelection } from './use-product-selection';

const A = product({ sku: 'A-1' });
const B = product({ sku: 'B-2' });
const C = product({ sku: 'C-3' });

const skusOf = (products: readonly Product[]) => products.map((p) => p.sku);

function renderSelection(products: readonly Product[], listKey = '{}') {
	return renderHook(({ shown, key }) => useProductSelection(shown, key), {
		initialProps: { shown: products, key: listKey },
	});
}

describe('useProductSelection', () => {
	it('WHEN rows are ticked THEN selected holds them in list order, and the header is mixed until all are', () => {
		const { result } = renderSelection([A, B, C]);

		act(() => result.current.select('C-3', true));
		act(() => result.current.select('A-1', true));

		expect(skusOf(result.current.selected)).toStrictEqual(['A-1', 'C-3']);
		expect(result.current.allState).toBe('indeterminate');

		act(() => result.current.select('B-2', true));
		expect(result.current.allState).toBe(true);

		act(() => result.current.select('A-1', false));
		expect(skusOf(result.current.selected)).toStrictEqual(['B-2', 'C-3']);
	});

	it('WHEN select all is ticked and then unticked THEN every loaded row is selected, then none', () => {
		const { result } = renderSelection([A, B]);

		act(() => result.current.selectAll(true));
		expect(skusOf(result.current.selected)).toStrictEqual(['A-1', 'B-2']);

		act(() => result.current.selectAll(false));
		expect(result.current.selected).toStrictEqual([]);
		expect(result.current.allState).toBe(false);
	});

	it('WHEN Load more adds rows under the same search and filters THEN the selection stays', () => {
		const { result, rerender } = renderSelection([A, B]);
		act(() => result.current.selectAll(true));

		rerender({ shown: [A, B, C], key: '{}' });

		expect(skusOf(result.current.selected)).toStrictEqual(['A-1', 'B-2']);
		expect(result.current.allState).toBe('indeterminate');
	});

	it.each([
		['the search', '{"q":"mug"}'],
		['a filter', '{"enrichment":["PENDING"]}'],
	])('WHEN %s changes THEN the selection empties', (_, nextKey) => {
		const { result, rerender } = renderSelection([A, B]);
		act(() => result.current.selectAll(true));

		rerender({ shown: [A, B], key: nextKey });

		expect(result.current.selected).toStrictEqual([]);
		expect(result.current.selectedSkus.size).toBe(0);
	});

	it('WHEN a sent product is deselected THEN only the others stay', () => {
		const { result } = renderSelection([A, B, C]);
		act(() => result.current.selectAll(true));

		act(() => result.current.deselect(['A-1', 'C-3']));

		expect(skusOf(result.current.selected)).toStrictEqual(['B-2']);
	});

	it('WHEN a refetch drops a selected product from the list THEN it is no longer selected for counting or sending', () => {
		const { result, rerender } = renderSelection([A, B]);
		act(() => result.current.selectAll(true));

		rerender({ shown: [B], key: '{}' });

		expect(skusOf(result.current.selected)).toStrictEqual(['B-2']);
		expect(result.current.allState).toBe(true);
	});
});
