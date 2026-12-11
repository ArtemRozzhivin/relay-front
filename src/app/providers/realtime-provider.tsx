'use client';

import { type ReactNode, useEffect } from 'react';

import { useAppStore } from '@/app/store';

import { startRealtimeRuntime } from './realtime/realtime-runtime';

export type RealtimeProviderProps = { children: ReactNode };

export function RealtimeProvider({
	children,
}: RealtimeProviderProps): ReactNode {
	const store = useAppStore();

	useEffect(() => startRealtimeRuntime(store), [store]);

	return children;
}
