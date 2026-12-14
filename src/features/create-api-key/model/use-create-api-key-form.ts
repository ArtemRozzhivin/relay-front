'use client';

import { type BaseSyntheticEvent, type RefObject, useState } from 'react';
import { type Control, type FieldErrors, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import {
	type CreatedApiKey,
	useCreateApiKey,
	useGetApiKeys,
} from '@/entities/api-key';

import { API_ERROR_CODES, rateLimitMessage } from '@/shared/config';
import { applyServerFieldErrors } from '@/shared/lib';
import {
	type RetryAfterCountdown,
	useFocusFirstInvalid,
} from '@/shared/lib/hooks';

import {
	createApiKeyDefaultValues,
	createApiKeySchema,
	type CreateApiKeyValues,
} from './create-api-key.schema';

const HANDLED_CODES = [
	API_ERROR_CODES.VALIDATION_FAILED,
	API_ERROR_CODES.API_KEYS_DISABLED,
	API_ERROR_CODES.TOO_MANY_API_KEYS,
	API_ERROR_CODES.TOO_MANY_REQUESTS,
];

// Mapped, not passed through, so a path like `scopes.0` lands on the scopes group instead of a field the form lacks.
const SERVER_FIELDS = { name: 'name', scopes: 'scopes' } as const;

interface UseCreateApiKeyFormOptions {
	onCreated: (created: CreatedApiKey) => void;
	rateLimit: RetryAfterCountdown;
}

export interface UseCreateApiKeyFormResult {
	formRef: RefObject<HTMLFormElement | null>;
	control: Control<CreateApiKeyValues>;
	errors: FieldErrors<CreateApiKeyValues>;
	formError: string | null;
	onSubmit: (event?: BaseSyntheticEvent) => void;
	isSubmitting: boolean;
	isLoading: boolean;
	isBlocked: boolean;
}

export function useCreateApiKeyForm({
	onCreated,
	rateLimit,
}: UseCreateApiKeyFormOptions): UseCreateApiKeyFormResult {
	const {
		control,
		handleSubmit,
		setError,
		formState: { errors, isSubmitting, submitCount },
	} = useForm<CreateApiKeyValues>({
		resolver: zodResolver(createApiKeySchema),
		defaultValues: createApiKeyDefaultValues,
		mode: 'onTouched',
		shouldFocusError: false,
	});
	const formRef = useFocusFirstInvalid<HTMLFormElement>(submitCount);
	const [formError, setFormError] = useState<string | null>(null);
	const { createApiKey, isLoading } = useCreateApiKey({
		handledCodes: HANDLED_CODES,
	});
	const { refetch: refetchKeys } = useGetApiKeys();

	const submit = handleSubmit(async (values) => {
		setFormError(null);
		const result = await createApiKey(values);

		if (result.ok) {
			onCreated(result.data);
			return;
		}

		const { error } = result;
		switch (error.code) {
			case API_ERROR_CODES.VALIDATION_FAILED: {
				const unplaced = applyServerFieldErrors(
					setError,
					error.details,
					SERVER_FIELDS,
				);
				if (unplaced.length > 0) setFormError(unplaced.join(' '));
				else if (error.details.length === 0) setFormError(error.message);
				return;
			}
			case API_ERROR_CODES.TOO_MANY_REQUESTS:
				if (error.retryAfterSeconds === null) setFormError(error.message);
				else rateLimit.start(error.retryAfterSeconds);
				return;
			case API_ERROR_CODES.TOO_MANY_API_KEYS:
				setFormError(error.message);
				// Our list said no key was active, so it is stale (a key made in another tab).
				refetchKeys();
				return;
			case API_ERROR_CODES.API_KEYS_DISABLED:
				setFormError(error.message);
				return;
		}
	});

	const onSubmit = (event?: BaseSyntheticEvent): void => {
		// A second press can land before the button re-renders aria-disabled.
		if (isSubmitting || rateLimit.isBlocked) event?.preventDefault();
		else void submit(event);
	};

	return {
		formRef,
		control,
		errors,
		formError: rateLimit.isBlocked
			? rateLimitMessage(rateLimit.remaining)
			: formError,
		onSubmit,
		isSubmitting,
		isLoading,
		isBlocked: rateLimit.isBlocked,
	};
}
