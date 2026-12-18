'use client';

import { useDeferredValue, useState } from 'react';
import { createParser, useQueryState } from 'nuqs';

import { type GetProductsFilters, toProductSearch } from '@/entities/product';

import { useDebouncedCallback } from '@/shared/lib/hooks';

import { PRODUCTS_SEARCH_DELAY_MS } from '../config';

const parseAsProductSearch = createParser({
	parse: toProductSearch,
	serialize: (search: string) => search,
});

interface UseProductsSearchReturn {
	input: string;
	filters: GetProductsFilters;
	hasSearch: boolean;
	change: (text: string) => void;
	submit: () => void;
	clear: () => void;
}

export function useProductsSearch(): UseProductsSearchReturn {
	const [search, setSearch] = useQueryState('q', parseAsProductSearch);
	const [input, setInput] = useState(search ?? '');
	// The search this field last wrote: only an address changed elsewhere rewrites what is typed.
	const [written, setWritten] = useState(search);
	// The list follows in a deferred render, so a cached list of many pages never holds up a key or a click.
	const listSearch = useDeferredValue(search);

	if (search !== written) {
		setWritten(search);
		setInput(search ?? '');
	}

	const apply = (text: string): void => {
		const next = toProductSearch(text);
		setWritten(next);
		void setSearch(next);
	};
	const delayedApply = useDebouncedCallback(
		(text: string, typedOver: string | null) => {
			// The address changed elsewhere meanwhile and rewrote the field: the text typed went with it.
			if (typedOver === written) apply(text);
		},
		PRODUCTS_SEARCH_DELAY_MS,
	);

	return {
		input,
		filters: { q: listSearch ?? undefined },
		hasSearch: listSearch !== null,
		change: (text) => {
			setInput(text);
			delayedApply.run(text, written);
		},
		submit: delayedApply.flush,
		clear: () => {
			delayedApply.cancel();
			setInput('');
			apply('');
		},
	};
}
