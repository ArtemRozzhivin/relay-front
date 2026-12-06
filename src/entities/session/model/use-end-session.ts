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

import { requestSignOut } from '../api/session-route-client';
import { signedOut } from './session.slice';

export interface UseEndSessionReturn {
	endSession: () => Promise<void>;
	isLoading: boolean;
}

function endHere(dispatch: Dispatch): void {
	clearAccessToken();
	dispatch(signedOut());
	dispatch(api.util.resetApiState());
	broadcastSignedOut();
}

export function useEndSession(): UseEndSessionReturn {
	const dispatch = useDispatch();
	const [isLoading, setIsLoading] = useState(false);

	const endSession = useCallback(async (): Promise<void> => {
		setIsLoading(true);
		try {
			await withSessionLock(async () => {
				// Read inside the lock: a refresh that held it may have just replaced the token.
				await requestSignOut(getAccessToken());
				endHere(dispatch);
			});
		} catch {
			// The lock itself failed; this browser signs out all the same.
			endHere(dispatch);
		} finally {
			setIsLoading(false);
		}
	}, [dispatch]);

	return { endSession, isLoading };
}
