import { combineReducers } from '@reduxjs/toolkit';

import { sessionReducer } from '@/entities/session';

import { api, socketStatusReducer } from '@/shared/api';

const rootReducer = combineReducers({
	[api.reducerPath]: api.reducer,
	session: sessionReducer,
	socketStatus: socketStatusReducer,
	// plop:reducer
});

// From the reducer, not the store, so makeStore can take Partial<RootState> without a type cycle.
export type RootState = ReturnType<typeof rootReducer>;

export default rootReducer;
