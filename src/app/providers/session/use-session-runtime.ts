'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from 'react-redux';

import type { AppStore } from '@/app/store';

import {
	selectSessionStatus,
	signedIn,
	signedOut,
	startupUnavailable,
} from '@/entities/session';

import { getAccessToken } from '@/shared/api';

import { type SessionRuntime, startSessionRuntime } from './session-runtime';
import {
	refreshOnStartup,
	retryStartupRefresh,
	type StartupAnswer,
} from './startup-refresh';

const useAppStore = useStore.withTypes<AppStore>();

export type StartupPhase = 'pending' | 'retrying' | 'settled';

export type UseSessionRuntimeReturn = {
	phase: StartupPhase;
	retry: () => void;
};

function settleStartup(
	store: AppStore,
	runtime: SessionRuntime,
	outcome: StartupAnswer,
): void {
	// The held token may be newer than the answer: a later gate reuses the tab's first answer.
	runtime.adoptHeldToken();
	const status = selectSessionStatus(store.getState());

	if (outcome === 'unavailable') {
		store.dispatch(startupUnavailable());
	} else if (outcome === 'signed-out') {
		if (status === 'unknown' || status === 'unavailable') {
			store.dispatch(signedOut());
		}
	} else if (getAccessToken() !== null && status !== 'signed-in') {
		// Only a token whose claims the runtime couldn't read gets here; the handler's user stands in.
		store.dispatch(signedIn(outcome.user));
	}
}

export function useSessionRuntime(): UseSessionRuntimeReturn {
	const store = useAppStore();
	const [phase, setPhase] = useState<StartupPhase>('pending');
	const runtimeRef = useRef<SessionRuntime | null>(null);

	const settle = useCallback(
		(runtime: SessionRuntime, started: Promise<StartupAnswer>) => {
			void started.then((outcome) => {
				// A runtime stopped by Strict Mode's unmount leaves the answer to its successor.
				if (runtimeRef.current !== runtime) return;
				settleStartup(store, runtime, outcome);
				setPhase('settled');
			});
		},
		[store],
	);

	useEffect(() => {
		const runtime = startSessionRuntime(store);
		runtimeRef.current = runtime;
		settle(runtime, refreshOnStartup());

		return () => {
			runtime.stop();
			runtimeRef.current = null;
		};
	}, [store, settle]);

	const retry = useCallback(() => {
		const runtime = runtimeRef.current;
		if (!runtime) return;

		setPhase('retrying');
		settle(runtime, retryStartupRefresh());
	}, [settle]);

	return { phase, retry };
}
