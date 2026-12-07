'use client';

import { useCallback } from 'react';

import { getErrorMessage, getRelayError } from '@/shared/api';
import type { Result } from '@/shared/types';
import { toast } from '@/shared/ui';

import { useRetryJobMutation } from '../api/job';
import type { Job } from './job';
import type { RetryJobArgs } from './retry-job';

const NO_HANDLED_CODES: readonly string[] = [];

interface UseRetryJobOptions {
	handledCodes?: readonly string[];
}

interface UseRetryJobReturn {
	retryJob: (args: RetryJobArgs) => Promise<Result<Job>>;
	isLoading: boolean;
}

export function useRetryJob({
	handledCodes = NO_HANDLED_CODES,
}: UseRetryJobOptions = {}): UseRetryJobReturn {
	const [mutate, { isLoading }] = useRetryJobMutation();

	const retryJob = useCallback(
		async (args: RetryJobArgs): Promise<Result<Job>> => {
			try {
				return { ok: true, data: await mutate(args).unwrap() };
			} catch (caught) {
				const error = getRelayError(caught);
				if (error.kind !== 'network' && !handledCodes.includes(error.code)) {
					toast.error(getErrorMessage(caught));
				}
				return { ok: false, error };
			}
		},
		[mutate, handledCodes],
	);

	return { retryJob, isLoading };
}
