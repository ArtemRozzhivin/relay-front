'use client';

import { useCallback, useState } from 'react';
import { useDispatch } from 'react-redux';
import type { Dispatch } from '@reduxjs/toolkit';

import {
	api,
	broadcastSignedOut,
	clearAccessToken,
	getAccessToken,
	withSessionLock,
} from '@/shared/api';
import { HTTP_STATUS_CODES } from '@/shared/config';

import { requestSignOut } from '../api/session-route-client';
import { signedOut } from './session.slice';

export type EndSessionResult = { cookieCleared: boolean; revoked: boolean };

export interface UseEndSessionReturn {
	endSession: () => Promise<EndSessionResult>;
	isLoading: boolean;
}

function endHere(dispatch: Dispatch): void {
	clearAccessToken();
	dispatch(signedOut());
	dispatch(api.util.resetApiState());
	broadcastSignedOut();
}

async function signOutHere(dispatch: Dispatch): Promise<EndSessionResult> {
	// Read at the call: under the lock, a refresh that held it may have just replaced the token.
	const answer = await requestSignOut(getAccessToken());
	endHere(dispatch);
	return {
		cookieCleared: answer.ok,
		// The handler's 200 { revoked: false } still clears the cookie, but the API revoked nothing.
		revoked: answer.ok && answer.data.status === HTTP_STATUS_CODES.NO_CONTENT,
	};
}

export function useEndSession(): UseEndSessionReturn {
	const dispatch = useDispatch();
	const [isLoading, setIsLoading] = useState(false);

	const endSession = useCallback(async (): Promise<EndSessionResult> => {
		setIsLoading(true);
		try {
			return await withSessionLock(() => signOutHere(dispatch));
		} catch {
			// The lock itself failed: revoking without it is a smaller risk than leaving the cookie live.
			return await signOutHere(dispatch);
		} finally {
			setIsLoading(false);
		}
	}, [dispatch]);

	return { endSession, isLoading };
}
