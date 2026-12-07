'use client';

import { useCallback } from 'react';

import { getErrorMessage, getRelayError } from '@/shared/api';
import type { Result } from '@/shared/types';
import { toast } from '@/shared/ui';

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
				if (error.kind !== 'network' && !handledCodes.includes(error.code)) {
					toast.error(getErrorMessage(caught));
				}
				return { ok: false, error };
			}
		},
		[mutate, handledCodes],
	);

	return { submitJob, isLoading };
}
