'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { type Job, newestJob, useCancelJob, useJob } from '@/entities/job';

import { API_ERROR_CODES } from '@/shared/config';
import { useRetryAfterCountdown } from '@/shared/lib/hooks';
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
	const { cancelJob, isLoading } = useCancelJob();
	const { isBlocked, start: blockFor } = useRetryAfterCountdown();
	const [answer, setAnswer] = useState<Job | null>(null);
	const [staleJobId, setStaleJobId] = useState<string | null>(null);
	const [refetchRequests, setRefetchRequests] = useState(0);
	// Subscribed only after a refusal: one GET /jobs/:id per row would spend the shared rate limit.
	const { job: refetched, refetch } = useJob(
		staleJobId === job.id ? job.id : null,
	);
	const inFlight = useRef(false);

	// After the subscription starts: a job the page already holds must be fetched again, not reused.
	useEffect(() => {
		if (refetchRequests > 0) refetch();
	}, [refetchRequests, refetch]);

	const cancel = useCallback(async (): Promise<void> => {
		// isLoading turns true a render later: a second click before then must not send again.
		if (inFlight.current) return;
		inFlight.current = true;
		try {
			const result = await cancelJob(job.id);
			if (result.ok) {
				setAnswer(result.data);
				const outcome = cancelOutcome(result.data);
				if (outcome === 'cancelled') {
					toast.success(CANCEL_OUTCOME_COPY[outcome]);
				} else {
					toast.info(CANCEL_OUTCOME_COPY[outcome]);
				}
				return;
			}
			if (STALE_JOB_CODES.includes(result.error.code)) {
				setStaleJobId(job.id);
				setRefetchRequests((count) => count + 1);
			} else if (result.error.code === API_ERROR_CODES.TOO_MANY_REQUESTS) {
				blockFor(result.error.retryAfterSeconds);
			}
		} finally {
			inFlight.current = false;
		}
	}, [cancelJob, job.id, blockFor]);

	return {
		job: newestJob(job, answer, refetched),
		cancel,
		isCancelling: isLoading,
		isBlocked,
	};
}
