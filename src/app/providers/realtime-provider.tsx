'use client';

import { type ReactNode, useEffect } from 'react';
import { useStore } from 'react-redux';

import type { AppStore } from '@/app/store';

import { startRealtimeRuntime } from './realtime/realtime-runtime';

const useAppStore = useStore.withTypes<AppStore>();

export type RealtimeProviderProps = { children: ReactNode };

export function RealtimeProvider({
	children,
}: RealtimeProviderProps): ReactNode {
	const store = useAppStore();

	useEffect(() => startRealtimeRuntime(store), [store]);

	return children;
}
