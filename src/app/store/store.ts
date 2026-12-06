import { configureStore } from '@reduxjs/toolkit';

import { api, fetchErrorToastMiddleware } from '@/shared/api';

import rootReducer, { type RootState } from './root-reducer';

/**
 * Creates a Redux store: the root reducer (`api`, `session`, `socketStatus`),
 * the RTK Query middleware and the network-error toast for mutations (C11).
 * `AppProvider` makes one per tab; tests make a fresh one per render.
 *
 * @param preloadedState - Slices to start from instead of their initial
 *   state (tests use it for a signed-in session); a slice left out starts
 *   from its reducer's initial state.
 * @returns A new store; nothing is shared between two calls.
 */
export function makeStore(preloadedState?: Partial<RootState>) {
	return configureStore({
		reducer: rootReducer,
		preloadedState,
		middleware: (getDefaultMiddleware) =>
			getDefaultMiddleware().concat(api.middleware, fetchErrorToastMiddleware),
		devTools: process.env.NODE_ENV !== 'production',
	});
}

export type AppStore = ReturnType<typeof makeStore>;
export type AppDispatch = AppStore['dispatch'];
