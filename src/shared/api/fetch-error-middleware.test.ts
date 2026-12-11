import { configureStore } from '@reduxjs/toolkit';
import { http, HttpResponse } from 'msw';
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	type MockInstance,
	vi,
} from 'vitest';

import { API_ROUTES, NETWORK_ERROR_MESSAGE } from '@/shared/config';
import { toast } from '@/shared/ui';

import { job } from '@/__tests__/fixtures';

import { api } from './api';
import { fetchErrorToastMiddleware } from './fetch-error-middleware';
import { apiUrl, fail, ok, server } from './msw';

const JOB_ID = '5b1f3c2d-8e4a-4f6b-9c7d-1a2b3c4d5e6f';

const CANCEL_URL = `${apiUrl}${API_ROUTES.JOBS.CANCEL(JOB_ID)}`;
const LIST_URL = `${apiUrl}${API_ROUTES.JOBS.LIST}`;

const probeApi = api.injectEndpoints({
	endpoints: (build) => ({
		middlewareProbeCancel: build.mutation<unknown, string>({
			query: (id) => ({ url: API_ROUTES.JOBS.CANCEL(id), method: 'POST' }),
		}),
		middlewareProbeList: build.query<unknown, void>({
			query: () => API_ROUTES.JOBS.LIST,
		}),
	}),
});

function makeProbeStore() {
	return configureStore({
		reducer: { [api.reducerPath]: api.reducer },
		middleware: (getDefaultMiddleware) =>
			getDefaultMiddleware().concat(api.middleware, fetchErrorToastMiddleware),
	});
}

type ProbeStore = ReturnType<typeof makeProbeStore>;

async function cancel(store: ProbeStore) {
	return await store.dispatch(
		probeApi.endpoints.middlewareProbeCancel.initiate(JOB_ID),
	);
}

async function list(store: ProbeStore) {
	return await store.dispatch(
		probeApi.endpoints.middlewareProbeList.initiate(undefined, {
			forceRefetch: true,
		}),
	);
}

let toastError: MockInstance<typeof toast.error>;

beforeEach(() => {
	toastError = vi.spyOn(toast, 'error').mockReturnValue('toast-id');
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('fetchErrorToastMiddleware', () => {
	it('WHEN a mutation gets no answer THEN one network toast, and the store still records the failure', async () => {
		server.use(http.post(CANCEL_URL, () => HttpResponse.error()));

		const result = await cancel(makeProbeStore());

		expect(toastError).toHaveBeenCalledExactlyOnceWith(NETWORK_ERROR_MESSAGE, {
			id: 'relay-network-error',
		});
		expect(result.error).toMatchObject({ status: 'FETCH_ERROR' });
	});

	it('WHEN Relay refuses a mutation THEN no toast (the entity hook words it)', async () => {
		server.use(
			http.post(CANCEL_URL, () =>
				fail(409, 'JOB_ALREADY_FINISHED', 'Job already finished'),
			),
		);

		await cancel(makeProbeStore());

		expect(toastError).not.toHaveBeenCalled();
	});

	it('WHEN a query gets no answer THEN no toast (its ErrorState shows the copy inline)', async () => {
		server.use(http.get(LIST_URL, () => HttpResponse.error()));

		const result = await list(makeProbeStore());

		expect(result.isError).toBe(true);
		expect(toastError).not.toHaveBeenCalled();
	});

	it('WHEN a mutation succeeds THEN no toast', async () => {
		server.use(
			http.post(CANCEL_URL, () =>
				ok(job({ id: JOB_ID, status: 'CANCELLED' }), { status: 202 }),
			),
		);

		await cancel(makeProbeStore());

		expect(toastError).not.toHaveBeenCalled();
	});
});
