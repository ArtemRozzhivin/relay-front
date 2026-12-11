'use client';

import { type BaseSyntheticEvent, type RefObject, useState } from 'react';
import { type Control, type FieldErrors, useForm } from 'react-hook-form';
import { useSelector } from 'react-redux';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';

import { selectRememberedEmail, useSignIn } from '@/entities/session';

import {
	API_ERROR_CODES,
	rateLimitMessage,
	VALIDATION_ERROR_MESSAGE,
} from '@/shared/config';
import { applyServerFieldErrors, safeReturnPath } from '@/shared/lib';
import {
	useFocusFirstInvalid,
	useRetryAfterCountdown,
} from '@/shared/lib/hooks';

import { signInFailureMessage } from '../lib';
import {
	signInDefaultValues,
	signInSchema,
	type SignInValues,
} from './sign-in.schema';

// Any other path the API names has no field on screen, so it falls to the form-level message.
const SERVER_FIELDS = { email: 'email', password: 'password' } as const;

export interface UseSignInFormResult {
	formRef: RefObject<HTMLFormElement | null>;
	control: Control<SignInValues>;
	errors: FieldErrors<SignInValues>;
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
	} = useForm<SignInValues>({
		resolver: zodResolver(signInSchema),
		defaultValues: { ...signInDefaultValues, email: rememberedEmail ?? '' },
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

		const { error } = result;
		if (
			error.code === API_ERROR_CODES.TOO_MANY_REQUESTS &&
			error.retryAfterSeconds
		) {
			countdown.start(error.retryAfterSeconds);
			return;
		}
		if (error.code === API_ERROR_CODES.VALIDATION_FAILED) {
			const unplaced = applyServerFieldErrors(
				setError,
				error.details,
				SERVER_FIELDS,
			);
			if (unplaced.length > 0 || error.details.length === 0) {
				setFormError(VALIDATION_ERROR_MESSAGE);
			}
			return;
		}
		setFormError(signInFailureMessage(error));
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
