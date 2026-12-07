'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';

import { useEndSession } from '@/entities/session';

import { ROUTING_PATH } from '@/shared/config';

import { recordSignOutOutcome } from './incomplete-sign-out';

export interface UseSignOutReturn {
	signOut: () => Promise<void>;
	isSigningOut: boolean;
}

// One per tab across every control: a second one would send a token-less logout after the first
// and report its { revoked: false } as other devices still signed in.
let signingOut = false;
const listeners = new Set<() => void>();

function setSigningOut(value: boolean): void {
	signingOut = value;
	for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

const getSnapshot = (): boolean => signingOut;
const getServerSnapshot = (): boolean => false;

export function useSignOut(): UseSignOutReturn {
	const router = useRouter();
	const { endSession } = useEndSession();
	const isSigningOut = useSyncExternalStore(
		subscribe,
		getSnapshot,
		getServerSnapshot,
	);

	const signOut = useCallback(async (): Promise<void> => {
		// The module's flag, not the render's: a second click can land before any control re-renders.
		if (signingOut) return;

		setSigningOut(true);
		try {
			recordSignOutOutcome(await endSession());
			router.replace(ROUTING_PATH.LOGIN);
		} finally {
			setSigningOut(false);
		}
	}, [endSession, router]);

	return { signOut, isSigningOut };
}
