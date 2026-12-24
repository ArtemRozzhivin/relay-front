'use client';

import {
	type DeadLetterCountsFilter,
	type DeadLetterErrorCode,
	useDeadLetterCounts,
} from '@/entities/job';

import { rateLimitWait } from '@/shared/api';
import { API_ERROR_CODES } from '@/shared/config';
import { useRetryAfterWait } from '@/shared/lib/hooks';
import type { RelayError } from '@/shared/types';

export type ReasonCount = { count: number | undefined; isLoading: boolean };

interface UseReasonCountsReturn {
	counts: Record<DeadLetterErrorCode, ReasonCount>;
	total: number | undefined;
	error: RelayError | null;
	isRefreshing: boolean;
	waitSeconds: number;
	refresh: () => void;
}

// A 429 that names its wait is the countdown's to show; one without a wait has only the error.
const cameWithWait = (error: RelayError | null): boolean =>
	error?.code === API_ERROR_CODES.TOO_MANY_REQUESTS &&
	(error.retryAfterSeconds ?? 0) > 0;

export function useReasonCounts(
	filter: DeadLetterCountsFilter,
): UseReasonCountsReturn {
	// The unfiltered counts stay cached under the sidebar's badge; the page reads them afresh all the same.
	const { counts, isLoading, isFetching, error, refetch } = useDeadLetterCounts(
		filter,
		{ refetchOnMount: true },
	);
	const waitSeconds = useRetryAfterWait(rateLimitWait(error), error?.requestId);
	const reason = (code: DeadLetterErrorCode): ReasonCount => ({
		count: counts?.byErrorCode[code],
		isLoading,
	});

	return {
		counts: {
			TERMINAL_FAILURE: reason('TERMINAL_FAILURE'),
			ATTEMPTS_EXHAUSTED: reason('ATTEMPTS_EXHAUSTED'),
			DELIVERY_ABANDONED: reason('DELIVERY_ABANDONED'),
		},
		total: counts?.total,
		error: cameWithWait(error) ? null : error,
		isRefreshing: isFetching,
		waitSeconds,
		refresh: refetch,
	};
}
