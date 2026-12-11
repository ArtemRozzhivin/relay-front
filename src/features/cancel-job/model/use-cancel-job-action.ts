'use client';

import { useCallback } from 'react';

import { type Job, useCancelJob, useJobAction } from '@/entities/job';

import { API_ERROR_CODES } from '@/shared/config';
import { toast } from '@/shared/ui';

import { CANCEL_OUTCOME_COPY } from '../config';
import { cancelOutcome } from '../lib';

const STALE_JOB_CODES: readonly string[] = [
	API_ERROR_CODES.JOB_ALREADY_FINISHED,
	API_ERROR_CODES.JOB_NOT_FOUND,
];

interface UseCancelJobActionReturn {
	job: Job;
	cancel: () => Promise<void>;
	isCancelling: boolean;
	isBlocked: boolean;
}

export function useCancelJobAction(job: Job): UseCancelJobActionReturn {
	const { cancelJob } = useCancelJob();
	const {
		job: current,
		run,
		pending,
		isBlocked,
	} = useJobAction<'cancel'>(job, STALE_JOB_CODES);

	const cancel = useCallback(async (): Promise<void> => {
		const result = await run('cancel', () => cancelJob(job.id));
		if (!result?.ok) return;
		const outcome = cancelOutcome(result.data);
		if (outcome === 'cancelled') {
			toast.success(CANCEL_OUTCOME_COPY[outcome]);
		} else {
			toast.info(CANCEL_OUTCOME_COPY[outcome]);
		}
	}, [run, cancelJob, job.id]);

	return {
		job: current,
		cancel,
		isCancelling: pending !== null,
		isBlocked,
	};
}
