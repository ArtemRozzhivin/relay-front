'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { useFetchDeadLetterCounts, useRetryDeadLetters } from '@/entities/job';

import { API_ERROR_CODES } from '@/shared/config';
import { useRetryAfterCountdown, useSingleFlight } from '@/shared/lib/hooks';
import type { DistributiveOmit, RelayError } from '@/shared/types';

import { fixRedriveWindow } from '../lib';
import {
	type FixedRedriveFilter,
	type RedriveFilter,
	redriveFilterKey,
	type RedriveOutcome,
} from './redrive-filter';

const LOOP_LIMIT = 500;

const HANDLED_CODES: readonly string[] = [API_ERROR_CODES.TOO_MANY_REQUESTS];

// Null when no Retry-After could be read: there is no wait to count down.
export type RedriveRateLimit = { retryAfterSeconds: number | null };

type Run =
	| { phase: 'idle' }
	| { phase: 'counting' | 'nothing'; key: string }
	| { phase: 'limited'; key: string; rateLimit: RedriveRateLimit }
	| {
			phase: 'confirming';
			key: string;
			request: FixedRedriveFilter;
			remaining: number;
	  }
	| {
			phase: 'running';
			key: string;
			request: FixedRedriveFilter;
			redriven: number;
	  }
	| {
			phase: 'stopped';
			key: string;
			request: FixedRedriveFilter;
			redriven: number;
			rateLimit: RedriveRateLimit | null;
	  }
	| { phase: 'done'; key: string; redriven: number }
	| { phase: 'caps-full'; key: string; redriven: number; remaining: number };

export type RedriveView = DistributiveOmit<Run, 'key' | 'request'>;

const IDLE: Run = { phase: 'idle' };

const isSending = (run: Run): boolean =>
	run.phase === 'counting' || run.phase === 'running';

interface UseRedriveDeadLettersOptions {
	filter: RedriveFilter;
	onFinished?: (outcome: RedriveOutcome) => void;
}

interface UseRedriveDeadLettersReturn {
	view: RedriveView;
	isSending: boolean;
	isRunning: boolean;
	waitSeconds: number;
	start: () => Promise<void>;
	confirm: () => Promise<void>;
	dismiss: () => void;
	resume: () => Promise<void>;
}

export function useRedriveDeadLetters({
	filter,
	onFinished,
}: UseRedriveDeadLettersOptions): UseRedriveDeadLettersReturn {
	const { retryDeadLetters } = useRetryDeadLetters({
		handledCodes: HANDLED_CODES,
	});
	const { fetchDeadLetterCounts } = useFetchDeadLetterCounts({
		handledCodes: HANDLED_CODES,
	});
	const {
		remaining: waitSeconds,
		isBlocked,
		start: waitOut,
	} = useRetryAfterCountdown();
	const { run: runOnce, isMounted } = useSingleFlight<'check' | 'loop'>(
		isBlocked,
	);
	const [run, setRun] = useState<Run>(IDLE);
	const key = redriveFilterKey(filter);
	const onFinishedRef = useRef(onFinished);

	useEffect(() => {
		onFinishedRef.current = onFinished;
	}, [onFinished]);

	// A run belongs to the filter it started with; one still sending carries on.
	if (run.phase !== 'idle' && run.key !== key && !isSending(run)) {
		setRun(IDLE);
	}

	const loop = useCallback(
		async (
			runKey: string,
			request: FixedRedriveFilter,
			redrivenBefore: number,
		): Promise<void> => {
			await runOnce('loop', async () => {
				let redriven = redrivenBefore;
				let rateLimit: RedriveRateLimit | null = null;
				setRun({ phase: 'running', key: runKey, request, redriven });

				for (;;) {
					const result = await retryDeadLetters({
						...request,
						limit: LOOP_LIMIT,
						dryRun: false,
					});
					if (result.ok) redriven += result.data.redriven;
					// Unmounted: send nothing more. Hidden under cacheComponents (off here): come back stopped.
					if (!isMounted()) break;

					if (!result.ok) {
						if (result.error.code === API_ERROR_CODES.TOO_MANY_REQUESTS) {
							rateLimit = { retryAfterSeconds: result.error.retryAfterSeconds };
							waitOut(rateLimit.retryAfterSeconds);
						}
						break;
					}

					const { remaining } = result.data;
					if (remaining > 0 && result.data.redriven > 0) {
						setRun({ phase: 'running', key: runKey, request, redriven });
						continue;
					}

					setRun(
						remaining === 0
							? { phase: 'done', key: runKey, redriven }
							: { phase: 'caps-full', key: runKey, redriven, remaining },
					);
					onFinishedRef.current?.({
						errorCode: request.errorCode,
						redriven,
						remaining,
					});
					return;
				}
				setRun({
					phase: 'stopped',
					key: runKey,
					request,
					redriven,
					rateLimit,
				});
			});
		},
		[runOnce, isMounted, retryDeadLetters, waitOut],
	);

	const start = useCallback(async (): Promise<void> => {
		await runOnce('check', async () => {
			const stopChecking = (error: RelayError): void => {
				if (error.code !== API_ERROR_CODES.TOO_MANY_REQUESTS) {
					setRun(IDLE);
					return;
				}
				const { retryAfterSeconds } = error;
				waitOut(retryAfterSeconds);
				setRun({ phase: 'limited', key, rateLimit: { retryAfterSeconds } });
			};

			setRun({ phase: 'counting', key });
			// Fresh, not the page's cached counts: its settledBefore is the end the run is fixed to.
			const counted = await fetchDeadLetterCounts(filter);
			if (!isMounted()) {
				setRun(IDLE);
				return;
			}
			if (!counted.ok) {
				stopChecking(counted.error);
				return;
			}

			const { byErrorCode, settledBefore } = counted.data;
			const request =
				byErrorCode[filter.errorCode] === 0
					? null
					: fixRedriveWindow(filter, settledBefore);
			if (request === null) {
				setRun({ phase: 'nothing', key });
				return;
			}

			const result = await retryDeadLetters({ ...request, dryRun: true });
			if (!isMounted()) {
				setRun(IDLE);
				return;
			}
			if (!result.ok) {
				stopChecking(result.error);
				return;
			}

			const { remaining } = result.data;
			setRun(
				remaining === 0
					? { phase: 'nothing', key }
					: { phase: 'confirming', key, request, remaining },
			);
		});
	}, [
		filter,
		key,
		runOnce,
		isMounted,
		fetchDeadLetterCounts,
		retryDeadLetters,
		waitOut,
	]);

	const confirm = useCallback(async (): Promise<void> => {
		if (run.phase !== 'confirming' || run.key !== key) return;
		await loop(run.key, run.request, 0);
	}, [run, key, loop]);

	const resume = useCallback(async (): Promise<void> => {
		if (run.phase !== 'stopped' || run.key !== key) return;
		await loop(run.key, run.request, run.redriven);
	}, [run, key, loop]);

	const dismiss = useCallback((): void => {
		setRun((current) => (current.phase === 'confirming' ? IDLE : current));
	}, []);

	return {
		view: run,
		isSending: isSending(run),
		isRunning: run.phase === 'running',
		waitSeconds,
		start,
		confirm,
		dismiss,
		resume,
	};
}
