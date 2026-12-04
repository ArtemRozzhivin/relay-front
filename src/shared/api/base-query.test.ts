// @vitest-environment node
// Under jsdom every fetchBaseQuery request fails ("Expected signal … to be an
// instance of AbortSignal", spike F0.5) until F1.9 bridges the two; Node's own
// fetch, Request and AbortSignal run the real base query here.
import { configureStore } from '@reduxjs/toolkit';
import type { BaseQueryApi } from '@reduxjs/toolkit/query';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';

import { server } from '@/shared/api/msw/server';
import { API_ROUTES, getPublicApiBaseUrl } from '@/shared/config';

import { api } from './api';
import { getRelayError } from './api-error';
import { baseQuery } from './base-query';
import { clearAccessToken, setAccessToken } from './session';

const API_URL = getPublicApiBaseUrl();
const REQUEST_ID = '3d9a51e2-8b1c-4c6f-9f0e-1a2b3c4d5e6f';
const HEADER_REQUEST_ID = 'b7e2c1d0-0a9f-4e8d-8c7b-6a5f4e3d2c1b';
const TOKEN = 'header.payload.signature';

function fakeApi(): BaseQueryApi {
	return {
		signal: new AbortController().signal,
		abort: () => undefined,
		dispatch: () => undefined,
		getState: () => ({}),
		extra: undefined,
		endpoint: 'test',
		type: 'query',
	};
}

const ok = (data: unknown) =>
	HttpResponse.json({ success: true, data, requestId: REQUEST_ID });

function fail(
	status: number,
	code: string,
	message: string,
	headers?: Record<string, string>,
) {
	return HttpResponse.json(
		{ success: false, error: { code, message }, requestId: REQUEST_ID },
		{ status, headers },
	);
}

afterEach(() => {
	clearAccessToken();
});

describe('baseQuery — headers', () => {
	it('WHEN the holder has a token THEN Authorization is "Bearer <token>"', async () => {
		let authorization: string | null = null;
		server.use(
			http.get(`${API_URL}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
				authorization = request.headers.get('Authorization');
				return ok({ items: [], nextCursor: null });
			}),
		);
		setAccessToken(TOKEN);

		const result = await baseQuery(API_ROUTES.JOBS.LIST, fakeApi(), {});

		expect(result.error).toBeUndefined();
		expect(authorization).toBe(`Bearer ${TOKEN}`);
	});

	it('WHEN the holder is empty THEN no Authorization header is sent', async () => {
		let hasAuthorization = true;
		server.use(
			http.get(`${API_URL}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
				hasAuthorization = request.headers.has('Authorization');
				return ok({ items: [], nextCursor: null });
			}),
		);

		await baseQuery(API_ROUTES.JOBS.LIST, fakeApi(), {});

		expect(hasAuthorization).toBe(false);
	});

	it('WHEN registering while a token is held THEN no Bearer goes to /auth/register', async () => {
		let hasAuthorization = true;
		server.use(
			http.post(`${API_URL}${API_ROUTES.AUTH.REGISTER}`, ({ request }) => {
				hasAuthorization = request.headers.has('Authorization');
				return HttpResponse.json(
					{ success: true, data: {}, requestId: REQUEST_ID },
					{ status: 201 },
				);
			}),
		);
		setAccessToken(TOKEN);

		await baseQuery(
			{
				url: API_ROUTES.AUTH.REGISTER,
				method: 'POST',
				body: { email: 'a@b.co', password: 'password1' },
			},
			fakeApi(),
			{},
		);

		expect(hasAuthorization).toBe(false);
	});

	it('WHEN the body is an object THEN it is JSON with Content-Type application/json', async () => {
		let contentType: string | null = null;
		let body: unknown = null;
		server.use(
			http.post(`${API_URL}${API_ROUTES.JOBS.CREATE}`, async ({ request }) => {
				contentType = request.headers.get('Content-Type');
				body = await request.json();
				return ok({});
			}),
		);

		await baseQuery(
			{ url: API_ROUTES.JOBS.CREATE, method: 'POST', body: { type: 'MOCK' } },
			fakeApi(),
			{},
		);

		expect(contentType).toBe('application/json');
		expect(body).toStrictEqual({ type: 'MOCK' });
	});

	it('WHEN the request has no body THEN no Content-Type and no credentials are sent', async () => {
		const id = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
		let contentType: string | null = 'unset';
		let credentials: RequestCredentials | null = null;
		server.use(
			http.post(`${API_URL}${API_ROUTES.JOBS.CANCEL(id)}`, ({ request }) => {
				contentType = request.headers.get('Content-Type');
				credentials = request.credentials;
				return ok({});
			}),
		);

		await baseQuery(
			{ url: API_ROUTES.JOBS.CANCEL(id), method: 'POST' },
			fakeApi(),
			{},
		);

		expect(contentType).toBeNull();
		expect(credentials).not.toBe('include');
	});
});

