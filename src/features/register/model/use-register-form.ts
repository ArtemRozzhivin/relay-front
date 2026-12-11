'use client';

import { type BaseSyntheticEvent, type RefObject, useState } from 'react';
import { type Control, type FieldErrors, useForm } from 'react-hook-form';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';

import {
	type Credentials,
	credentialsDefaultValues,
	credentialsFailureMessage,
	credentialsSchema,
	useRegister,
} from '@/entities/session';

import { API_ERROR_CODES, rateLimitMessage } from '@/shared/config';
import { safeReturnPath } from '@/shared/lib';
import {
	useFocusFirstInvalid,
	useRetryAfterCountdown,
} from '@/shared/lib/hooks';

import { registerFailureMessage } from '../lib';

export type UseRegisterFormOptions = {
	next: string | null;
	signInHref: string;
};

export interface UseRegisterFormResult {
	formRef: RefObject<HTMLFormElement | null>;
	control: Control<Credentials>;
	errors: FieldErrors<Credentials>;
	formError: string | null;
	isEmailTaken: boolean;
	onSubmit: (event?: BaseSyntheticEvent) => void;
	isLoading: boolean;
	isBlocked: boolean;
}

export function useRegisterForm({
	next,
	signInHref,
}: UseRegisterFormOptions): UseRegisterFormResult {
	const router = useRouter();
	const {
		control,
		handleSubmit,
		setError,
		formState: { errors, isSubmitting, submitCount },
	} = useForm<Credentials>({
		resolver: zodResolver(credentialsSchema),
		defaultValues: credentialsDefaultValues,
		mode: 'onTouched',
		shouldFocusError: false,
	});
	const formRef = useFocusFirstInvalid<HTMLFormElement>(submitCount);
	const [formError, setFormError] = useState<string | null>(null);
	const [isEmailTaken, setIsEmailTaken] = useState(false);
	const { register: createAccount } = useRegister();
	const countdown = useRetryAfterCountdown();

	const submit = handleSubmit(async (values) => {
		setFormError(null);
		setIsEmailTaken(false);
		const result = await createAccount(values);

		if (result.ok) {
			router.replace(safeReturnPath(next));
			return;
		}
		// The account exists but nobody is signed in: the sign-in page takes over, prefilled.
		if (result.step === 'sign-in') {
			router.replace(signInHref);
			return;
		}

		const { error } = result;
		setIsEmailTaken(error.code === API_ERROR_CODES.EMAIL_ALREADY_REGISTERED);
		setFormError(
			credentialsFailureMessage(error, {
				setError,
				startWait: countdown.start,
				otherwise: registerFailureMessage,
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
		isEmailTaken,
		onSubmit,
		isLoading: isSubmitting,
		isBlocked: countdown.isBlocked,
	};
}
