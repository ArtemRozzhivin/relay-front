'use client';

import { useEffect, useState } from 'react';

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

// The countdown stands in for a rate limit with a wait; one without a wait has only the error.
const hasWait = (error: RelayError | null): boolean =>
	isRateLimited(error) && (error?.retryAfterSeconds ?? 0) > 0;

function useRateLimitWait({ isFetching, error }: CountQuery): number {
	const { remaining, start, reset } = useRetryAfterCountdown();
	// The cache keeps a 429 after the page closes, and RTK stamps no time on a failure. Each answer
	// has its own requestId: only one unlike the answer cached at mount came while the page is open.
	const [cachedRequestId] = useState(error?.requestId);
	const limit =
		!isFetching && isRateLimited(error) && error?.requestId !== cachedRequestId
			? error
			: null;
	const limitedBy = limit?.requestId;
	const retryAfter = limit?.retryAfterSeconds ?? null;
	const hasSucceeded = remaining > 0 && error === null;

	// Keyed on the answer too, so each 429 starts its wait once, even one that answers as fast as
	// the render that would have shown it on its way.
	useEffect(() => {
		if (retryAfter !== null) start(retryAfter);
	}, [limitedBy, retryAfter, start]);

	useEffect(() => {
		if (hasSucceeded) reset();
	}, [hasSucceeded, reset]);

	return remaining;
}

export function useReasonCounts(): UseReasonCountsReturn {
	const terminal = useCountDeadLetters({ errorCode: 'TERMINAL_FAILURE' });
	const exhausted = useCountDeadLetters({ errorCode: 'ATTEMPTS_EXHAUSTED' });
	const abandoned = useCountDeadLetters({ errorCode: 'DELIVERY_ABANDONED' });

	const waitSeconds = Math.max(
		useRateLimitWait(terminal),
		useRateLimitWait(exhausted),
		useRateLimitWait(abandoned),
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
				.find((error) => error !== null && !hasWait(error)) ?? null,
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