describe('baseQuery — errors', () => {
	it('WHEN the body carries a requestId THEN it wins over the header', async () => {
		server.use(
			http.get(`${API_URL}${API_ROUTES.JOBS.LIST}`, () =>
				fail(400, 'VALIDATION_FAILED', 'Request validation failed', {
					'X-Request-Id': HEADER_REQUEST_ID,
				}),
			),
		);

		const result = await baseQuery(API_ROUTES.JOBS.LIST, fakeApi(), {});

		expect(result.error).toMatchObject({ status: 400, requestId: REQUEST_ID });
	});

	it('WHEN the body is not an envelope THEN requestId comes from the X-Request-Id header', async () => {
		server.use(
			http.get(
				`${API_URL}${API_ROUTES.JOBS.LIST}`,
				() =>
					new HttpResponse('<html>502 Bad Gateway</html>', {
						status: 502,
						headers: {
							'Content-Type': 'text/html',
							'X-Request-Id': HEADER_REQUEST_ID,
						},
					}),
			),
		);

		const result = await baseQuery(API_ROUTES.JOBS.LIST, fakeApi(), {});

		expect(result.error?.requestId).toBe(HEADER_REQUEST_ID);
		expect(getRelayError(result.error)).toMatchObject({
			kind: 'unknown',
			status: 502,
			code: 'UNKNOWN_ERROR',
			requestId: HEADER_REQUEST_ID,
		});
	});

	it('WHEN a 429 carries Retry-After THEN retryAfterSeconds holds it and it is no cap', async () => {
		server.use(
			http.post(`${API_URL}${API_ROUTES.JOBS.CREATE}`, () =>
				fail(
					429,
					'TOO_MANY_REQUESTS',
					'Too many requests; retry after the seconds in Retry-After',
					{ 'Retry-After': '42' },
				),
			),
		);

		const result = await baseQuery(
			{ url: API_ROUTES.JOBS.CREATE, method: 'POST', body: { type: 'MOCK' } },
			fakeApi(),
			{},
		);

		expect(result.error?.retryAfterSeconds).toBe(42);
		expect(getRelayError(result.error)).toMatchObject({
			kind: 'api',
			code: 'TOO_MANY_REQUESTS',
			retryAfterSeconds: 42,
			isCap: false,
			message: 'Too many requests — try again in 42 s.',
		});
	});

	it('WHEN a 429 has no Retry-After THEN retryAfterSeconds is null and it is a cap', async () => {
		const message =
			'At most 3 import.csv jobs can be unfinished at once; send this one when one of them finishes';
		server.use(
			http.post(`${API_URL}${API_ROUTES.JOBS.CREATE}`, () =>
				fail(429, 'TOO_MANY_UNFINISHED_JOBS', message),
			),
		);

		const result = await baseQuery(
			{ url: API_ROUTES.JOBS.CREATE, method: 'POST', body: { type: 'MOCK' } },
			fakeApi(),
			{},
		);

		expect(result.error?.retryAfterSeconds).toBeNull();
		expect(getRelayError(result.error)).toMatchObject({
			isCap: true,
			message,
		});
	});

	it("WHEN fetch throws (no answer) THEN the error is kind 'network'", async () => {
		server.use(
			http.get(`${API_URL}${API_ROUTES.JOBS.LIST}`, () => HttpResponse.error()),
		);

		const result = await baseQuery(API_ROUTES.JOBS.LIST, fakeApi(), {});

		expect(result.error).toMatchObject({
			status: 'FETCH_ERROR',
			requestId: null,
			retryAfterSeconds: null,
		});
		expect(getRelayError(result.error)).toMatchObject({
			kind: 'network',
			status: null,
			code: 'NETWORK_ERROR',
			message: "Can't reach Relay. Check your connection.",
		});
	});
});

describe('api', () => {
	it('WHEN an injected endpoint fails THEN its error is a RelayQueryError from the base query', async () => {
		const probeApi = api.injectEndpoints({
			endpoints: (build) => ({
				probeJob: build.query<unknown, string>({
					query: (id) => API_ROUTES.JOBS.BY_ID(id),
				}),
			}),
			overrideExisting: true,
		});
		const id = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
		server.use(
			http.get(`${API_URL}${API_ROUTES.JOBS.BY_ID(id)}`, () =>
				fail(404, 'JOB_NOT_FOUND', 'Job not found'),
			),
		);
		const store = configureStore({
			reducer: { [api.reducerPath]: api.reducer },
			middleware: (getDefault) => getDefault().concat(api.middleware),
		});

		const result = await store.dispatch(
			probeApi.endpoints.probeJob.initiate(id),
		);

		expect(result.error).toMatchObject({ status: 404, requestId: REQUEST_ID });
		expect(getRelayError(result.error).code).toBe('JOB_NOT_FOUND');
	});
});
