'use client';

import { type BaseSyntheticEvent, type RefObject, useState } from 'react';
import { type Control, type FieldErrors, useForm } from 'react-hook-form';
import { useSelector } from 'react-redux';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';

import {
	type Credentials,
	credentialsDefaultValues,
	credentialsFailureMessage,
	credentialsSchema,
	selectRememberedEmail,
	useSignIn,
} from '@/entities/session';

import { rateLimitMessage } from '@/shared/config';
import { safeReturnPath } from '@/shared/lib';
import {
	useFocusFirstInvalid,
	useRetryAfterCountdown,
} from '@/shared/lib/hooks';

import { signInFailureMessage } from '../lib';

export interface UseSignInFormResult {
	formRef: RefObject<HTMLFormElement | null>;
	control: Control<Credentials>;
	errors: FieldErrors<Credentials>;
	formError: string | null;
	isAccountReady: boolean;
	onSubmit: (event?: BaseSyntheticEvent) => void;
	isLoading: boolean;
	isBlocked: boolean;
}

export function useSignInForm(next: string | null): UseSignInFormResult {
	const router = useRouter();
	const rememberedEmail = useSelector(selectRememberedEmail);
	const {
		control,
		handleSubmit,
		setError,
		formState: { errors, isSubmitting, submitCount },
	} = useForm<Credentials>({
		resolver: zodResolver(credentialsSchema),
		defaultValues: {
			...credentialsDefaultValues,
			email: rememberedEmail ?? '',
		},
		mode: 'onTouched',
		shouldFocusError: false,
	});
	const formRef = useFocusFirstInvalid<HTMLFormElement>(submitCount);
	const [formError, setFormError] = useState<string | null>(null);
	const { signIn } = useSignIn();
	const countdown = useRetryAfterCountdown();

	const submit = handleSubmit(async (values) => {
		setFormError(null);
		const result = await signIn(values);

		if (result.ok) {
			router.replace(safeReturnPath(next));
			return;
		}
		setFormError(
			credentialsFailureMessage(result.error, {
				setError,
				startWait: countdown.start,
				otherwise: signInFailureMessage,
			}),
		);
	});

	const onSubmit = (event?: BaseSyntheticEvent): void => {
		// The button is aria-disabled, not disabled, so a press while busy or blocked still lands here.
		if (isSubmitting || countdown.isBlocked) event?.preventDefault();
		else void submit(event);
	};

	return {
		formRef,
		control,
		errors,
		formError: countdown.isBlocked
			? rateLimitMessage(countdown.remaining)
			: formError,
		isAccountReady: rememberedEmail !== null,
		onSubmit,
		isLoading: isSubmitting,
		isBlocked: countdown.isBlocked,
	};
}
