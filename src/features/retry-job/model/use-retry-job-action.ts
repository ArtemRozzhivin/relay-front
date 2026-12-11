'use client';

import { useCallback } from 'react';

import { type Job, useJobAction, useRetryJob } from '@/entities/job';

import { API_ERROR_CODES } from '@/shared/config';
import { toast } from '@/shared/ui';

import {
	FINISHED_PIPELINE_BATCH_NOTE,
	RETRY_MODE_COPY,
	type RetryMode,
} from '../config';
import { isPipelineBatch } from '../lib';

const STALE_JOB_CODES: readonly string[] = [
	API_ERROR_CODES.JOB_NOT_DEAD_LETTERED,
	API_ERROR_CODES.JOB_NOT_FOUND,
];

interface UseRetryJobActionReturn {
	job: Job;
	retry: (mode: RetryMode) => Promise<void>;
	pendingMode: RetryMode | null;
	isBlocked: boolean;
}

export function useRetryJobAction(job: Job): UseRetryJobActionReturn {
	const { retryJob } = useRetryJob();
	const {
		job: current,
		run,
		pending,
		isBlocked,
	} = useJobAction<RetryMode>(job, STALE_JOB_CODES);

	const retry = useCallback(
		async (mode: RetryMode): Promise<void> => {
			const result = await run(mode, () =>
				retryJob(
					mode === 'start' ? { id: job.id, from: 'start' } : { id: job.id },
				),
			);
			if (!result?.ok) return;
			toast.success(
				RETRY_MODE_COPY[mode].queued,
				isPipelineBatch(result.data)
					? { description: FINISHED_PIPELINE_BATCH_NOTE }
					: undefined,
			);
		},
		[run, retryJob, job.id],
	);

	return {
		job: current,
		retry,
		pendingMode: pending,
		isBlocked,
	};
}
