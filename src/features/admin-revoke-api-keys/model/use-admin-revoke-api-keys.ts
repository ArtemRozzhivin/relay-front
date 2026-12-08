'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
	isRevokeOutcomeUnknown,
	useRevokeAdminApiKeys,
} from '@/entities/api-key';

import { API_ERROR_CODES } from '@/shared/config';
import { useRetryAfterCountdown } from '@/shared/lib/hooks';
import type { RelayError } from '@/shared/types';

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
};

type Run =
	| { phase: 'idle' }
	| { phase: 'checking'; key: string; target: RevokeTarget }
	| { phase: 'refused'; key: string; message: string }
	| { phase: 'nothing'; key: string; target: RevokeTarget }
	| Confirming
	| {
			phase: 'done';
			key: string;
			target: RevokeTarget;
			counted: number;
			revoked: number;
	  };

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
	? Omit<T, K>
	: never;

export type AdminRevokeView = DistributiveOmit<Run, 'checkedAt'>;

const IDLE: Run = { phase: 'idle' };

const isSending = (run: Run): boolean =>
	run.phase === 'checking' ||
	(run.phase === 'confirming' && run.sending !== null);

// A finished revoke names its own target, so it may stay shown under another one.
const belongsElsewhere = (run: Run, key: string): boolean =>
	run.phase !== 'idle' &&
	run.phase !== 'done' &&
	run.key !== key &&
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
	const [run, setRun] = useState<Run>(IDLE);
	const key = revokeTargetKey(target);
	// The busy state lands a render later: a second click before then must not send again.
	const busy = useRef(false);
	const mounted = useRef(false);

	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
		};
	}, []);

	// A count belongs to the target it was made for: another target starts over.
	if (belongsElsewhere(run, key)) {
		setRun(IDLE);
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
		if (busy.current || isBlocked || run.phase === 'confirming') return;
		busy.current = true;
		const snapshot = target;
		setRun({ phase: 'checking', key, target: snapshot });

		try {
			const result = await revokeAdminApiKeys(toRevokeRequest(snapshot, true));
			if (!mounted.current) {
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
						},
			);
		} finally {
			busy.current = false;
		}
	}, [target, key, isBlocked, run.phase, revokeAdminApiKeys, refusal]);

	const confirm = useCallback(
		async (phrase: string): Promise<void> => {
			if (busy.current || isBlocked) return;
			if (run.phase !== 'confirming' || run.key !== key) return;
			if (
				run.target.kind === 'every-account' &&
				!isEveryAccountPhrase(phrase)
			) {
				return;
			}

			busy.current = true;
			const current = run;
			const isStale = Date.now() - current.checkedAt > COUNT_FRESH_MS;
			setRun({
				...current,
				sending: isStale ? 'recheck' : 'revoke',
				message: null,
			});

			try {
				// The snapshot, never the current target: the count was made for it.
				const result = await revokeAdminApiKeys(
					toRevokeRequest(current.target, isStale),
				);
				if (!mounted.current) {
					setRun(IDLE);
					return;
				}

				if (!result.ok) {
					setRun({
						...current,
						// Whether a failed revoke changed anything is unknown: count again before the next try.
						checkedAt: isStale ? current.checkedAt : 0,
						sending: null,
						message:
							!isStale && isRevokeOutcomeUnknown(result.error)
								? ADMIN_REVOKE_COPY.outcomeUnknown
								: refusal(result.error),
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
			} finally {
				busy.current = false;
			}
		},
		[run, key, isBlocked, revokeAdminApiKeys, refusal],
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
