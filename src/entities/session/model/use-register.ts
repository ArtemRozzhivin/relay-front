'use client';

import { useCallback, useState } from 'react';
import { useDispatch } from 'react-redux';

import { getRelayError } from '@/shared/api';
import type { RelayError, SignedIn } from '@/shared/types';

import { useRegisterMutation } from '../api/session';
import type { RegisterRequest } from './register';
import { emailRemembered } from './session.slice';
import { useSignIn } from './use-sign-in';

export type RegisterStep = 'register' | 'sign-in';

// A failed 'sign-in' step means the account exists but nobody is signed in.
export type RegisterResult =
	| { ok: true; data: SignedIn }
	| { ok: false; step: RegisterStep; error: RelayError };

export interface UseRegisterReturn {
	register: (credentials: RegisterRequest) => Promise<RegisterResult>;
	isLoading: boolean;
}

export function useRegister(): UseRegisterReturn {
	const dispatch = useDispatch();
	const [mutate] = useRegisterMutation();
	const { signIn } = useSignIn();
	const [isLoading, setIsLoading] = useState(false);

	const register = useCallback(
		async (credentials: RegisterRequest): Promise<RegisterResult> => {
			setIsLoading(true);
			try {
				const failed = await mutate(credentials)
					.unwrap()
					.then(
						() => null,
						(caught: unknown) => getRelayError(caught),
					);
				if (failed) return { ok: false, step: 'register', error: failed };

				dispatch(emailRemembered(credentials.email));

				const session = await signIn(credentials);
				return session.ok
					? session
					: { ok: false, step: 'sign-in', error: session.error };
			} finally {
				setIsLoading(false);
			}
		},
		[dispatch, mutate, signIn],
	);

	return { register, isLoading };
}
