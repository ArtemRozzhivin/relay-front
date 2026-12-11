'use client';

import { type JSX, useEffect, useRef } from 'react';

import { NETWORK_ERROR_MESSAGE } from '@/shared/config';
import { ErrorState } from '@/shared/ui';

const TITLE = "Can't reach Relay";

// Retry swaps this screen for the loader, so whether it was pressed has to outlive the unmount.
let retryPressed = false;

export type StartupUnavailableProps = { onRetry: () => void };

export function StartupUnavailable({
	onRetry,
}: StartupUnavailableProps): JSX.Element {
	const mainRef = useRef<HTMLElement>(null);

	useEffect(() => {
		const routeTitle = document.title;
		document.title = TITLE;
		return () => {
			document.title = routeTitle;
		};
	}, []);

	useEffect(() => {
		if (!retryPressed) return;
		retryPressed = false;
		mainRef.current?.querySelector('button')?.focus();
	}, []);

	return (
		<main
			ref={mainRef}
			className="flex min-h-screen items-center justify-center p-6"
		>
			<ErrorState
				title={TITLE}
				titleAs="h1"
				message={NETWORK_ERROR_MESSAGE}
				onRetry={() => {
					retryPressed = true;
					onRetry();
				}}
			/>
		</main>
	);
}
