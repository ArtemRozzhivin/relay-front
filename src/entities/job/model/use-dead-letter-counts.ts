'use client';

import { getRelayError } from '@/shared/api';
import type { RelayError } from '@/shared/types';

import { useGetDeadLetterCountsQuery } from '../api/job';
import {
	type DeadLetterCounts,
	type DeadLetterCountsFilter,
	deadLetterCountsFilter,
} from './get-dead-letter-counts';

interface UseDeadLetterCountsReturn {
	counts: DeadLetterCounts | undefined;
	isLoading: boolean;
	isFetching: boolean;
	error: RelayError | null;
	refetch: () => void;
}

interface UseDeadLetterCountsOptions {
	refetchOnMount?: boolean;
}

export function useDeadLetterCounts(
	filter: DeadLetterCountsFilter = {},
	{ refetchOnMount = false }: UseDeadLetterCountsOptions = {},
): UseDeadLetterCountsReturn {
	const { currentData, isFetching, error, refetch } =
		useGetDeadLetterCountsQuery(deadLetterCountsFilter(filter), {
			refetchOnMountOrArgChange: refetchOnMount,
		});

	return {
		// currentData, not data: after a filter change the old filter's counts must not pass for the new one's.
		counts: currentData,
		isLoading: currentData === undefined && isFetching,
		isFetching,
		error: error ? getRelayError(error) : null,
		refetch: () => {
			void refetch();
		},
	};
}
