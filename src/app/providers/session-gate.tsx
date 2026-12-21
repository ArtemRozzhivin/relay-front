'use client';

import type { ReactNode } from 'react';

import { useAppSelector } from '@/app/store';

import { selectSessionStatus, StartupSettledContext } from '@/entities/session';

import { PageLoading } from '@/shared/ui';

import { StartupUnavailable } from './session/startup-unavailable';
import { useSessionRuntime } from './session/use-session-runtime';

export type SessionGateProps = {
	children: ReactNode;
	passThrough?: boolean;
};

export function SessionGate({
	children,
	passThrough = false,
}: SessionGateProps): ReactNode {
	const status = useAppSelector(selectSessionStatus);
	const { phase, retry } = useSessionRuntime();
	const settled = phase === 'settled';

	if (settled && status === 'unavailable') {
		return <StartupUnavailable onRetry={retry} />;
	}
	// The server renders the loader too: only this tab's memory can know the session.
	if (!passThrough && (!settled || status === 'unknown')) {
		return <PageLoading className="min-h-screen" />;
	}

	return (
		<StartupSettledContext value={settled}>{children}</StartupSettledContext>
	);
}
