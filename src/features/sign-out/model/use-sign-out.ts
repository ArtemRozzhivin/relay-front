'use client';

import { useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';

import { useEndSession } from '@/entities/session';

import { ROUTING_PATH } from '@/shared/config';

import { recordSignOutOutcome } from './incomplete-sign-out';

export interface UseSignOutReturn {
	signOut: () => Promise<void>;
	isSigningOut: boolean;
}

export function useSignOut(): UseSignOutReturn {
	const router = useRouter();
	const { endSession, isLoading } = useEndSession();
	const running = useRef(false);

	const signOut = useCallback(async (): Promise<void> => {
		// A second click can land before the control re-renders disabled.
		if (running.current) return;

		running.current = true;
		try {
			const { cookieCleared } = await endSession();
			recordSignOutOutcome(cookieCleared);
			router.replace(ROUTING_PATH.LOGIN);
		} finally {
			running.current = false;
		}
	}, [endSession, router]);

	return { signOut, isSigningOut: isLoading };
}
