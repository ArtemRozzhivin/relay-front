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

// Never the cached answer. Subscribed while out: an invalidation meanwhile then refetches the entry
// rather than removing it from under the read, which would answer nothing.
const FRESH = { forceRefetch: true } as const;

type CountsRead = ReturnType<
	ReturnType<typeof jobApi.endpoints.getDeadLetterCounts.initiate>
>;

interface UseFetchDeadLetterCountsOptions {
	handledCodes?: readonly string[];
}

interface FetchDeadLetterCountsOptions {
	toastFailure?: boolean;
}

interface UseFetchDeadLetterCountsReturn {
	fetchDeadLetterCounts: (
		filter: DeadLetterCountsFilter,
		options?: FetchDeadLetterCountsOptions,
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
			{ toastFailure = true }: FetchDeadLetterCountsOptions = {},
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
			const failed = (caught: unknown): Result<DeadLetterCounts> => {
				const error = getRelayError(caught);
				if (toastFailure) {
					toastRequestFailure(error, {
						handledCodes,
						toastNetworkFailure: true,
					});
				}
				return { ok: false, error };
			};
			try {
				// Undefined when a joined read holds no subscription and its entry was removed meanwhile.
				const counts: DeadLetterCounts | undefined = await read.unwrap();
				return counts === undefined ? failed(null) : { ok: true, data: counts };
			} catch (caught) {
				return failed(caught);
			} finally {
				if (running === undefined) read.unsubscribe();
			}
		},
		[dispatch, handledCodes],
	);

	return { fetchDeadLetterCounts };
}
