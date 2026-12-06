'use client';

import { JSX, ReactNode, useState } from 'react';
import { Provider } from 'react-redux';
import { ThemeProvider } from 'next-themes';
import { NuqsAdapter } from 'nuqs/adapters/next/app';

import { type AppStore, makeStore } from '@/app/store';

import {
	ErrorBoundary,
	ModalProvider,
	ModalRenderer,
	Toaster as ToasterContainer,
} from '@/shared/ui';

import { RealtimeProvider } from './realtime-provider';
import { SessionGate } from './session-gate';

/**
 * Every provider the app needs, rendered once by `app/layout.tsx` (C11,
 * SHELL-06): ThemeProvider › NuqsAdapter › ErrorBoundary › Redux ›
 * ModalProvider › SessionGate › RealtimeProvider › children.
 *
 * `ModalRenderer` and the Toaster sit outside `SessionGate`, so they stay
 * mounted whatever the gate shows (its loader, "Can't reach Relay", or the
 * route), and inside Redux and `ModalProvider`, so modal content can use the
 * store. This file is frozen after G1: F2.3 and F3.4 fill the slots in their
 * own files.
 *
 * Side effect: creates the tab's one Redux store on first render.
 */
export const AppProvider = ({
	children,
}: {
	children: ReactNode;
}): JSX.Element => {
	const [store] = useState<AppStore>(() => makeStore());

	return (
		<ThemeProvider
			attribute="class"
			defaultTheme="system"
			enableSystem
			disableTransitionOnChange
		>
			<NuqsAdapter>
				<ErrorBoundary>
					<Provider store={store}>
						<ModalProvider>
							<SessionGate>
								<RealtimeProvider>{children}</RealtimeProvider>
							</SessionGate>
							<ModalRenderer />
							<ToasterContainer />
						</ModalProvider>
					</Provider>
				</ErrorBoundary>
			</NuqsAdapter>
		</ThemeProvider>
	);
};
