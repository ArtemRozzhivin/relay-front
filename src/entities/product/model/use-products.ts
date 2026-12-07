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
	error: RelayError | null;
	refetch: () => void;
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

	const refetchAll = useCallback(() => {
		void refetch();
	}, [refetch]);

	return {
		products,
		hasMore: hasNextPage,
		loadMore,
		isLoading: currentData === undefined && isFetching,
		isLoadingMore: isFetchingNextPage,
		error: error ? getRelayError(error) : null,
		refetch: refetchAll,
	};
}
