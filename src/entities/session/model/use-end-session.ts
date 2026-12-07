'use client';

import { useCallback, useState } from 'react';
import { useStore } from 'react-redux';
import type { Dispatch, Store } from '@reduxjs/toolkit';

import {
	api,
	broadcastSignedOut,
	clearAccessToken,
	getAccessToken,
	withSessionLock,
} from '@/shared/api';
import { HTTP_STATUS_CODES } from '@/shared/config';

import { requestSignOut } from '../api/session-route-client';
import {
	selectSession,
	signedOut,
	type WithSessionState,
} from './session.slice';

export type EndSessionResult = { cookieCleared: boolean; revoked: boolean };

export interface UseEndSessionReturn {
	endSession: () => Promise<EndSessionResult>;
	isLoading: boolean;
}

type SessionStore = Store<WithSessionState>;

function endHere(dispatch: Dispatch): void {
	clearAccessToken();
	dispatch(signedOut());
	dispatch(api.util.resetApiState());
	broadcastSignedOut();
}

function endedByAnotherTab(store: SessionStore): boolean {
	const { status, endReason } = selectSession(store.getState());
	return (
		getAccessToken() === null &&
		status === 'signed-out' &&
		endReason === 'signed-out-elsewhere'
	);
}

async function signOutHere(store: SessionStore): Promise<EndSessionResult> {
	// That tab reports its own outcome. A token-less logout from here would find the cookie gone and
	// get { revoked: false }, a false warning. 'expired' still sends: there nothing was revoked.
	if (endedByAnotherTab(store)) return { cookieCleared: true, revoked: true };

	// Read at the call: under the lock, a refresh that held it may have just replaced the token.
	const answer = await requestSignOut(getAccessToken());
	endHere(store.dispatch);
	return {
		cookieCleared: answer.ok,
		// The handler's 200 { revoked: false } still clears the cookie, but the API revoked nothing.
		revoked: answer.ok && answer.data.status === HTTP_STATUS_CODES.NO_CONTENT,
	};
}

export function useEndSession(): UseEndSessionReturn {
	const store = useStore<WithSessionState>();
	const [isLoading, setIsLoading] = useState(false);

	const endSession = useCallback(async (): Promise<EndSessionResult> => {
		setIsLoading(true);
		try {
			return await withSessionLock(() => signOutHere(store));
		} catch {
			// The lock itself failed: revoking without it is a smaller risk than leaving the cookie live.
			return await signOutHere(store);
		} finally {
			setIsLoading(false);
		}
	}, [store]);

	return { endSession, isLoading };
}
