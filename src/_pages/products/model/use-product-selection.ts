'use client';

import { useCallback, useMemo, useState } from 'react';

import type { Product } from '@/entities/product';

export type SelectAllState = boolean | 'indeterminate';

type Selection = { listKey: string; skus: ReadonlySet<string> };

const NONE: ReadonlySet<string> = new Set();

export interface UseProductSelectionReturn {
	selected: Product[];
	selectedSkus: ReadonlySet<string>;
	allState: SelectAllState;
	select: (sku: string, checked: boolean) => void;
	selectAll: (checked: boolean) => void;
	deselect: (skus: readonly string[]) => void;
	clear: () => void;
}

export function useProductSelection(
	products: readonly Product[],
	listKey: string,
): UseProductSelectionReturn {
	const [selection, setSelection] = useState<Selection>({
		listKey,
		skus: NONE,
	});
	// Another search or filter is another list, so a pick from the last one would act unseen.
	if (selection.listKey !== listKey) setSelection({ listKey, skus: NONE });
	const skus = selection.listKey === listKey ? selection.skus : NONE;

	// Loaded rows only: a product a refetch took out of the list is neither counted nor sent.
	const selected = useMemo(
		() => products.filter((product) => skus.has(product.sku)),
		[products, skus],
	);

	const select = useCallback((sku: string, checked: boolean): void => {
		setSelection((current) => {
			if (current.skus.has(sku) === checked) return current;
			const next = new Set(current.skus);
			if (checked) next.add(sku);
			else next.delete(sku);
			return { ...current, skus: next };
		});
	}, []);

	const selectAll = useCallback(
		(checked: boolean): void => {
			setSelection((current) => ({
				...current,
				skus: checked ? new Set(products.map((product) => product.sku)) : NONE,
			}));
		},
		[products],
	);

	const deselect = useCallback((gone: readonly string[]): void => {
		if (gone.length === 0) return;
		setSelection((current) => {
			const next = new Set(current.skus);
			for (const sku of gone) next.delete(sku);
			return next.size === current.skus.size
				? current
				: { ...current, skus: next };
		});
	}, []);

	const clear = useCallback((): void => {
		setSelection((current) => ({ ...current, skus: NONE }));
	}, []);

	const allState: SelectAllState =
		selected.length === 0
			? false
			: selected.length === products.length
				? true
				: 'indeterminate';

	return {
		selected,
		selectedSkus: skus,
		allState,
		select,
		selectAll,
		deselect,
		clear,
	};
}
