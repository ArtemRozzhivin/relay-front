'use client';

import { useEffect } from 'react';

import { type DeadLetterErrorCode, useCountDeadLetters } from '@/entities/job';

import { API_ERROR_CODES } from '@/shared/config';
import { useRetryAfterCountdown } from '@/shared/lib/hooks';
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

const isRateLimited = (error: RelayError | null): boolean =>
	error?.code === API_ERROR_CODES.TOO_MANY_REQUESTS;

function useWaitOutRateLimit(
	{ isFetching, error }: CountQuery,
	waitOut: (seconds: number | null) => void,
): void {
	// Null while a request is on its way, so each 429 that settles starts the wait once.
	const retryAfter =
		!isFetching && isRateLimited(error)
			? (error?.retryAfterSeconds ?? null)
			: null;

	useEffect(() => {
		if (retryAfter !== null) waitOut(retryAfter);
	}, [retryAfter, waitOut]);
}

export function useReasonCounts(): UseReasonCountsReturn {
	const terminal = useCountDeadLetters({ errorCode: 'TERMINAL_FAILURE' });
	const exhausted = useCountDeadLetters({ errorCode: 'ATTEMPTS_EXHAUSTED' });
	const abandoned = useCountDeadLetters({ errorCode: 'DELIVERY_ABANDONED' });
	const { remaining: waitSeconds, start: waitOut } = useRetryAfterCountdown();

	useWaitOutRateLimit(terminal, waitOut);
	useWaitOutRateLimit(exhausted, waitOut);
	useWaitOutRateLimit(abandoned, waitOut);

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
				.find((error) => error !== null && !isRateLimited(error)) ?? null,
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
