'use client';

import type { BaseSyntheticEvent, RefObject } from 'react';
import {
	type Control,
	type FieldErrors,
	useForm,
	useWatch,
} from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { useFocusFirstInvalid } from '@/shared/lib/hooks';

import {
	adminRevokeApiKeysDefaultValues,
	adminRevokeApiKeysSchema,
	type AdminRevokeApiKeysValues,
	isEveryAccountPhrase,
} from './admin-revoke-api-keys.schema';

interface UseAdminRevokeApiKeysFormOptions {
	requiresPhrase: boolean;
	isBusy: boolean;
	onConfirm: (phrase: string) => Promise<void>;
}

interface UseAdminRevokeApiKeysFormResult {
	formRef: RefObject<HTMLFormElement | null>;
	control: Control<AdminRevokeApiKeysValues>;
	errors: FieldErrors<AdminRevokeApiKeysValues>;
	canConfirm: boolean;
	onSubmit: (event?: BaseSyntheticEvent) => void;
}

export function useAdminRevokeApiKeysForm({
	requiresPhrase,
	isBusy,
	onConfirm,
}: UseAdminRevokeApiKeysFormOptions): UseAdminRevokeApiKeysFormResult {
	const {
		control,
		handleSubmit,
		formState: { errors, submitCount },
	} = useForm<AdminRevokeApiKeysValues>({
		resolver: zodResolver(adminRevokeApiKeysSchema(requiresPhrase)),
		defaultValues: adminRevokeApiKeysDefaultValues,
		shouldFocusError: false,
	});
	const formRef = useFocusFirstInvalid<HTMLFormElement>(submitCount);
	const phrase = useWatch({ control, name: 'phrase' });

	const submit = handleSubmit(async (values) => {
		await onConfirm(values.phrase);
	});

	const onSubmit = (event?: BaseSyntheticEvent): void => {
		// The button is aria-disabled, not disabled, so a press while sending or waiting still lands here.
		if (isBusy) event?.preventDefault();
		else void submit(event);
	};

	return {
		formRef,
		control,
		errors,
		canConfirm: !requiresPhrase || isEveryAccountPhrase(phrase),
		onSubmit,
	};
}
