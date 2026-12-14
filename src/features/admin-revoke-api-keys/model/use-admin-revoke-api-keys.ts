'use client';

import { useCallback, useState } from 'react';

import { useRevokeAdminApiKeys } from '@/entities/api-key';

import { isOutcomeUnknown } from '@/shared/api';
import { API_ERROR_CODES } from '@/shared/config';
import { useRetryAfterCountdown, useSingleFlight } from '@/shared/lib/hooks';
import type { DistributiveOmit, RelayError } from '@/shared/types';

import { ADMIN_REVOKE_COPY, COUNT_FRESH_MS } from '../config';
import { isEveryAccountPhrase } from './admin-revoke-api-keys.schema';
import {
	type RevokeTarget,
	revokeTargetKey,
	toRevokeRequest,
} from './revoke-target';

const HANDLED_CODES: readonly string[] = [
	API_ERROR_CODES.FORBIDDEN,
	API_ERROR_CODES.TOO_MANY_REQUESTS,
	API_ERROR_CODES.VALIDATION_FAILED,
];

type Confirming = {
	phase: 'confirming';
	key: string;
	target: RevokeTarget;
	matched: number;
	checkedAt: number;
	recounted: boolean;
	sending: 'recheck' | 'revoke' | null;
	message: string | null;
	outcomeUnknown: boolean;
};

type Run =
	| { phase: 'idle' }
	| { phase: 'checking'; key: string; target: RevokeTarget }
	| { phase: 'refused'; key: string; message: string }
	| { phase: 'nothing'; key: string; target: RevokeTarget }
	| Confirming
	| { phase: 'unknown'; key: string; target: RevokeTarget }
	| {
			phase: 'done';
			key: string;
			target: RevokeTarget;
			counted: number;
			revoked: number;
	  };

export type AdminRevokeView = DistributiveOmit<Run, 'checkedAt'>;

export type AdminRevokeConfirmingView = Extract<
	AdminRevokeView,
	{ phase: 'confirming' }
>;

const IDLE: Run = { phase: 'idle' };

const isSending = (run: Run): boolean =>
	run.phase === 'checking' ||
	(run.phase === 'confirming' && run.sending !== null);

const belongsElsewhere = (run: Run, key: string): boolean =>
	run.phase !== 'idle' &&
	// A finished or lost revoke names its own target, so it may stay shown under another one.
	run.phase !== 'done' &&
	run.phase !== 'unknown' &&
	run.key !== key &&
	// A run in flight is left to its answer, so its dialog never closes on a revoke still running.
	!isSending(run);

interface UseAdminRevokeApiKeysOptions {
	target: RevokeTarget;
}

interface UseAdminRevokeApiKeysReturn {
	view: AdminRevokeView;
	waitSeconds: number;
	start: () => Promise<void>;
	confirm: (phrase: string) => Promise<void>;
	dismiss: () => void;
}

export function useAdminRevokeApiKeys({
	target,
}: UseAdminRevokeApiKeysOptions): UseAdminRevokeApiKeysReturn {
	const { revokeAdminApiKeys } = useRevokeAdminApiKeys({
		handledCodes: HANDLED_CODES,
	});
	const {
		remaining: waitSeconds,
		isBlocked,
		start: waitOut,
	} = useRetryAfterCountdown();
	const { run: runOnce, isMounted } = useSingleFlight<'check' | 'revoke'>(
		isBlocked,
	);
	const [run, setRun] = useState<Run>(IDLE);
	const key = revokeTargetKey(target);

	// A count belongs to the target it was made for: another target starts over.
	if (belongsElsewhere(run, key)) {
		setRun(
			// A lost revoke may still have run: its warning outlives the dialog the new target closes.
			run.phase === 'confirming' && run.outcomeUnknown
				? { phase: 'unknown', key: run.key, target: run.target }
				: IDLE,
		);
	}

	const refusal = useCallback(
		(error: RelayError): string | null => {
			if (error.code === API_ERROR_CODES.TOO_MANY_REQUESTS) {
				if (error.retryAfterSeconds === null) return error.message;
				waitOut(error.retryAfterSeconds);
				return null;
			}
			return HANDLED_CODES.includes(error.code) ? error.message : null;
		},
		[waitOut],
	);

	const start = useCallback(async (): Promise<void> => {
		if (run.phase === 'confirming') return;
		const snapshot = target;

		await runOnce('check', async () => {
			setRun({ phase: 'checking', key, target: snapshot });
			const result = await revokeAdminApiKeys(toRevokeRequest(snapshot, true));
			if (!isMounted()) {
				setRun(IDLE);
				return;
			}

			if (!result.ok) {
				const message = refusal(result.error);
				setRun(message === null ? IDLE : { phase: 'refused', key, message });
				return;
			}

			const { matched } = result.data;
			setRun(
				matched === 0
					? { phase: 'nothing', key, target: snapshot }
					: {
							phase: 'confirming',
							key,
							target: snapshot,
							matched,
							checkedAt: Date.now(),
							recounted: false,
							sending: null,
							message: null,
							outcomeUnknown: false,
						},
			);
		});
	}, [target, key, run.phase, runOnce, isMounted, revokeAdminApiKeys, refusal]);

	const confirm = useCallback(
		async (phrase: string): Promise<void> => {
			if (run.phase !== 'confirming' || run.key !== key) return;
			if (
				run.target.kind === 'every-account' &&
				!isEveryAccountPhrase(phrase)
			) {
				return;
			}
			const current = run;

			await runOnce('revoke', async () => {
				const isStale = Date.now() - current.checkedAt > COUNT_FRESH_MS;
				setRun({
					...current,
					sending: isStale ? 'recheck' : 'revoke',
					message: null,
					outcomeUnknown: false,
				});

				// The snapshot, never the current target: the count was made for it.
				const result = await revokeAdminApiKeys(
					toRevokeRequest(current.target, isStale),
				);
				if (!isMounted()) {
					setRun(IDLE);
					return;
				}

				if (!result.ok) {
					// A recount is a dry run: losing its answer revoked nothing.
					const outcomeUnknown = !isStale && isOutcomeUnknown(result.error);
					setRun({
						...current,
						// Whether a failed revoke changed anything is unknown: count again before the next try.
						checkedAt: isStale ? current.checkedAt : 0,
						sending: null,
						message: outcomeUnknown
							? ADMIN_REVOKE_COPY.outcomeUnknown
							: refusal(result.error),
						outcomeUnknown,
					});
					return;
				}

				if (isStale) {
					const { matched } = result.data;
					setRun(
						matched === 0
							? { phase: 'nothing', key: current.key, target: current.target }
							: {
									...current,
									matched,
									checkedAt: Date.now(),
									recounted: true,
									sending: null,
									message: null,
									outcomeUnknown: false,
								},
					);
					return;
				}

				setRun({
					phase: 'done',
					key: current.key,
					target: current.target,
					counted: current.matched,
					revoked: result.data.revoked,
				});
			});
		},
		[run, key, runOnce, isMounted, revokeAdminApiKeys, refusal],
	);

	const dismiss = useCallback((): void => {
		setRun((current) =>
			current.phase === 'confirming' && current.sending === null
				? IDLE
				: current,
		);
	}, []);

	return { view: run, waitSeconds, start, confirm, dismiss };
}
