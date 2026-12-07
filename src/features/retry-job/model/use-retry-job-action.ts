'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { type Job, newestJob, useJob, useRetryJob } from '@/entities/job';

import { API_ERROR_CODES } from '@/shared/config';
import { useRetryAfterCountdown } from '@/shared/lib/hooks';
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
	const { isBlocked, start: blockFor } = useRetryAfterCountdown();
	const [pendingMode, setPendingMode] = useState<RetryMode | null>(null);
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

	const retry = useCallback(
		async (mode: RetryMode): Promise<void> => {
			// The pending state lands a render later: a second click before then must not send again.
			if (inFlight.current) return;
			inFlight.current = true;
			setPendingMode(mode);
			try {
				const result = await retryJob(
					mode === 'start' ? { id: job.id, from: 'start' } : { id: job.id },
				);
				if (result.ok) {
					setAnswer(result.data);
					toast.success(
						RETRY_MODE_COPY[mode].queued,
						isPipelineBatch(result.data)
							? { description: FINISHED_PIPELINE_BATCH_NOTE }
							: undefined,
					);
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
				setPendingMode(null);
			}
		},
		[retryJob, job.id, blockFor],
	);

	return {
		job: newestJob(job, answer, refetched),
		retry,
		pendingMode,
		isBlocked,
	};
}
