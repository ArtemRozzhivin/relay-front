import { combineReducers } from '@reduxjs/toolkit';

import { sessionReducer } from '@/entities/session';

import { api, socketStatusReducer } from '@/shared/api';

/**
 * The app's state (C11). Server data lives in the RTK Query cache (`api`);
 * the two slices hold client state only: the tab's session (C7) and its
 * socket's connection status (C8). The keys `session` and `socketStatus` are
 * the ones the slices' own selectors read (`WithSessionState`,
 * `SocketStatusRootState`), so renaming one breaks them.
 */
const rootReducer = combineReducers({
	[api.reducerPath]: api.reducer,
	session: sessionReducer,
	socketStatus: socketStatusReducer,
	// plop:reducer
});

/**
 * The whole store state. Defined from the reducer, not the store, so
 * `makeStore` can take a `Partial<RootState>` without a type cycle. Only
 * `src/app` imports it: lower layers type their selectors on their own key.
 */
export type RootState = ReturnType<typeof rootReducer>;

export default rootReducer;
