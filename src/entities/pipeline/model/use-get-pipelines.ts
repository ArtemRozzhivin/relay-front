'use client';

import { useMemo } from 'react';

import { getRelayError } from '@/shared/api';
import { compactParams } from '@/shared/lib';
import type { RelayError } from '@/shared/types';

import { useGetPipelinesInfiniteQuery } from '../api/pipeline';
import type { GetPipelinesFilters } from './get-pipelines';
import type { Pipeline } from './pipeline';

interface UseGetPipelinesOptions {
	limit?: number;
}

interface UseGetPipelinesReturn {
	items: Pipeline[];
	hasMore: boolean;
	loadMore: () => void;
	isLoading: boolean;
	isLoadingMore: boolean;
	isRefreshing: boolean;
	error: RelayError | null;
	refetch: () => void;
}

export function useGetPipelines(
	filters: GetPipelinesFilters = {},
	{ limit }: UseGetPipelinesOptions = {},
): UseGetPipelinesReturn {
	const {
		currentData,
		hasNextPage,
		fetchNextPage,
		isFetching,
		isFetchingNextPage,
		error,
		refetch,
	} = useGetPipelinesInfiniteQuery(compactParams({ ...filters, limit }));

	const items = useMemo(
		() => currentData?.pages.flatMap((page) => page.items) ?? [],
		[currentData],
	);

	return {
		items,
		hasMore: hasNextPage,
		loadMore: () => {
			void fetchNextPage();
		},
		// currentData, not data: after an argument change the old argument's rows must not pass for the new one's.
		isLoading: currentData === undefined && isFetching,
		isLoadingMore: isFetchingNextPage,
		isRefreshing: isFetching && !isFetchingNextPage,
		error: error ? getRelayError(error) : null,
		refetch: () => {
			void refetch();
		},
	};
}
