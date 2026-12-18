'use client';

import { useCallback, useRef, useState } from 'react';

import { useSubmitJob } from '@/entities/job';

import { CLIENT_ERROR_CODES } from '@/shared/api';
import { API_ERROR_CODES } from '@/shared/config';
import { randomUuid } from '@/shared/lib';
import { useRetryAfterCountdown, useSingleFlight } from '@/shared/lib/hooks';

import {
	PRODUCT_ACTION_LIMITS,
	type ProductAction,
	type ProductJobType,
} from '../config';
import {
	type Batch,
	keepBatches,
	readKeptBatches,
	type SendFailure,
	type SendOutcome,
	type SendPlan,
	toBatches,
	toSendFailure,
} from '../lib';

// Every failure shows in the outcome, so the entity hook toasts none.
const HANDLED_CODES: readonly string[] = [
	...Object.values(API_ERROR_CODES),
	CLIENT_ERROR_CODES.UNKNOWN_ERROR,
];

export type SendProgress = {
	action: ProductAction;
	sent: number;
	total: number;
};

export interface UseProcessProductsOptions {
	onSettled: (handledSkus: readonly string[]) => void;
}

export interface UseProcessProductsReturn {
	sending: ProductAction | null;
	progress: SendProgress | null;
	outcome: SendOutcome | null;
	waitSeconds: number;
	isBlocked: boolean;
	send: (plan: SendPlan) => Promise<void>;
	dismiss: () => void;
}

export const hasProcessOutcome = ({
	progress,
	outcome,
	waitSeconds,
}: UseProcessProductsReturn): boolean =>
	progress !== null || outcome !== null || waitSeconds > 0;

export function useProcessProducts({
	onSettled,
}: UseProcessProductsOptions): UseProcessProductsReturn {
	const { submitJob } = useSubmitJob({ handledCodes: HANDLED_CODES });
	const {
		remaining: waitSeconds,
		isBlocked: isWaiting,
		start: waitOut,
	} = useRetryAfterCountdown();
	const { pending, run, isMounted } = useSingleFlight<ProductAction>(isWaiting);
	const [progress, setProgress] = useState<SendProgress | null>(null);
	const [outcome, setOutcome] = useState<SendOutcome | null>(null);
	const answers = useRef(0);
	// Mirrors the tab's storage, for when that storage can't be written.
	const kept = useRef<Partial<Record<ProductJobType, Batch[]>>>({});

	const keep = useCallback((type: ProductJobType, batches: Batch[]): void => {
		kept.current[type] = batches;
		keepBatches(type, batches);
	}, []);

	const send = useCallback(
		async (plan: SendPlan): Promise<void> => {
			await run(plan.action, async () => {
				const { type, batchSize } = PRODUCT_ACTION_LIMITS[plan.action];
				const batches = toBatches(
					plan.skus,
					batchSize,
					kept.current[type] ?? readKeptBatches(type),
				);
				keep(type, batches);
				setOutcome(null);

				const sent: string[] = [];
				let failure: SendFailure | null = null;
				let next = 0;
				// One at a time: a refusal then stops the rest, and nothing is sent past Relay's caps.
				while (next < batches.length && isMounted()) {
					setProgress({
						action: plan.action,
						sent: next,
						total: batches.length,
					});
					const batch = batches[next];
					const answer = await submitJob({
						type,
						payload: { skus: batch.skus },
						idempotencyKey: batch.key,
					});
					if (!answer.ok) {
						failure = toSendFailure(answer.error);
						if (answer.error.code === API_ERROR_CODES.TOO_MANY_REQUESTS) {
							waitOut(answer.error.retryAfterSeconds);
						}
						// Relay holds that key for another request: these SKUs need a new one.
						if (answer.error.code === API_ERROR_CODES.IDEMPOTENCY_KEY_REUSED) {
							batches[next] = { ...batch, key: randomUuid() };
						}
						break;
					}
					sent.push(...batch.skus);
					next += 1;
					keep(type, batches.slice(next));
				}
				const unsent = batches.slice(next);
				keep(type, unsent);

				answers.current += 1;
				setProgress(null);
				setOutcome({
					action: plan.action,
					sentProducts: sent.length,
					jobs: next,
					failure,
					unsent: unsent.reduce((sum, batch) => sum + batch.skus.length, 0),
					alreadyDone: plan.alreadyDone.length,
					withoutImage: plan.withoutImage.length,
					overAllowance: plan.overAllowance,
					overBatchCap: plan.overBatchCap,
					photoResets: failure === null ? plan.photoResets : 0,
					answerId: answers.current,
				});
				onSettled([...sent, ...plan.alreadyDone, ...plan.withoutImage]);
			});
		},
		[run, isMounted, submitJob, waitOut, keep, onSettled],
	);

	const dismiss = useCallback((): void => setOutcome(null), []);

	return {
		sending: pending,
		progress,
		outcome,
		waitSeconds,
		isBlocked: isWaiting || pending !== null,
		send,
		dismiss,
	};
}
