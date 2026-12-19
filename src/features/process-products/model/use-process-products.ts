'use client';

import { useCallback, useRef, useState } from 'react';

import { isJobFinal, useSubmitJob } from '@/entities/job';

import { CLIENT_ERROR_CODES, isOutcomeUnknown } from '@/shared/api';
import { API_ERROR_CODES } from '@/shared/config';
import { randomUuid } from '@/shared/lib';
import { useRetryAfterCountdown, useSingleFlight } from '@/shared/lib/hooks';
import type { RelayError } from '@/shared/types';

import { PRODUCT_ACTION_LIMITS, type ProductAction } from '../config';
import {
	type PlannedBatch,
	type SendFailure,
	type SendOutcome,
	type SendPlan,
	toSendFailure,
} from '../lib';
import {
	forgetBatch,
	getProductBatches,
	recordSentJob,
	startSending,
	stopSending,
} from './product-batches';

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
	send: (
		action: ProductAction,
		makePlan: () => SendPlan | Promise<SendPlan>,
	) => Promise<void>;
	dismiss: () => void;
}

// A refused request says nothing of an earlier one under the same key, which may have started a job.
const keepsKey = (error: RelayError, batch: PlannedBatch): boolean =>
	isOutcomeUnknown(error) ||
	(batch.replay && error.code === API_ERROR_CODES.TOO_MANY_REQUESTS);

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

	const send = useCallback(
		async (
			action: ProductAction,
			makePlan: () => SendPlan | Promise<SendPlan>,
		): Promise<void> => {
			await run(action, async () => {
				const plan = await makePlan();
				const { type } = PRODUCT_ACTION_LIMITS[action];
				for (const key of plan.settledKeys) forgetBatch(type, key);
				setOutcome(null);

				const batches = [...plan.batches];
				const sent: string[] = [];
				let products = 0;
				let photoResets = 0;
				let failure: SendFailure | null = null;
				let next = 0;
				const { owner } = getProductBatches();
				// One at a time: a refusal then stops the rest, and nothing is sent past Relay's caps.
				while (next < batches.length && isMounted()) {
					setProgress({
						action: plan.action,
						sent: next,
						total: batches.length,
					});
					const batch = batches[next];
					startSending(type, batch);
					const answer = await submitJob({
						type,
						payload: { skus: batch.skus },
						idempotencyKey: batch.key,
					});
					// A sign-out or another account cleared the batches meanwhile: the answer is no one's here.
					if (getProductBatches().owner !== owner) {
						stopSending(type, batch.key, { keep: false });
						break;
					}
					if (!answer.ok) {
						failure = toSendFailure(answer.error);
						if (answer.error.code === API_ERROR_CODES.TOO_MANY_REQUESTS) {
							waitOut(answer.error.retryAfterSeconds);
						}
						stopSending(type, batch.key, {
							keep: keepsKey(answer.error, batch),
						});
						break;
					}

					stopSending(type, batch.key, { keep: false });
					const job = answer.data;
					// The lost answer's job has already ended, so nothing would run: send them as a new job.
					if (batch.replay && job.replayed && isJobFinal(job.status)) {
						batches[next] = { ...batch, key: randomUuid(), replay: false };
						continue;
					}
					recordSentJob(type, job, batch.skus);
					sent.push(...batch.skus);
					products += batch.products;
					photoResets += batch.photoResets;
					next += 1;
				}

				answers.current += 1;
				setProgress(null);
				setOutcome({
					action: plan.action,
					sentProducts: products,
					jobs: next,
					failure,
					unsent: batches
						.slice(next)
						.reduce((sum, batch) => sum + batch.products, 0),
					alreadyDone: plan.alreadyDone.length,
					withoutImage: plan.withoutImage.length,
					onTheirWay: plan.onTheirWay.length,
					unsettled: plan.unsettled.length,
					overAllowance: plan.overAllowance,
					overBatchCap: plan.overBatchCap,
					photoResets,
					answerId: answers.current,
				});
				onSettled([
					...sent,
					...plan.alreadyDone,
					...plan.withoutImage,
					...plan.onTheirWay,
				]);
			});
		},
		[run, isMounted, submitJob, waitOut, onSettled],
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
