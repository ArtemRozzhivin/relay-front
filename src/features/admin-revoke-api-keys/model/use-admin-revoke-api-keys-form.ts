'use client';

import { type FormEvent, type RefObject, useState } from 'react';

import { useFocusFirstInvalid } from '@/shared/lib/hooks';

import {
	adminRevokeApiKeysDefaultValues,
	adminRevokeApiKeysSchema,
	type AdminRevokeApiKeysValues,
} from './admin-revoke-api-keys.schema';

interface UseAdminRevokeApiKeysFormOptions {
	requiresPhrase: boolean;
	isBusy: boolean;
	onConfirm: (phrase: string) => Promise<void>;
}

interface UseAdminRevokeApiKeysFormResult {
	formRef: RefObject<HTMLFormElement | null>;
	phrase: string;
	setPhrase: (phrase: string) => void;
	phraseError: string | null;
	submitCount: number;
	onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export function useAdminRevokeApiKeysForm({
	requiresPhrase,
	isBusy,
	onConfirm,
}: UseAdminRevokeApiKeysFormOptions): UseAdminRevokeApiKeysFormResult {
	const [values, setValues] = useState<AdminRevokeApiKeysValues>(
		adminRevokeApiKeysDefaultValues,
	);
	const [phraseError, setPhraseError] = useState<string | null>(null);
	const [submitCount, setSubmitCount] = useState(0);
	const formRef = useFocusFirstInvalid<HTMLFormElement>(submitCount);

	const validate = (next: AdminRevokeApiKeysValues): string | null => {
		const result = adminRevokeApiKeysSchema(requiresPhrase).safeParse(next);
		return result.success ? null : (result.error.issues[0]?.message ?? null);
	};

	const setPhrase = (phrase: string): void => {
		const next = { ...values, phrase };
		setValues(next);
		// Checked while typed only after a submit, so the message never shows before the first try.
		if (submitCount > 0) setPhraseError(validate(next));
	};

	const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
		event.preventDefault();
		// A second press can land before the button re-renders aria-disabled.
		if (isBusy) return;
		const error = validate(values);
		setPhraseError(error);
		setSubmitCount((count) => count + 1);
		if (error === null) void onConfirm(values.phrase);
	};

	return {
		formRef,
		phrase: values.phrase,
		setPhrase,
		phraseError,
		submitCount,
		onSubmit,
	};
}
