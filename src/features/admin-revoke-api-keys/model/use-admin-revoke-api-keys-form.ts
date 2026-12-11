'use client';

import type { RefObject } from 'react';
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
	onConfirm: (phrase: string) => Promise<void>;
}

interface UseAdminRevokeApiKeysFormResult {
	formRef: RefObject<HTMLFormElement | null>;
	control: Control<AdminRevokeApiKeysValues>;
	errors: FieldErrors<AdminRevokeApiKeysValues>;
	canConfirm: boolean;
	onSubmit: () => void;
}

export function useAdminRevokeApiKeysForm({
	requiresPhrase,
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

	const onSubmit = handleSubmit(async (values) => {
		await onConfirm(values.phrase);
	});

	return {
		formRef,
		control,
		errors,
		canConfirm: !requiresPhrase || isEveryAccountPhrase(phrase),
		onSubmit,
	};
}
