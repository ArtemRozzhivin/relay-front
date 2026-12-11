'use client';

import { useCallback } from 'react';

import { getRelayError, toastRequestFailure } from '@/shared/api';
import type { Result } from '@/shared/types';

import { useSubmitJobMutation } from '../api/job';
import type { SubmitJobArgs, SubmittedJob } from './submit-job';

const NO_HANDLED_CODES: readonly string[] = [];

interface UseSubmitJobOptions {
	handledCodes?: readonly string[];
}

interface UseSubmitJobReturn {
	submitJob: (args: SubmitJobArgs) => Promise<Result<SubmittedJob>>;
	isLoading: boolean;
}

export function useSubmitJob({
	handledCodes = NO_HANDLED_CODES,
}: UseSubmitJobOptions = {}): UseSubmitJobReturn {
	const [mutate, { isLoading }] = useSubmitJobMutation();

	const submitJob = useCallback(
		async (args: SubmitJobArgs): Promise<Result<SubmittedJob>> => {
			try {
				return { ok: true, data: await mutate(args).unwrap() };
			} catch (caught) {
				const error = getRelayError(caught);
				toastRequestFailure(error, { handledCodes });
				return { ok: false, error };
			}
		},
		[mutate, handledCodes],
	);

	return { submitJob, isLoading };
}
