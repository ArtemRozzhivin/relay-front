'use client';

import { useState } from 'react';
import { createParser, useQueryState } from 'nuqs';

import { toProductSearch } from '@/entities/product';

import { useDebouncedCallback } from '@/shared/lib/hooks';

// About the pause between two keys of one word: a word typed at speed asks the list once.
const SEARCH_DELAY_MS = 300;

const parseAsProductSearch = createParser({
	parse: toProductSearch,
	serialize: (search: string) => search,
});

interface UseProductsSearchReturn {
	input: string;
	search: string | null;
	change: (text: string) => void;
	submit: () => void;
	clear: () => void;
}

export function useProductsSearch(): UseProductsSearchReturn {
	const [search, setSearch] = useQueryState('q', parseAsProductSearch);
	const [input, setInput] = useState(search ?? '');
	// The search this field last wrote: only an address changed elsewhere rewrites what is typed.
	const [written, setWritten] = useState(search);

	if (search !== written) {
		setWritten(search);
		setInput(search ?? '');
	}

	const apply = (text: string): void => {
		const next = toProductSearch(text);
		setWritten(next);
		void setSearch(next);
	};
	const delayedApply = useDebouncedCallback(apply, SEARCH_DELAY_MS);

	return {
		input,
		search,
		change: (text) => {
			setInput(text);
			delayedApply.run(text);
		},
		submit: delayedApply.flush,
		clear: () => {
			delayedApply.cancel();
			setInput('');
			apply('');
		},
	};
}
