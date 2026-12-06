'use client';

import { useCallback } from 'react';

import { getErrorMessage, getRelayError } from '@/shared/api';
import type { Result } from '@/shared/types';
import { toast } from '@/shared/ui';

import { useCancelJobMutation } from '../api/job';
import type { Job } from './job';

const NO_HANDLED_CODES: readonly string[] = [];

interface UseCancelJobOptions {
	handledCodes?: readonly string[];
}

interface UseCancelJobReturn {
	cancelJob: (id: string) => Promise<Result<Job>>;
	isLoading: boolean;
}

export function useCancelJob({
	handledCodes = NO_HANDLED_CODES,
}: UseCancelJobOptions = {}): UseCancelJobReturn {
	const [mutate, { isLoading }] = useCancelJobMutation();

	const cancelJob = useCallback(
		async (id: string): Promise<Result<Job>> => {
			try {
				return { ok: true, data: await mutate(id).unwrap() };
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

	return { cancelJob, isLoading };
}
