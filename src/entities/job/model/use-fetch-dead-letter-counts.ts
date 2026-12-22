'use client';

import { useCallback } from 'react';
import { useDispatch } from 'react-redux';
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';

import { getRelayError, toastRequestFailure } from '@/shared/api';
import type { Result } from '@/shared/types';

import { jobApi } from '../api/job';
import {
	type DeadLetterCounts,
	type DeadLetterCountsFilter,
	deadLetterCountsFilter,
} from './get-dead-letter-counts';

const NO_HANDLED_CODES: readonly string[] = [];

// Never the cached answer, and no subscription left behind to refetch on every dead-letter change.
const FRESH = { subscribe: false, forceRefetch: true } as const;

type CountsRead = ReturnType<
	ReturnType<typeof jobApi.endpoints.getDeadLetterCounts.initiate>
>;

interface UseFetchDeadLetterCountsOptions {
	handledCodes?: readonly string[];
}

interface UseFetchDeadLetterCountsReturn {
	fetchDeadLetterCounts: (
		filter: DeadLetterCountsFilter,
	) => Promise<Result<DeadLetterCounts>>;
}

// Read on a click, like a mutation: it toasts the failures its caller doesn't handle, a network one too,
// since the error middleware sees only mutations.
export function useFetchDeadLetterCounts({
	handledCodes = NO_HANDLED_CODES,
}: UseFetchDeadLetterCountsOptions = {}): UseFetchDeadLetterCountsReturn {
	const dispatch =
		useDispatch<ThunkDispatch<unknown, unknown, UnknownAction>>();

	const fetchDeadLetterCounts = useCallback(
		async (
			filter: DeadLetterCountsFilter,
		): Promise<Result<DeadLetterCounts>> => {
			const arg = deadLetterCountsFilter(filter);
			// Joined, not started again: RTK counts a skipped read as one that ended, which can run a
			// delayed invalidation while this one is still out. Cast: the thunk's type allows an infinite query.
			const running = dispatch(
				jobApi.util.getRunningQueryThunk('getDeadLetterCounts', arg),
			) as CountsRead | undefined;
			const read =
				running ??
				dispatch(jobApi.endpoints.getDeadLetterCounts.initiate(arg, FRESH));
			try {
				const counts = await read.unwrap();
				return { ok: true, data: counts };
			} catch (caught) {
				const error = getRelayError(caught);
				toastRequestFailure(error, { handledCodes, toastNetworkFailure: true });
				return { ok: false, error };
			}
		},
		[dispatch, handledCodes],
	);

	return { fetchDeadLetterCounts };
}
