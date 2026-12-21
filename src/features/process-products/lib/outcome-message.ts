import { getErrorMessage, isOutcomeUnknown } from '@/shared/api';
import {
	API_ERROR_CODES,
	RATE_LIMIT_FALLBACK_MESSAGE,
	resolveErrorCopy,
} from '@/shared/config';
import type { RelayError } from '@/shared/types';

import {
	keptOverAllowance,
	mayHaveStarted,
	overBatchCap,
	photoResets,
	PROCESS_PRODUCTS_COPY,
	type ProductAction,
	skippedAlreadyEnriched,
	skippedHasImage,
	skippedNoImageLink,
	skippedOnTheirWay,
	started,
	UNSENT_WHEN,
	unsentKept,
	waitingForUnanswered,
} from '../config';

export type SendFailure =
	| { kind: 'cap'; message: string }
	| { kind: 'rate-limit' }
	| { kind: 'error'; message: string; mayHaveStarted: boolean };

export type SendOutcome = {
	action: ProductAction;
	sentProducts: number;
	jobs: number;
	failure: SendFailure | null;
	unsent: number;
	alreadyDone: number;
	withoutImage: number;
	onTheirWay: number;
	unsettled: number;
	overAllowance: number;
	overBatchCap: number;
	photoResets: number;
	// Counts the answers, so one that repeats the last one's text is read out again.
	answerId: number;
};

export function toSendFailure(error: RelayError): SendFailure {
	switch (error.code) {
		case API_ERROR_CODES.TOO_MANY_UNFINISHED_JOBS:
			return { kind: 'cap', message: error.message };
		case API_ERROR_CODES.TOO_MANY_REQUESTS:
			return { kind: 'rate-limit' };
	}
	return {
		kind: 'error',
		message: getErrorMessage(error),
		mayHaveStarted: isOutcomeUnknown(error),
	};
}

const endSentence = (text: string): string =>
	/[.!?]$/.test(text) ? text : `${text}.`;

function failureText(outcome: SendOutcome, failure: SendFailure): string {
	switch (failure.kind) {
		case 'cap':
			// Relay's message ends without a period, and the outcome's next sentence follows it.
			return endSentence(
				resolveErrorCopy(API_ERROR_CODES.TOO_MANY_UNFINISHED_JOBS, {
					message: failure.message,
				}),
			);
		case 'rate-limit':
			// The wait itself counts down beside it.
			return RATE_LIMIT_FALLBACK_MESSAGE;
		case 'error':
			return failure.mayHaveStarted
				? `${failure.message} ${mayHaveStarted(outcome.jobs + 1)}`
				: failure.message;
	}
}

export function outcomeMessage(outcome: SendOutcome): string {
	const { action, failure } = outcome;
	const parts: string[] = [];

	parts.push(
		outcome.jobs > 0
			? started(action, outcome.sentProducts, outcome.jobs)
			: PROCESS_PRODUCTS_COPY.nothingSent,
	);
	if (failure !== null) {
		parts.push(failureText(outcome, failure));
		parts.push(unsentKept(outcome.unsent, UNSENT_WHEN[failure.kind]));
	}
	if (outcome.unsettled > 0) {
		parts.push(waitingForUnanswered(outcome.unsettled));
	}
	if (outcome.overAllowance > 0) {
		parts.push(keptOverAllowance(outcome.overAllowance));
	}
	if (outcome.overBatchCap > 0) {
		parts.push(overBatchCap(action, outcome.overBatchCap));
	}
	if (outcome.alreadyDone > 0) {
		parts.push(
			action === 'enrich'
				? skippedAlreadyEnriched(outcome.alreadyDone)
				: skippedHasImage(outcome.alreadyDone),
		);
	}
	if (outcome.onTheirWay > 0) {
		parts.push(skippedOnTheirWay(outcome.onTheirWay));
	}
	if (outcome.withoutImage > 0) {
		parts.push(skippedNoImageLink(outcome.withoutImage));
	}
	if (outcome.photoResets > 0) parts.push(photoResets(outcome.photoResets));

	return parts.join(' ');
}
