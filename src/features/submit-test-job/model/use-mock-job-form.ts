'use client';

import type { BaseSyntheticEvent } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { applyValidationFailure } from '@/shared/lib';
import {
	type RetryAfterCountdown,
	useFocusFirstInvalid,
} from '@/shared/lib/hooks';

import {
	mockJobDefaultValues,
	type MockJobInput,
	mockJobSchema,
	type MockJobValues,
} from './submit-test-job.schema';
import type { TestJobForm } from './test-job-form';
import { useTestJobSubmission } from './use-test-job-submission';

const SERVER_FIELDS = {
	'payload.durationMs': 'durationMs',
	'payload.steps': 'steps',
	'payload.failureRate': 'failureRate',
	maxAttempts: 'maxAttempts',
} as const;

interface UseMockJobFormOptions {
	rateLimit: RetryAfterCountdown;
}

export function useMockJobForm({
	rateLimit,
}: UseMockJobFormOptions): TestJobForm<MockJobInput, MockJobValues> {
	const {
		control,
		handleSubmit,
		setError,
		formState: { errors, submitCount },
	} = useForm<MockJobInput, unknown, MockJobValues>({
		resolver: zodResolver(mockJobSchema),
		defaultValues: mockJobDefaultValues,
		mode: 'onTouched',
		shouldFocusError: false,
	});
	const formRef = useFocusFirstInvalid<HTMLFormElement>(submitCount);
	const { exclusive, submit, ...submission } = useTestJobSubmission({
		rateLimit,
		applyValidationFailure: (error) =>
			applyValidationFailure(setError, error, SERVER_FIELDS),
	});

	const submitValues = handleSubmit(
		({ durationMs, steps, failureRate, maxAttempts }) =>
			submit({
				type: 'MOCK',
				payload: { durationMs, steps, failureRate },
				maxAttempts,
			}),
	);

	const onSubmit = (event?: BaseSyntheticEvent): Promise<void> => {
		event?.preventDefault();
		return exclusive('submit', () => submitValues(event));
	};

	return { formRef, control, errors, onSubmit, ...submission };
}
