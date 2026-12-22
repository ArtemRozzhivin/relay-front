'use client';

import { useCallback, useState } from 'react';

import {
	type DeadLetterCounts,
	type DeadLetterCountsFilter,
	useFetchDeadLetterCounts,
	useRetryDeadLetters,
} from '@/entities/job';

import { getRelayError, toastRequestFailure } from '@/shared/api';
import { API_ERROR_CODES } from '@/shared/config';
import { useRetryAfterCountdown, useSingleFlight } from '@/shared/lib/hooks';
import type { DistributiveOmit } from '@/shared/types';

import { fixRedriveWindow } from '../lib';
import {
	type FixedRedriveFilter,
	type RedriveFilter,
	redriveFilterKey,
} from './redrive-filter';

const LOOP_LIMIT = 500;

const HANDLED_CODES: readonly string[] = [API_ERROR_CODES.TOO_MANY_REQUESTS];

const NO_HANDLED_CODES: readonly string[] = [];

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
	countsOnScreen?: boolean;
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
	countsOnScreen = false,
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
		const check = async (): Promise<void> => {
			const count = async (
				counted: DeadLetterCountsFilter,
				failureShown = false,
			): Promise<DeadLetterCounts | null> => {
				const result = await fetchDeadLetterCounts(counted, {
					toastFailure: !failureShown,
				});
				if (!isMounted()) {
					setRun(IDLE);
					return null;
				}
				if (result.ok) return result.data;
				if (
					failureShown ||
					result.error.code !== API_ERROR_CODES.TOO_MANY_REQUESTS
				) {
					setRun(IDLE);
					return null;
				}
				const { retryAfterSeconds } = result.error;
				waitOut(retryAfterSeconds);
				setRun({ phase: 'limited', key, rateLimit: { retryAfterSeconds } });
				return null;
			};

			setRun({ phase: 'counting', key });
			// Fresh, not the cached counts: its settledBefore is the end the run is fixed to. It reads their
			// entry, so counts on screen already show its failure, and a 429's wait.
			const latest = await count(filter, countsOnScreen);
			if (latest === null) return;

			const request =
				latest.byErrorCode[filter.errorCode] === 0
					? null
					: fixRedriveWindow(filter, latest.settledBefore);
			if (request === null) {
				setRun({ phase: 'nothing', key });
				return;
			}

			// Kept at the page's own end, the window is the one just counted.
			const fixed =
				request.deadLetteredTo === filter.deadLetteredTo
					? latest
					: await count(request);
			if (fixed === null) return;

			const remaining = fixed.byErrorCode[request.errorCode];
			setRun(
				remaining === 0
					? { phase: 'nothing', key }
					: { phase: 'confirming', key, request, remaining },
			);
		};

		await runOnce('check', async () => {
			try {
				await check();
			} catch (caught) {
				// A check that throws would otherwise leave the button busy for good.
				toastRequestFailure(getRelayError(caught), {
					handledCodes: NO_HANDLED_CODES,
				});
				setRun(IDLE);
			}
		});
	}, [
		filter,
		key,
		countsOnScreen,
		runOnce,
		isMounted,
		fetchDeadLetterCounts,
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
