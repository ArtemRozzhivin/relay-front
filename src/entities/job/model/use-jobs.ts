'use client';

import { useMemo } from 'react';

import { getRelayError } from '@/shared/api';
import { compactParams } from '@/shared/lib';
import type { RelayError } from '@/shared/types';

import { useGetJobsInfiniteQuery } from '../api/job';
import type { GetJobsFilters } from './get-jobs';
import type { Job } from './job';

interface UseJobsOptions {
	limit?: number;
	refetchOnMountOrArgChange?: boolean;
}

interface UseJobsReturn {
	jobs: Job[];
	hasMore: boolean;
	loadMore: () => void;
	hasData: boolean;
	isLoading: boolean;
	isLoadingMore: boolean;
	isRefreshing: boolean;
	error: RelayError | null;
	refetch: () => Promise<void>;
}

export function useJobs(
	filters: GetJobsFilters = {},
	{ limit, refetchOnMountOrArgChange = false }: UseJobsOptions = {},
): UseJobsReturn {
	const {
		currentData,
		hasNextPage,
		fetchNextPage,
		isFetching,
		isFetchingNextPage,
		error,
		refetch,
	} = useGetJobsInfiniteQuery(compactParams({ ...filters, limit }), {
		refetchOnMountOrArgChange,
	});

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
		// A failed refresh keeps the rows already read, so this stays true through it.
		hasData: currentData !== undefined,
		// currentData, not data: after a filter change the old filter's rows must not pass for the new one's.
		isLoading: currentData === undefined && isFetching,
		isLoadingMore: isFetchingNextPage,
		isRefreshing: isFetching && !isFetchingNextPage,
		error: error ? getRelayError(error) : null,
		refetch: async () => {
			await refetch();
		},
	};
}
