import { configureStore } from '@reduxjs/toolkit';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { API_ROUTES } from '@/shared/config';

import { job } from '@/__tests__/fixtures';

import { api } from './api';
import { apiUrl, ok, server } from './msw';
import { isTagSubscribed } from './tag-subscribers';

const watched = job({ status: 'RUNNING' });
const TAG = { type: 'Job', id: watched.id } as const;

const probeApi = api.injectEndpoints({
	endpoints: (build) => ({
		tagSubscribersProbe: build.query<unknown, string>({
			query: (id) => API_ROUTES.JOBS.BY_ID(id),
			providesTags: (_result, _error, id) => [{ type: 'Job', id }],
		}),
	}),
});

function makeProbeStore() {
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.BY_ID(watched.id)}`, () =>
			ok(watched),
		),
	);
	return configureStore({
		reducer: { [api.reducerPath]: api.reducer },
		middleware: (getDefaultMiddleware) =>
			getDefaultMiddleware().concat(api.middleware),
	});
}

describe('isTagSubscribed', () => {
	it('WHEN a subscribed query provides the tag THEN true, and false once it unsubscribes', async () => {
		const store = makeProbeStore();
		const read = store.dispatch(
			probeApi.endpoints.tagSubscribersProbe.initiate(watched.id),
		);
		await read;

		expect(store.dispatch(isTagSubscribed(TAG))).toBe(true);
		read.unsubscribe();
		expect(store.dispatch(isTagSubscribed(TAG))).toBe(false);
	});

	it('WHEN only a read with no subscription provides the tag THEN false', async () => {
		const store = makeProbeStore();
		await store.dispatch(
			probeApi.endpoints.tagSubscribersProbe.initiate(watched.id, {
				subscribe: false,
			}),
		);

		expect(store.dispatch(isTagSubscribed(TAG))).toBe(false);
	});

	it('WHEN no query provides the tag THEN false', () => {
		const store = makeProbeStore();

		expect(store.dispatch(isTagSubscribed(TAG))).toBe(false);
	});
});
