'use client';

import { type ReactNode, useEffect } from 'react';

import { useAppSelector, useAppStore } from '@/app/store';

import { selectSessionStatus } from '@/entities/session';

import {
	socketClosed,
	socketCreated,
	socketReconnectFailed,
} from '@/shared/api';

export type RealtimeProviderProps = { children: ReactNode };

export function RealtimeProvider({
	children,
}: RealtimeProviderProps): ReactNode {
	const store = useAppStore();
	const signedIn = useAppSelector(
		(state) => selectSessionStatus(state) === 'signed-in',
	);

	// Imported only once signed in, so socket.io and the reactions stay off the sign-in pages.
	useEffect(() => {
		if (!signedIn) return;

		let cancelled = false;
		let stop: (() => void) | undefined;
		void import('./realtime/realtime-runtime').then(
			({ startRealtimeRuntime }) => {
				// Ended or unmounted meanwhile: a late start would add a second runtime and socket.
				if (!cancelled) stop = startRealtimeRuntime(store);
			},
			() => {
				if (cancelled) return;
				// No chunk, no socket: show Offline rather than no badge at all.
				store.dispatch(socketCreated());
				store.dispatch(socketReconnectFailed());
				stop = () => store.dispatch(socketClosed());
			},
		);

		return () => {
			cancelled = true;
			stop?.();
		};
	}, [store, signedIn]);

	return children;
}
