'use client';

import { useRef, useState } from 'react';

import {
	type SubmitJobRequest,
	type SubmittedJob,
	useSubmitJob,
} from '@/entities/job';

import { CLIENT_ERROR_CODES } from '@/shared/api';
import { API_ERROR_CODES, VALIDATION_ERROR_MESSAGE } from '@/shared/config';
import {
	type RetryAfterCountdown,
	useIdempotencyKey,
} from '@/shared/lib/hooks';
import type { RelayError } from '@/shared/types';

import { isSameRequest, testJobFailureMessage } from '../lib';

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
};

export interface UseTestJobSubmissionOptions {
	rateLimit: RetryAfterCountdown;
	placeFieldErrors: (details: readonly string[]) => string[];
}

export interface TestJobSubmission {
	outcome: TestJobOutcome | null;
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
	placeFieldErrors,
}: UseTestJobSubmissionOptions): TestJobSubmission {
	const { submitJob } = useSubmitJob({ handledCodes: HANDLED_CODES });
	const idempotencyKey = useIdempotencyKey();
	const intent = useRef<SubmitJobRequest | null>(null);
	// The button is only aria-disabled, and pending lands a render later: a second press must not send again.
	const inFlight = useRef(false);
	const [pending, setPending] = useState<TestJobAction | null>(null);
	const [outcome, setOutcome] = useState<TestJobOutcome | null>(null);
	const [formError, setFormError] = useState<string | null>(null);

	const describe = (error: RelayError, canResend: boolean): string | null => {
		switch (error.code) {
			case API_ERROR_CODES.VALIDATION_FAILED: {
				const unplaced = placeFieldErrors(error.details);
				if (unplaced.length > 0) return unplaced.join(' ');
				return error.details.length === 0 ? VALIDATION_ERROR_MESSAGE : null;
			}
			case API_ERROR_CODES.TOO_MANY_REQUESTS:
				if (error.retryAfterSeconds === null) break;
				rateLimit.start(error.retryAfterSeconds);
				return null;
		}
		return testJobFailureMessage(error, { canResend });
	};

	const post = async (
		request: SubmitJobRequest,
		key: string,
		canResend: boolean,
	): Promise<RelayError | null> => {
		setFormError(null);
		const result = await submitJob({ ...request, idempotencyKey: key });
		if (result.ok) {
			setOutcome({ job: result.data, request, idempotencyKey: key });
			return null;
		}
		setFormError(describe(result.error, canResend));
		return result.error;
	};

	const exclusive = async (
		action: TestJobAction,
		task: () => Promise<void>,
	): Promise<void> => {
		if (inFlight.current || rateLimit.isBlocked) return;
		inFlight.current = true;
		setPending(action);
		try {
			await task();
		} finally {
			inFlight.current = false;
			setPending(null);
		}
	};

	const submit = async (request: SubmitJobRequest): Promise<void> => {
		if (!isSameRequest(intent.current, request)) idempotencyKey.reset();
		intent.current = request;
		setOutcome(null);

		const error = await post(request, idempotencyKey.get(), true);
		if (
			error === null ||
			error.code === API_ERROR_CODES.IDEMPOTENCY_KEY_REUSED
		) {
			idempotencyKey.reset();
			intent.current = null;
		}
	};

	const sendAgain = (): Promise<void> =>
		exclusive('send-again', async () => {
			if (outcome === null) return;
			await post(outcome.request, outcome.idempotencyKey, false);
		});

	return { outcome, formError, pending, exclusive, submit, sendAgain };
}
