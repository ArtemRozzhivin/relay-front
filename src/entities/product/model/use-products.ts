'use client';

import { useCallback, useMemo, useState } from 'react';
import type { InfiniteData } from '@reduxjs/toolkit/query';

import { getRelayError } from '@/shared/api';
import type { RelayError } from '@/shared/types';

import {
	type GetProductsArgs,
	useGetProductsInfiniteQuery,
} from '../api/product';
import type { ProductPage } from './get-products';
import type { Product } from './product';

type ProductsData = InfiniteData<ProductPage, string | null>;

type KeptList = { data: ProductsData; limit: number | undefined };

interface UseProductsReturn {
	products: Product[];
	total: number | null;
	hasMore: boolean;
	loadMore: () => void;
	isLoading: boolean;
	isReplacing: boolean;
	isLoadingMore: boolean;
	isRefreshing: boolean;
	error: RelayError | null;
	refetch: () => Promise<void>;
}

const hasItems = (data: ProductsData): boolean =>
	data.pages.some((page) => page.items.length > 0);

export function useProducts(args: GetProductsArgs = {}): UseProductsReturn {
	const {
		currentData,
		hasNextPage,
		fetchNextPage,
		isFetching,
		isFetchingNextPage,
		error,
		refetch,
	} = useGetProductsInfiniteQuery(args);
	const [kept, setKept] = useState<KeptList | null>(null);

	// A new search keeps the rows on screen until its answer comes, so a focused row isn't removed
	// before then; another page size's pages never pass for this one's, and a failure shows no rows.
	const previous =
		isFetching && kept !== null && kept.limit === args.limit
			? kept.data
			: undefined;
	const data = currentData ?? previous;
	const keepable = data !== undefined && hasItems(data) ? data : undefined;
	if (keepable !== kept?.data) {
		setKept(
			keepable === undefined ? null : { data: keepable, limit: args.limit },
		);
	}

	const products = useMemo(
		() => data?.pages.flatMap((page) => page.items) ?? [],
		[data],
	);

	// The last page is the newest answer: an import may have changed the count since the first.
	const total = currentData?.pages.at(-1)?.total ?? null;

	const loadMore = useCallback(() => {
		void fetchNextPage();
	}, [fetchNextPage]);

	// Settles once every loaded page is back, or the refetch failed; it never rejects.
	const refetchAll = useCallback(async (): Promise<void> => {
		try {
			const settled = await refetch();
			// RTK skips a refetch while a Load more is in flight, and a Load more re-signs only its page.
			if (settled.direction === 'forward') await refetch();
		} catch {
			// RTK throws only when the query never started: there is nothing to wait for.
		}
	}, [refetch]);

	return {
		products,
		total,
		hasMore: hasNextPage,
		loadMore,
		isLoading: data === undefined && isFetching,
		isReplacing: currentData === undefined && data !== undefined,
		isLoadingMore: isFetchingNextPage,
		isRefreshing: isFetching && !isFetchingNextPage,
		error: error ? getRelayError(error) : null,
		refetch: refetchAll,
	};
}
