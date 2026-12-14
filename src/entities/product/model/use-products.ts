'use client';

import { useCallback, useMemo } from 'react';

import { getRelayError } from '@/shared/api';
import type { RelayError } from '@/shared/types';

import {
	type GetProductsArgs,
	useGetProductsInfiniteQuery,
} from '../api/product';
import type { Product } from './product';

interface UseProductsReturn {
	products: Product[];
	hasMore: boolean;
	loadMore: () => void;
	isLoading: boolean;
	isLoadingMore: boolean;
	isRefreshing: boolean;
	error: RelayError | null;
	refetch: () => Promise<void>;
}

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

	// currentData, not data: when the limit changes, the previous limit's pages must not show.
	const products = useMemo(
		() => currentData?.pages.flatMap((page) => page.items) ?? [],
		[currentData],
	);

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
		hasMore: hasNextPage,
		loadMore,
		isLoading: currentData === undefined && isFetching,
		isLoadingMore: isFetchingNextPage,
		isRefreshing: isFetching && !isFetchingNextPage,
		error: error ? getRelayError(error) : null,
		refetch: refetchAll,
	};
}
