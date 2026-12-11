'use client';

import { useCallback, useEffect, useState } from 'react';

import { API_ERROR_CODES } from '@/shared/config';
import { useRetryAfterCountdown, useSingleFlight } from '@/shared/lib/hooks';
import type { Result } from '@/shared/types';

import { newestJob } from '../lib/newest-job';
import type { Job } from './job';
import { useJob } from './use-job';

interface UseJobActionReturn<TAction extends string> {
	job: Job;
	run: (
		action: TAction,
		send: () => Promise<Result<Job>>,
	) => Promise<Result<Job> | undefined>;
	pending: TAction | null;
	isBlocked: boolean;
}

/**
 * The rules a cancel or a retry share: one request at a time, none while a `429` wait runs, the
 * answer shown at once, and one forced `GET /jobs/:id` after a refusal in `staleCodes`. `job` is
 * the newest of the job passed in, the answer and that refetch. `run` resolves `undefined` when it
 * ignores a press. `staleCodes` must keep its identity between renders.
 */
export function useJobAction<TAction extends string>(
	job: Job,
	staleCodes: readonly string[],
): UseJobActionReturn<TAction> {
	const { isBlocked, start: blockFor } = useRetryAfterCountdown();
	const { pending, run: runOnce } = useSingleFlight<TAction>(isBlocked);
	const [answer, setAnswer] = useState<Job | null>(null);
	const [staleJobId, setStaleJobId] = useState<string | null>(null);
	const [refetchRequests, setRefetchRequests] = useState(0);
	// Subscribed only after a refusal: one GET /jobs/:id per row would spend the shared rate limit.
	const { job: refetched, refetch } = useJob(
		staleJobId === job.id ? job.id : null,
	);

	// After the subscription starts: a job the page already holds must be fetched again, not reused.
	useEffect(() => {
		if (refetchRequests > 0) refetch();
	}, [refetchRequests, refetch]);

	const run = useCallback(
		(action: TAction, send: () => Promise<Result<Job>>) =>
			runOnce(action, async () => {
				const result = await send();
				if (result.ok) {
					setAnswer(result.data);
				} else if (staleCodes.includes(result.error.code)) {
					setStaleJobId(job.id);
					setRefetchRequests((count) => count + 1);
				} else if (result.error.code === API_ERROR_CODES.TOO_MANY_REQUESTS) {
					blockFor(result.error.retryAfterSeconds);
				}
				return result;
			}),
		[runOnce, staleCodes, job.id, blockFor],
	);

	return {
		job: newestJob(job, answer, refetched),
		run,
		pending,
		isBlocked,
	};
}
