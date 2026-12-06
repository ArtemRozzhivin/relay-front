import { configureStore } from '@reduxjs/toolkit';

import { api, fetchErrorToastMiddleware } from '@/shared/api';

import rootReducer, { type RootState } from './root-reducer';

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
