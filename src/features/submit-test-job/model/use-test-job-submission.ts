'use client';

import { useRef, useState } from 'react';

import {
	type SubmitJobRequest,
	type SubmittedJob,
	useSubmitJob,
} from '@/entities/job';

import { CLIENT_ERROR_CODES } from '@/shared/api';
import { API_ERROR_CODES } from '@/shared/config';
import { applyRateLimitFailure } from '@/shared/lib';
import {
	type RetryAfterCountdown,
	useIdempotencyKey,
	useSingleFlight,
} from '@/shared/lib/hooks';
import type { RelayError } from '@/shared/types';

import {
	forgetIntent,
	isSameRequest,
	keepIntent,
	type KeptIntent,
	readKeptIntent,
	testJobFailureMessage,
} from '../lib';

// Every failure shows in the form, so the entity hook toasts none.
const HANDLED_CODES: readonly string[] = [
	...Object.values(API_ERROR_CODES),
	CLIENT_ERROR_CODES.UNKNOWN_ERROR,
];

export type TestJobAction = 'submit' | 'send-again';

export type TestJobOutcome = {
	job: SubmittedJob;
	request: SubmitJobRequest;
	idempotencyKey: string;
	// Counts the answers, so one that repeats the last one's text is still a new announcement.
	answerId: number;
};

type Result = {
	outcome: TestJobOutcome | null;
	isAnswer: boolean;
	sending: TestJobAction | null;
};

export interface UseTestJobSubmissionOptions {
	rateLimit: RetryAfterCountdown;
	applyValidationFailure: (error: RelayError) => string | null;
}

export interface TestJobSubmission {
	outcome: TestJobOutcome | null;
	answer: TestJobOutcome | null;
	isOutcomeStale: boolean;
	formError: string | null;
	pending: TestJobAction | null;
	exclusive: (
		action: TestJobAction,
		task: () => Promise<void>,
	) => Promise<void>;
	submit: (request: SubmitJobRequest) => Promise<void>;
	sendAgain: () => Promise<void>;
}

export function useTestJobSubmission({
	rateLimit,
	applyValidationFailure,
}: UseTestJobSubmissionOptions): TestJobSubmission {
	const { submitJob } = useSubmitJob({ handledCodes: HANDLED_CODES });
	const keys = useIdempotencyKey();
	const intent = useRef<KeptIntent | null>(null);
	const { pending, run: exclusive } = useSingleFlight<TestJobAction>(
		rateLimit.isBlocked,
	);
	const [result, setResult] = useState<Result>({
		outcome: null,
		isAnswer: false,
		sending: null,
	});
	const answers = useRef(0);
	const [formError, setFormError] = useState<string | null>(null);
	const { outcome } = result;

	const applyFailure = (
		error: RelayError,
		canResend: boolean,
	): string | null => {
		switch (error.code) {
			case API_ERROR_CODES.VALIDATION_FAILED:
				return applyValidationFailure(error);
			case API_ERROR_CODES.TOO_MANY_REQUESTS:
				return applyRateLimitFailure(error, rateLimit.start);
		}
		return testJobFailureMessage(error, { canResend });
	};

	const post = async (
		action: TestJobAction,
		request: SubmitJobRequest,
		key: string,
	): Promise<RelayError | null> => {
		setFormError(null);
		setResult((shown) => ({ ...shown, isAnswer: false, sending: action }));
		const answer = await submitJob({ ...request, idempotencyKey: key });
		if (answer.ok) {
			answers.current += 1;
			const next: TestJobOutcome = {
				job: answer.data,
				request,
				idempotencyKey: key,
				answerId: answers.current,
			};
			setResult({ outcome: next, isAnswer: true, sending: null });
			return null;
		}
		// The result answers the last submit, so a failed one takes it away; a resend is about the job shown.
		setResult((shown) => ({
			outcome: action === 'submit' ? null : shown.outcome,
			isAnswer: false,
			sending: null,
		}));
		setFormError(applyFailure(answer.error, action === 'submit'));
		return answer.error;
	};

	const newKey = (): string => {
		keys.reset();
		return keys.get();
	};

	const submit = async (request: SubmitJobRequest): Promise<void> => {
		const kept = intent.current ?? readKeptIntent(request.type);
		const key =
			kept !== null && isSameRequest(kept.request, request)
				? kept.key
				: newKey();
		intent.current = { request, key };
		keepIntent(intent.current);

		const error = await post('submit', request, key);
		if (
			error === null ||
			error.code === API_ERROR_CODES.IDEMPOTENCY_KEY_REUSED
		) {
			intent.current = null;
			forgetIntent(request.type);
		}
	};

	const sendAgain = (): Promise<void> =>
		exclusive('send-again', async () => {
			if (outcome === null) return;
			await post('send-again', outcome.request, outcome.idempotencyKey);
		});

	return {
		outcome,
		answer: result.isAnswer ? outcome : null,
		isOutcomeStale: result.sending === 'submit' && outcome !== null,
		formError,
		pending,
		exclusive,
		submit,
		sendAgain,
	};
}
