'use client';

import { type DeadLetterErrorCode, useCountDeadLetters } from '@/entities/job';

import { rateLimitWait } from '@/shared/api';
import { API_ERROR_CODES } from '@/shared/config';
import { useRetryAfterWait } from '@/shared/lib/hooks';
import type { RelayError } from '@/shared/types';

type CountQuery = ReturnType<typeof useCountDeadLetters>;

export type ReasonCount = Pick<CountQuery, 'count' | 'isLoading'>;

interface UseReasonCountsReturn {
	counts: Record<DeadLetterErrorCode, ReasonCount>;
	error: RelayError | null;
	isRefreshing: boolean;
	waitSeconds: number;
	refreshAll: () => void;
	refresh: (errorCode: DeadLetterErrorCode) => void;
}

// A 429 that names its wait is the countdown's to show; one without a wait has only the error.
const cameWithWait = (error: RelayError | null): boolean =>
	error?.code === API_ERROR_CODES.TOO_MANY_REQUESTS &&
	(error.retryAfterSeconds ?? 0) > 0;

const useCountWait = ({ error }: CountQuery): number =>
	useRetryAfterWait(rateLimitWait(error), error?.requestId);

export function useReasonCounts(): UseReasonCountsReturn {
	const terminal = useCountDeadLetters({ errorCode: 'TERMINAL_FAILURE' });
	const exhausted = useCountDeadLetters({ errorCode: 'ATTEMPTS_EXHAUSTED' });
	const abandoned = useCountDeadLetters({ errorCode: 'DELIVERY_ABANDONED' });

	const waitSeconds = Math.max(
		useCountWait(terminal),
		useCountWait(exhausted),
		useCountWait(abandoned),
	);

	const byReason: Record<DeadLetterErrorCode, CountQuery> = {
		TERMINAL_FAILURE: terminal,
		ATTEMPTS_EXHAUSTED: exhausted,
		DELIVERY_ABANDONED: abandoned,
	};
	const queries = Object.values(byReason);

	return {
		counts: byReason,
		error:
			queries
				.map((query) => query.error)
				.find((error) => error !== null && !cameWithWait(error)) ?? null,
		isRefreshing: queries.some((query) => query.isFetching),
		waitSeconds,
		refreshAll: () => {
			for (const query of queries) query.refetch();
		},
		refresh: (errorCode) => {
			byReason[errorCode].refetch();
		},
	};
}
