'use client';

import { type JSX, type ReactNode, useState } from 'react';
import { Provider } from 'react-redux';
import { usePathname } from 'next/navigation';
import { ThemeProvider } from 'next-themes';
import { NuqsAdapter } from 'nuqs/adapters/next/app';

import { type AppStore, makeStore } from '@/app/store';

import {
	ErrorBoundary,
	ModalProvider,
	ModalRenderer,
	Toaster as ToasterContainer,
} from '@/shared/ui';

import { CloseModalsOnSessionChange } from './close-modals-on-session-change';
import { ForgetProductBatchesOnSessionChange } from './forget-product-batches-on-session-change';
import { RealtimeProvider } from './realtime-provider';
import { SessionGate } from './session-gate';

// Modals and toasts: outside SessionGate so it can't unmount them, inside Redux so modals can read the store.
export const AppProvider = ({
	children,
}: {
	children: ReactNode;
}): JSX.Element => {
	const [store] = useState<AppStore>(() => makeStore());
	const pathname = usePathname();

	return (
		<ThemeProvider
			attribute="class"
			defaultTheme="system"
			enableSystem
			disableTransitionOnChange
		>
			<NuqsAdapter>
				<ErrorBoundary resetKey={pathname}>
					<Provider store={store}>
						<ModalProvider>
							<CloseModalsOnSessionChange />
							<ForgetProductBatchesOnSessionChange />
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
