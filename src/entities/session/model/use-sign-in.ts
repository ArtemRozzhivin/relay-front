'use client';

import { useCallback, useState } from 'react';
import { useDispatch } from 'react-redux';

import { setAccessToken } from '@/shared/api';
import type { Result, SignedIn } from '@/shared/types';

import { requestSignIn } from '../api/session-route-client';
import { signedIn } from './session.slice';
import type { SignInRequest } from './sign-in';

export interface UseSignInReturn {
	signIn: (credentials: SignInRequest) => Promise<Result<SignedIn>>;
	isLoading: boolean;
}

export function useSignIn(): UseSignInReturn {
	const dispatch = useDispatch();
	const [isLoading, setIsLoading] = useState(false);

	const signIn = useCallback(
		async (credentials: SignInRequest): Promise<Result<SignedIn>> => {
			setIsLoading(true);
			try {
				const result = await requestSignIn(credentials);

				if (result.ok) {
					setAccessToken(result.data.accessToken);
					// After the token: the viewer the gate decodes from it lacks createdAt, and this one wins.
					dispatch(signedIn(result.data.user));
				}
				return result;
			} finally {
				setIsLoading(false);
			}
		},
		[dispatch],
	);

	return { signIn, isLoading };
}
