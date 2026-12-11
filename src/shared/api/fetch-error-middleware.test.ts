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
import { apiUrl, fail, ok, page, server } from './msw';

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
let toastDismiss: MockInstance<typeof toast.dismiss>;

beforeEach(() => {
	toastError = vi.spyOn(toast, 'error').mockReturnValue('toast-id');
	toastDismiss = vi.spyOn(toast, 'dismiss').mockReturnValue('toast-id');
});

async function afterNetworkToast(): Promise<ProbeStore> {
	const store = makeProbeStore();
	server.use(http.post(CANCEL_URL, () => HttpResponse.error()));
	await cancel(store);
	expect(toastError).toHaveBeenCalledOnce();
	return store;
}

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

	describe('the network toast once Relay answers again', () => {
		it('WHEN a query then gets its answer THEN the toast is dismissed, once', async () => {
			const store = await afterNetworkToast();
			server.use(http.get(LIST_URL, () => ok(page([job()]))));

			await list(store);
			await list(store);

			expect(toastDismiss).toHaveBeenCalledExactlyOnceWith(
				'relay-network-error',
			);
		});

		it('WHEN Relay then refuses a mutation THEN the toast is dismissed (it answered)', async () => {
			const store = await afterNetworkToast();
			server.use(
				http.post(CANCEL_URL, () =>
					fail(409, 'JOB_ALREADY_FINISHED', 'Job already finished'),
				),
			);

			await cancel(store);

			expect(toastDismiss).toHaveBeenCalledExactlyOnceWith(
				'relay-network-error',
			);
		});

		it('WHEN a query then gets no answer either THEN the toast stays', async () => {
			const store = await afterNetworkToast();
			server.use(http.get(LIST_URL, () => HttpResponse.error()));

			await list(store);

			expect(toastDismiss).not.toHaveBeenCalled();
		});

		it('WHEN Relay answers and no network toast was shown THEN nothing is dismissed', async () => {
			server.use(http.get(LIST_URL, () => ok(page([job()]))));

			await list(makeProbeStore());

			expect(toastDismiss).not.toHaveBeenCalled();
		});
	});
});
