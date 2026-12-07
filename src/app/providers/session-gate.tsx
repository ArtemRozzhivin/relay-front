'use client';

import type { ReactNode } from 'react';

import { useAppSelector } from '@/app/store';

import { selectSessionStatus } from '@/entities/session';

import { PageLoading } from '@/shared/ui';

import { StartupUnavailable } from './session/startup-unavailable';
import { useSessionRuntime } from './session/use-session-runtime';

export type SessionGateProps = { children: ReactNode };

export function SessionGate({ children }: SessionGateProps): ReactNode {
	const status = useAppSelector(selectSessionStatus);
	const { phase, retry } = useSessionRuntime();

	// The server renders the loader too: only this tab's memory can know the session.
	if (phase !== 'settled' || status === 'unknown') {
		return <PageLoading className="min-h-screen" />;
	}
	if (status === 'unavailable') return <StartupUnavailable onRetry={retry} />;

	return children;
}
