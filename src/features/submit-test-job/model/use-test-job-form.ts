'use client';

import type { BaseSyntheticEvent } from 'react';
import {
	type DefaultValues,
	type FieldValues,
	useForm,
	type UseFormSetError,
} from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type * as z from 'zod';

import type { SubmitJobRequest } from '@/entities/job';

import { applyValidationFailure, type ServerFieldMap } from '@/shared/lib';
import {
	type RetryAfterCountdown,
	useFocusFirstInvalid,
} from '@/shared/lib/hooks';

import type { TestJobForm } from './test-job-form';
import { useTestJobSubmission } from './use-test-job-submission';

export interface TestJobFormOptions<TInput extends FieldValues, TValues> {
	schema: z.ZodType<TValues, TInput>;
	defaultValues: DefaultValues<TInput>;
	serverFields: ServerFieldMap<UseFormSetError<TInput>>;
	toRequest: (values: TValues) => SubmitJobRequest;
}

export function useTestJobForm<TInput extends FieldValues, TValues>(
	{
		schema,
		defaultValues,
		serverFields,
		toRequest,
	}: TestJobFormOptions<TInput, TValues>,
	rateLimit: RetryAfterCountdown,
): TestJobForm<TInput, TValues> {
	const {
		control,
		handleSubmit,
		setError,
		formState: { submitCount },
	} = useForm<TInput, unknown, TValues>({
		resolver: zodResolver(schema),
		defaultValues,
		mode: 'onTouched',
		shouldFocusError: false,
	});
	const formRef = useFocusFirstInvalid<HTMLFormElement>(submitCount);
	const { exclusive, submit, ...submission } = useTestJobSubmission({
		rateLimit,
		applyValidationFailure: (error) =>
			applyValidationFailure(setError, error, serverFields),
	});

	const submitValues = handleSubmit((values) => submit(toRequest(values)));

	const onSubmit = (event?: BaseSyntheticEvent): Promise<void> => {
		event?.preventDefault();
		return exclusive('submit', () => submitValues(event));
	};

	return {
		formRef,
		control,
		onSubmit,
		isBlocked: rateLimit.isBlocked,
		remaining: rateLimit.remaining,
		...submission,
	};
}
