'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { useRetryDeadLetters } from '@/entities/job';

import { API_ERROR_CODES } from '@/shared/config';
import { useRetryAfterCountdown } from '@/shared/lib/hooks';

import { fixRedriveWindow, redriveFilterKey } from '../lib';
import type {
	FixedRedriveFilter,
	RedriveFilter,
	RedriveOutcome,
} from './redrive-filter';

const LOOP_LIMIT = 500;

const HANDLED_CODES: readonly string[] = [API_ERROR_CODES.TOO_MANY_REQUESTS];

type Run =
	| { phase: 'idle' }
	| { phase: 'counting' | 'nothing'; key: string }
	| {
			phase: 'confirming';
			key: string;
			request: FixedRedriveFilter;
			remaining: number;
	  }
	| {
			phase: 'running' | 'stopped';
			key: string;
			request: FixedRedriveFilter;
			redriven: number;
	  }
	| { phase: 'done'; key: string; redriven: number }
	| { phase: 'caps-full'; key: string; redriven: number; remaining: number };

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
	? Omit<T, K>
	: never;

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
	const {
		remaining: waitSeconds,
		isBlocked,
		start: waitOut,
	} = useRetryAfterCountdown();
	const [run, setRun] = useState<Run>(IDLE);
	const key = redriveFilterKey(filter);
	// The busy state lands a render later: a second click before then must not send again.
	const busy = useRef(false);
	const mounted = useRef(false);
	const onFinishedRef = useRef(onFinished);

	useEffect(() => {
		onFinishedRef.current = onFinished;
	}, [onFinished]);

	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
		};
	}, []);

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
			if (busy.current) return;
			busy.current = true;
			let redriven = redrivenBefore;
			setRun({ phase: 'running', key: runKey, request, redriven });

			try {
				for (;;) {
					const result = await retryDeadLetters({
						...request,
						limit: LOOP_LIMIT,
						dryRun: false,
					});
					if (result.ok) redriven += result.data.redriven;
					// A route React keeps hidden can be shown again, so the run must not stay 'running'.
					if (!mounted.current) break;

					if (!result.ok) {
						if (result.error.code === API_ERROR_CODES.TOO_MANY_REQUESTS) {
							waitOut(result.error.retryAfterSeconds);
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
				setRun({ phase: 'stopped', key: runKey, request, redriven });
			} finally {
				busy.current = false;
			}
		},
		[retryDeadLetters, waitOut],
	);

	const start = useCallback(async (): Promise<void> => {
		if (busy.current || isBlocked) return;

		const request = fixRedriveWindow(filter, Date.now());
		if (request === null) {
			setRun({ phase: 'nothing', key });
			return;
		}

		busy.current = true;
		setRun({ phase: 'counting', key });
		try {
			const result = await retryDeadLetters({ ...request, dryRun: true });
			if (!mounted.current) {
				setRun(IDLE);
				return;
			}

			if (!result.ok) {
				if (result.error.code === API_ERROR_CODES.TOO_MANY_REQUESTS) {
					waitOut(result.error.retryAfterSeconds);
				}
				setRun(IDLE);
				return;
			}

			const { remaining } = result.data;
			setRun(
				remaining === 0
					? { phase: 'nothing', key }
					: { phase: 'confirming', key, request, remaining },
			);
		} finally {
			busy.current = false;
		}
	}, [filter, key, isBlocked, retryDeadLetters, waitOut]);

	const confirm = useCallback(async (): Promise<void> => {
		if (run.phase !== 'confirming' || run.key !== key) return;
		await loop(run.key, run.request, 0);
	}, [run, key, loop]);

	const resume = useCallback(async (): Promise<void> => {
		if (run.phase !== 'stopped' || run.key !== key || isBlocked) return;
		await loop(run.key, run.request, run.redriven);
	}, [run, key, isBlocked, loop]);

	const dismiss = useCallback((): void => {
		setRun((current) => (current.phase === 'confirming' ? IDLE : current));
	}, []);

	return { view: run, waitSeconds, start, confirm, dismiss, resume };
}
