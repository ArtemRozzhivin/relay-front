'use client';

import { useMemo } from 'react';

import { getRelayError } from '@/shared/api';
import { compactParams } from '@/shared/lib';
import type { RelayError } from '@/shared/types';

import { useGetDeadLettersInfiniteQuery } from '../api/job';
import type { DeadLetterFilter } from './dead-letter-filter';
import type { Job } from './job';

interface UseDeadLettersOptions {
	limit?: number;
}

interface UseDeadLettersReturn {
	jobs: Job[];
	hasMore: boolean;
	loadMore: () => void;
	isLoading: boolean;
	isLoadingMore: boolean;
	isRefreshing: boolean;
	isFetching: boolean;
	error: RelayError | null;
	refetch: () => void;
}

export function useDeadLetters(
	filter: DeadLetterFilter = {},
	{ limit }: UseDeadLettersOptions = {},
): UseDeadLettersReturn {
	const {
		currentData,
		hasNextPage,
		fetchNextPage,
		isFetching,
		isFetchingNextPage,
		error,
		refetch,
	} = useGetDeadLettersInfiniteQuery(compactParams({ ...filter, limit }));

	const jobs = useMemo(
		() => currentData?.pages.flatMap((page) => page.items) ?? [],
		[currentData],
	);

	return {
		jobs,
		hasMore: hasNextPage,
		loadMore: () => {
			void fetchNextPage();
		},
		// currentData, not data: after a filter change the old filter's rows must not pass for the new one's.
		isLoading: currentData === undefined && isFetching,
		isLoadingMore: isFetchingNextPage,
		isRefreshing: isFetching && !isFetchingNextPage,
		isFetching,
		error: error ? getRelayError(error) : null,
		refetch: () => {
			void refetch();
		},
	};
}
