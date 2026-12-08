'use client';

import {
	type Control,
	type FieldErrors,
	useForm,
	useWatch,
} from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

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
		formState: { errors },
	} = useForm<AdminRevokeApiKeysValues>({
		resolver: zodResolver(adminRevokeApiKeysSchema(requiresPhrase)),
		defaultValues: adminRevokeApiKeysDefaultValues,
	});
	const phrase = useWatch({ control, name: 'phrase' });

	const onSubmit = handleSubmit(async (values) => {
		await onConfirm(values.phrase);
	});

	return {
		control,
		errors,
		canConfirm: !requiresPhrase || isEveryAccountPhrase(phrase),
		onSubmit,
	};
}
