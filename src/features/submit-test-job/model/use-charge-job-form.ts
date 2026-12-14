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
	chargeJobDefaultValues,
	type ChargeJobInput,
	chargeJobSchema,
	type ChargeJobValues,
} from './submit-test-job.schema';
import type { TestJobForm } from './test-job-form';
import { useTestJobSubmission } from './use-test-job-submission';

const SERVER_FIELDS = {
	'payload.amountCents': 'amountCents',
	'payload.reference': 'reference',
	'payload.delayMs': 'delayMs',
	maxAttempts: 'maxAttempts',
} as const;

interface UseChargeJobFormOptions {
	rateLimit: RetryAfterCountdown;
}

export function useChargeJobForm({
	rateLimit,
}: UseChargeJobFormOptions): TestJobForm<ChargeJobInput, ChargeJobValues> {
	const {
		control,
		handleSubmit,
		setError,
		formState: { errors, submitCount },
	} = useForm<ChargeJobInput, unknown, ChargeJobValues>({
		resolver: zodResolver(chargeJobSchema),
		defaultValues: chargeJobDefaultValues,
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
		({ amountCents, reference, delayMs, maxAttempts }) =>
			submit({
				type: 'CHARGE',
				payload: { amountCents, reference, delayMs },
				maxAttempts,
			}),
	);

	const onSubmit = (event?: BaseSyntheticEvent): Promise<void> => {
		event?.preventDefault();
		return exclusive('submit', () => submitValues(event));
	};

	return { formRef, control, errors, onSubmit, ...submission };
}
