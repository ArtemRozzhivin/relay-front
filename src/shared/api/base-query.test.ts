// @vitest-environment node
import { configureStore, createReducer } from '@reduxjs/toolkit';
import type { BaseQueryApi, FetchArgs } from '@reduxjs/toolkit/query';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { server } from '@/shared/api/msw/server';
import {
	API_ROUTES,
	getPublicApiBaseUrl,
	RATE_LIMIT_FALLBACK_MESSAGE,
	REFRESH_RETRY_MS,
	SESSION_ROUTES,
} from '@/shared/config';
import { toast } from '@/shared/ui';

import { deferred, settle } from '@/__tests__/async';
import {
	fakeAccessToken,
	job,
	relayUser,
	submittedJob,
} from '@/__tests__/fixtures';

import { api } from './api';
import { getRelayError } from './api-error';
import { baseQuery } from './base-query';
import { fetchErrorToastMiddleware } from './fetch-error-middleware';
import {
	clearAccessToken,
	getAccessToken,
	getSessionGeneration,
	refreshSession,
	resetSessionStateForTests,
	sessionEnded,
	setAccessToken,
	withSessionLock,
} from './session';
import { toastRequestFailure } from './toast-request-failure';

const API_URL = getPublicApiBaseUrl();
const APP_ORIGIN = 'http://localhost:3001';
const REFRESH_URL = `${APP_ORIGIN}${SESSION_ROUTES.REFRESH}`;
const REQUEST_ID = '3d9a51e2-8b1c-4c6f-9f0e-1a2b3c4d5e6f';
const HEADER_REQUEST_ID = 'b7e2c1d0-0a9f-4e8d-8c7b-6a5f4e3d2c1b';
const TOKEN = 'header.payload.signature';
const OLD_TOKEN = 'old.access.token';
const NEW_TOKEN = 'new.access.token';
const ACCOUNT_TOKEN = fakeAccessToken({
	sub: '0f6b9a2e-6c1d-4e8f-9a0b-1c2d3e4f5a6b',
});
const ACCOUNT_TOKEN_RENEWED = fakeAccessToken({
	sub: '0f6b9a2e-6c1d-4e8f-9a0b-1c2d3e4f5a6b',
	iat: 1_800_000_000,
});
const OTHER_ACCOUNT_TOKEN = fakeAccessToken({
	sub: '9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a',
});
const JOB_ID = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const USER = {
	id: '0f6b9a2e-6c1d-4e8f-9a0b-1c2d3e4f5a6b',
	email: 'seller@example.com',
	role: 'USER',
} as const;

function fakeApi(
	dispatch: BaseQueryApi['dispatch'] = () => undefined,
): BaseQueryApi {
	return {
		signal: new AbortController().signal,
		abort: () => undefined,
		dispatch,
		getState: () => ({}),
		extra: undefined,
		endpoint: 'test',
		type: 'query',
	};
}

const MOCK_JOB = { type: 'MOCK', payload: { durationMs: 100 } };

const RETRY_ALL_BODY = {
	errorCode: 'ATTEMPTS_EXHAUSTED',
	deadLetteredTo: '2026-12-07T09:59:50.000Z',
	limit: 500,
	dryRun: false,
};

const retryAll = (): FetchArgs => ({
	url: API_ROUTES.JOBS.BULK_RETRY,
	method: 'POST',
	body: RETRY_ALL_BODY,
});

function answerRetryAll(accepted?: string) {
	const authorizations: (string | null)[] = [];
	server.use(
		http.post(`${API_URL}${API_ROUTES.JOBS.BULK_RETRY}`, ({ request }) => {
			const authorization = request.headers.get('Authorization');
			authorizations.push(authorization);
			return authorization === `Bearer ${accepted}`
				? ok({ redriven: 3, remaining: 0 }, 202)
				: unauthorized();
		}),
	);
	return authorizations;
}

const submitMockJob = (): FetchArgs => ({
	url: API_ROUTES.JOBS.CREATE,
	method: 'POST',
	body: MOCK_JOB,
	headers: { 'Idempotency-Key': 'e5d4c3b2-a1f0-4e9d-8c7b-6a5f4e3d2c1b' },
});

const ok = (data: unknown, status = 200) =>
	HttpResponse.json({ success: true, data, requestId: REQUEST_ID }, { status });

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

const unauthorized = () => fail(401, 'UNAUTHORIZED', 'Unauthorized');

const signedIn = (accessToken: string) =>
	HttpResponse.json({ accessToken, user: USER });

function createFakeLocks(): LockManager {
	const tails = new Map<string, Promise<void>>();

	const request = (name: string, callback: (lock: Lock | null) => unknown) => {
		const run = (tails.get(name) ?? Promise.resolve()).then(() =>
			callback({ name, mode: 'exclusive' } as Lock),
		);
		tails.set(
			name,
			run.then(
				() => undefined,
				() => undefined,
			),
		);
		return run;
	};

	return { request } as unknown as LockManager;
}

let fakeLocks: LockManager | undefined;

function installLocks(locks: LockManager | undefined): void {
	fakeLocks = locks;
	vi.stubGlobal(
		'navigator',
		new Proxy(navigator, {
			get: (target, property) =>
				property === 'locks'
					? fakeLocks
					: Reflect.get(target, property, target),
			has: (target, property) =>
				property === 'locks'
					? fakeLocks !== undefined
					: Reflect.has(target, property),
		}),
	);
}

function serveRefresh(answer: () => Response | Promise<Response>) {
	const calls = { count: 0 };
	server.use(
		http.post(REFRESH_URL, async () => {
			calls.count += 1;
			return await answer();
		}),
	);
	return calls;
}

type Sent = {
	authorization: string | null;
	idempotencyKey: string | null;
	body: unknown;
};

beforeEach(() => {
	// Node has no page: MSW resolves the refresh's relative URL against location.
	vi.stubGlobal('location', new URL(`${APP_ORIGIN}/jobs`));
	installLocks(createFakeLocks());
});

afterEach(() => {
	resetSessionStateForTests();
	clearAccessToken();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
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
				return ok(relayUser(), 201);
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
				return ok(submittedJob(), 202);
			}),
		);

		await baseQuery(submitMockJob(), fakeApi(), {});

		expect(contentType).toBe('application/json');
		expect(body).toStrictEqual(MOCK_JOB);
	});

	it('WHEN the request has no body THEN no Content-Type and no credentials are sent', async () => {
		const id = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
		let contentType: string | null = 'unset';
		let credentials: RequestCredentials | null = null;
		server.use(
			http.post(`${API_URL}${API_ROUTES.JOBS.CANCEL(id)}`, ({ request }) => {
				contentType = request.headers.get('Content-Type');
				credentials = request.credentials;
				return ok(job({ id, status: 'CANCELLED' }), 202);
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

describe('baseQuery — query parameters', () => {
	function answerProducts(): string[] {
		const searches: string[] = [];
		server.use(
			http.get(`${API_URL}${API_ROUTES.PRODUCTS.LIST}`, ({ request }) => {
				searches.push(new URL(request.url).search);
				return ok({ items: [], nextCursor: null, total: 0 });
			}),
		);
		return searches;
	}

	it('WHEN a parameter holds an array THEN it is repeated once per value, never joined with commas', async () => {
		const searches = answerProducts();

		await baseQuery(
			{
				url: API_ROUTES.PRODUCTS.LIST,
				params: {
					enrichment: ['READY', 'FAILED'],
					category: ['kitchen'],
					limit: 100,
				},
			},
			fakeApi(),
			{},
		);

		expect(searches).toStrictEqual([
			'?enrichment=READY&enrichment=FAILED&category=kitchen&limit=100',
		]);
	});

	it('WHEN the parameters are single values THEN they are encoded as before, undefined left out', async () => {
		const searches = answerProducts();

		await baseQuery(
			{
				url: API_ROUTES.PRODUCTS.LIST,
				params: { q: 'Mug 50% & more', priceMin: 0, cursor: undefined },
			},
			fakeApi(),
			{},
		);

		expect(searches).toStrictEqual(['?q=Mug+50%25+%26+more&priceMin=0']);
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

	it('WHEN a 429 carries Retry-After THEN retryAfterSeconds holds it, dated by when it came, and it is no cap', async () => {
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

		const sentAt = Date.now();
		const result = await baseQuery(submitMockJob(), fakeApi(), {});

		expect(result.error?.retryAfterSeconds).toBe(42);
		expect(result.error?.receivedAt).toBeGreaterThanOrEqual(sentAt);
		expect(result.error?.receivedAt).toBeLessThanOrEqual(Date.now());
		expect(getRelayError(result.error)).toMatchObject({
			kind: 'api',
			code: 'TOO_MANY_REQUESTS',
			retryAfterSeconds: 42,
			receivedAt: result.error?.receivedAt,
			isCap: false,
			message: RATE_LIMIT_FALLBACK_MESSAGE,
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

		const result = await baseQuery(submitMockJob(), fakeApi(), {});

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

describe('baseQuery — re-auth on 401 UNAUTHORIZED', () => {
	it('WHEN a request meets 401 UNAUTHORIZED THEN one refresh, then one resend with the new Bearer and the same body and Idempotency-Key', async () => {
		const key = 'b2f9c1d4-7e3a-4c5b-9d8e-0f1a2b3c4d5e';
		const sent: Sent[] = [];
		server.use(
			http.post(`${API_URL}${API_ROUTES.JOBS.CREATE}`, async ({ request }) => {
				const authorization = request.headers.get('Authorization');
				sent.push({
					authorization,
					idempotencyKey: request.headers.get('Idempotency-Key'),
					body: await request.json(),
				});
				return authorization === `Bearer ${NEW_TOKEN}`
					? ok(submittedJob({ id: JOB_ID }), 202)
					: unauthorized();
			}),
		);
		const refresh = serveRefresh(() => signedIn(NEW_TOKEN));
		const dispatch = vi.fn();
		setAccessToken(OLD_TOKEN);

		const result = await baseQuery(
			{
				url: API_ROUTES.JOBS.CREATE,
				method: 'POST',
				body: { type: 'MOCK', payload: { durationMs: 100 } },
				headers: { 'Idempotency-Key': key },
			},
			fakeApi(dispatch),
			{},
		);

		expect(result.error).toBeUndefined();
		expect(result.data).toMatchObject({ data: { id: JOB_ID } });
		expect(refresh.count).toBe(1);
		expect(sent).toStrictEqual([
			{
				authorization: `Bearer ${OLD_TOKEN}`,
				idempotencyKey: key,
				body: { type: 'MOCK', payload: { durationMs: 100 } },
			},
			{
				authorization: `Bearer ${NEW_TOKEN}`,
				idempotencyKey: key,
				body: { type: 'MOCK', payload: { durationMs: 100 } },
			},
		]);
		expect(getAccessToken()).toBe(NEW_TOKEN);
		expect(dispatch).not.toHaveBeenCalled();
	});

	it('WHEN two requests meet 401 together THEN one refresh serves both', async () => {
		let rejected = 0;
		const bothRejected = deferred();
		const answer =
			(data: unknown) =>
			({ request }: { request: Request }) => {
				if (request.headers.get('Authorization') === `Bearer ${NEW_TOKEN}`) {
					return ok(data);
				}
				rejected += 1;
				if (rejected === 2) bothRejected.resolve();
				return unauthorized();
			};
		server.use(
			http.get(
				`${API_URL}${API_ROUTES.JOBS.LIST}`,
				answer({ items: [], nextCursor: null }),
			),
			http.get(
				`${API_URL}${API_ROUTES.JOBS.BY_ID(JOB_ID)}`,
				answer(job({ id: JOB_ID })),
			),
		);
		const refresh = serveRefresh(async () => {
			await bothRejected.promise;
			await delay(20);
			return signedIn(NEW_TOKEN);
		});
		setAccessToken(OLD_TOKEN);

		const [list, one] = await Promise.all([
			baseQuery(API_ROUTES.JOBS.LIST, fakeApi(), {}),
			baseQuery(API_ROUTES.JOBS.BY_ID(JOB_ID), fakeApi(), {}),
		]);

		expect(list.error).toBeUndefined();
		expect(one.error).toBeUndefined();
		expect(refresh.count).toBe(1);
		expect(rejected).toBe(2);
	});

	it('WHEN a 401 comes back after another refresh settled THEN it is resent with the current token and nothing is refreshed', async () => {
		const authorizations: (string | null)[] = [];
		server.use(
			http.get(`${API_URL}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
				const authorization = request.headers.get('Authorization');
				authorizations.push(authorization);
				if (authorization === `Bearer ${NEW_TOKEN}`) {
					return ok({ items: [], nextCursor: null });
				}
				setAccessToken(NEW_TOKEN);
				return unauthorized();
			}),
		);
		const refresh = serveRefresh(() => signedIn('never.used.token'));
		setAccessToken(OLD_TOKEN);

		const result = await baseQuery(API_ROUTES.JOBS.LIST, fakeApi(), {});

		expect(result.error).toBeUndefined();
		expect(refresh.count).toBe(0);
		expect(authorizations).toStrictEqual([
			`Bearer ${OLD_TOKEN}`,
			`Bearer ${NEW_TOKEN}`,
		]);
	});

	it("WHEN the re-auth refresh brings another account's token THEN the request isn't resent and fails as aborted, with nothing dispatched", async () => {
		const authorizations = answerRetryAll(OTHER_ACCOUNT_TOKEN);
		const refresh = serveRefresh(() => signedIn(OTHER_ACCOUNT_TOKEN));
		const dispatch = vi.fn();
		setAccessToken(ACCOUNT_TOKEN);

		const result = await baseQuery(retryAll(), fakeApi(dispatch), {});

		expect(refresh.count).toBe(1);
		expect(authorizations).toStrictEqual([`Bearer ${ACCOUNT_TOKEN}`]);
		expect(getRelayError(result.error)).toMatchObject({
			kind: 'aborted',
			code: 'ABORTED',
		});
		expect(getAccessToken()).toBe(OTHER_ACCOUNT_TOKEN);
		expect(dispatch).not.toHaveBeenCalled();
	});

	it("WHEN another account's token arrived while the request was out THEN it isn't resent and nothing is refreshed", async () => {
		const authorizations: (string | null)[] = [];
		server.use(
			http.post(`${API_URL}${API_ROUTES.JOBS.BULK_RETRY}`, ({ request }) => {
				authorizations.push(request.headers.get('Authorization'));
				setAccessToken(OTHER_ACCOUNT_TOKEN);
				return unauthorized();
			}),
		);
		const refresh = serveRefresh(() => signedIn('never.used.token'));
		setAccessToken(ACCOUNT_TOKEN);

		const result = await baseQuery(retryAll(), fakeApi(), {});

		expect(refresh.count).toBe(0);
		expect(authorizations).toStrictEqual([`Bearer ${ACCOUNT_TOKEN}`]);
		expect(getRelayError(result.error).kind).toBe('aborted');
	});

	it('WHEN the re-auth refresh renews the same account THEN the request is resent with the new token', async () => {
		const authorizations = answerRetryAll(ACCOUNT_TOKEN_RENEWED);
		serveRefresh(() => signedIn(ACCOUNT_TOKEN_RENEWED));
		setAccessToken(ACCOUNT_TOKEN);
		const generation = getSessionGeneration();

		const result = await baseQuery(retryAll(), fakeApi(), {});

		expect(result.error).toBeUndefined();
		expect(getSessionGeneration()).toBe(generation);
		expect(authorizations).toStrictEqual([
			`Bearer ${ACCOUNT_TOKEN}`,
			`Bearer ${ACCOUNT_TOKEN_RENEWED}`,
		]);
	});

	it("WHEN a mutation's re-auth refresh brings another account's token THEN nothing is toasted", async () => {
		const toastError = vi.spyOn(toast, 'error').mockReturnValue('toast-id');
		const probeApi = api.injectEndpoints({
			endpoints: (build) => ({
				probeRetryAll: build.mutation<unknown, void>({ query: retryAll }),
			}),
			overrideExisting: true,
		});
		const authorizations = answerRetryAll(OTHER_ACCOUNT_TOKEN);
		serveRefresh(() => signedIn(OTHER_ACCOUNT_TOKEN));
		const store = configureStore({
			reducer: { [api.reducerPath]: api.reducer },
			middleware: (getDefault) =>
				getDefault().concat(api.middleware, fetchErrorToastMiddleware),
		});
		setAccessToken(ACCOUNT_TOKEN);

		const result = await store.dispatch(
			probeApi.endpoints.probeRetryAll.initiate(),
		);
		const error = getRelayError(result.error);
		toastRequestFailure(error, { handledCodes: [], toastNetworkFailure: true });

		expect(authorizations).toHaveLength(1);
		expect(error.kind).toBe('aborted');
		expect(toastError).not.toHaveBeenCalled();
	});

	it('WHEN the resend meets 401 again THEN that error is final: no second refresh, still signed in, no sessionEnded', async () => {
		let calls = 0;
		server.use(
			http.get(`${API_URL}${API_ROUTES.JOBS.LIST}`, () => {
				calls += 1;
				return unauthorized();
			}),
		);
		const refresh = serveRefresh(() => signedIn(NEW_TOKEN));
		const dispatch = vi.fn();
		setAccessToken(OLD_TOKEN);

		const result = await baseQuery(API_ROUTES.JOBS.LIST, fakeApi(dispatch), {});

		expect(calls).toBe(2);
		expect(refresh.count).toBe(1);
		expect(getRelayError(result.error)).toMatchObject({
			kind: 'api',
			status: 401,
			code: 'UNAUTHORIZED',
			requestId: REQUEST_ID,
		});
		expect(getAccessToken()).toBe(NEW_TOKEN);
		expect(dispatch).not.toHaveBeenCalled();
	});

	it.each([
		['401 INVALID_CREDENTIALS', () => fail(401, 'INVALID_CREDENTIALS', 'x')],
		[
			'401 INVALID_REFRESH_TOKEN',
			() => fail(401, 'INVALID_REFRESH_TOKEN', 'x'),
		],
		['403 API_KEY_NOT_ALLOWED', () => fail(403, 'API_KEY_NOT_ALLOWED', 'x')],
		['403 FORBIDDEN', () => fail(403, 'FORBIDDEN', 'Forbidden resource')],
		[
			'a 401 that is not an envelope',
			() => new HttpResponse('Unauthorized', { status: 401 }),
		],
	])(
		'WHEN the answer is %s THEN nothing is refreshed or resent',
		async (_label, answer) => {
			let calls = 0;
			server.use(
				http.get(`${API_URL}${API_ROUTES.JOBS.LIST}`, () => {
					calls += 1;
					return answer();
				}),
			);
			const refresh = serveRefresh(() => signedIn(NEW_TOKEN));
			setAccessToken(OLD_TOKEN);

			const result = await baseQuery(API_ROUTES.JOBS.LIST, fakeApi(), {});

			expect(result.error).toBeDefined();
			expect(calls).toBe(1);
			expect(refresh.count).toBe(0);
			expect(getAccessToken()).toBe(OLD_TOKEN);
		},
	);

	it('WHEN a route that carries no Bearer meets 401 UNAUTHORIZED THEN nothing is refreshed', async () => {
		server.use(
			http.post(`${API_URL}${API_ROUTES.AUTH.REGISTER}`, () => unauthorized()),
		);
		const refresh = serveRefresh(() => signedIn(NEW_TOKEN));
		setAccessToken(OLD_TOKEN);

		const result = await baseQuery(
			{
				url: API_ROUTES.AUTH.REGISTER,
				method: 'POST',
				body: { email: 'a@b.co', password: 'password1' },
			},
			fakeApi(),
			{},
		);

		expect(result.error).toMatchObject({ status: 401 });
		expect(refresh.count).toBe(0);
	});

	it("WHEN the refresh answers 'signed-out' THEN the holder is cleared, sessionEnded('expired') is dispatched and the request fails with its 401", async () => {
		let calls = 0;
		server.use(
			http.get(`${API_URL}${API_ROUTES.JOBS.LIST}`, () => {
				calls += 1;
				return unauthorized();
			}),
		);
		serveRefresh(() => fail(401, 'INVALID_REFRESH_TOKEN', 'Invalid token'));
		const dispatch = vi.fn();
		setAccessToken(OLD_TOKEN);

		const result = await baseQuery(API_ROUTES.JOBS.LIST, fakeApi(dispatch), {});

		expect(calls).toBe(1);
		expect(getAccessToken()).toBeNull();
		expect(dispatch).toHaveBeenCalledTimes(1);
		expect(dispatch).toHaveBeenCalledWith(sessionEnded({ reason: 'expired' }));
		expect(getRelayError(result.error)).toMatchObject({
			status: 401,
			code: 'UNAUTHORIZED',
		});
	});

	it.each([
		['429', () => fail(429, 'TOO_MANY_REQUESTS', 'x', { 'Retry-After': '30' })],
		['503', () => fail(503, 'SERVICE_UNAVAILABLE', 'x')],
		['no answer', () => HttpResponse.error()],
	])(
		"WHEN the refresh gives %s ('unavailable') THEN the request fails as a network error and the user stays signed in",
		async (_label, answer) => {
			let calls = 0;
			server.use(
				http.get(`${API_URL}${API_ROUTES.JOBS.LIST}`, () => {
					calls += 1;
					return unauthorized();
				}),
			);
			serveRefresh(answer);
			const dispatch = vi.fn();
			setAccessToken(OLD_TOKEN);

			const result = await baseQuery(
				API_ROUTES.JOBS.LIST,
				fakeApi(dispatch),
				{},
			);

			expect(calls).toBe(1);
			expect(getRelayError(result.error)).toMatchObject({
				kind: 'network',
				status: null,
				code: 'NETWORK_ERROR',
				message: "Can't reach Relay. Check your connection.",
			});
			expect(getAccessToken()).toBe(OLD_TOKEN);
			expect(dispatch).not.toHaveBeenCalled();
		},
	);

	it("WHEN two 401s come within REFRESH_RETRY_MS of a refresh that answered 'unavailable' THEN one refresh goes out and both requests fail as network errors", async () => {
		let calls = 0;
		server.use(
			http.get(`${API_URL}${API_ROUTES.JOBS.LIST}`, () => {
				calls += 1;
				return unauthorized();
			}),
		);
		const refresh = serveRefresh(() =>
			fail(429, 'TOO_MANY_REQUESTS', 'x', { 'Retry-After': '30' }),
		);
		const dispatch = vi.fn();
		setAccessToken(OLD_TOKEN);

		const first = await baseQuery(API_ROUTES.JOBS.LIST, fakeApi(dispatch), {});
		const second = await baseQuery(API_ROUTES.JOBS.LIST, fakeApi(dispatch), {});

		expect(calls).toBe(2);
		expect(refresh.count).toBe(1);
		for (const result of [first, second]) {
			expect(getRelayError(result.error)).toMatchObject({
				kind: 'network',
				code: 'NETWORK_ERROR',
			});
		}
		expect(getAccessToken()).toBe(OLD_TOKEN);
		expect(dispatch).not.toHaveBeenCalled();
	});

	it("WHEN REFRESH_RETRY_MS has passed since a refresh answered 'unavailable' THEN the next 401 refreshes again and is resent", async () => {
		const now = vi.spyOn(performance, 'now').mockReturnValue(1_000);
		let calls = 0;
		server.use(
			http.get(`${API_URL}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
				calls += 1;
				return request.headers.get('Authorization') === `Bearer ${NEW_TOKEN}`
					? ok({ items: [], nextCursor: null })
					: unauthorized();
			}),
		);
		const refresh = serveRefresh(() =>
			refresh.count === 1
				? fail(503, 'SERVICE_UNAVAILABLE', 'x')
				: signedIn(NEW_TOKEN),
		);
		setAccessToken(OLD_TOKEN);

		await baseQuery(API_ROUTES.JOBS.LIST, fakeApi(), {});
		now.mockReturnValue(1_000 + REFRESH_RETRY_MS);
		const later = await baseQuery(API_ROUTES.JOBS.LIST, fakeApi(), {});

		expect(refresh.count).toBe(2);
		expect(calls).toBe(3);
		expect(later.error).toBeUndefined();
		expect(getAccessToken()).toBe(NEW_TOKEN);
	});

	it('WHEN the holder is empty by the time the 401 arrives THEN the request fails as is', async () => {
		let calls = 0;
		server.use(
			http.get(`${API_URL}${API_ROUTES.JOBS.LIST}`, () => {
				calls += 1;
				clearAccessToken();
				return unauthorized();
			}),
		);
		const refresh = serveRefresh(() => signedIn(NEW_TOKEN));
		const dispatch = vi.fn();
		setAccessToken(OLD_TOKEN);

		const result = await baseQuery(API_ROUTES.JOBS.LIST, fakeApi(dispatch), {});

		expect(result.error).toMatchObject({ status: 401 });
		expect(calls).toBe(1);
		expect(refresh.count).toBe(0);
		expect(dispatch).not.toHaveBeenCalled();
		expect(getAccessToken()).toBeNull();
	});

	it('WHEN a request sent while signed out meets 401 UNAUTHORIZED THEN it fails as is: no refresh, no resend', async () => {
		let calls = 0;
		server.use(
			http.get(`${API_URL}${API_ROUTES.JOBS.LIST}`, () => {
				calls += 1;
				return unauthorized();
			}),
		);
		const refresh = serveRefresh(() => signedIn(NEW_TOKEN));
		const dispatch = vi.fn();

		const result = await baseQuery(API_ROUTES.JOBS.LIST, fakeApi(dispatch), {});

		expect(getRelayError(result.error)).toMatchObject({
			status: 401,
			code: 'UNAUTHORIZED',
		});
		expect(calls).toBe(1);
		expect(refresh.count).toBe(0);
		expect(dispatch).not.toHaveBeenCalled();
		expect(getAccessToken()).toBeNull();
	});

	it('WHEN a refresh is in flight THEN the request waits for it and carries the new token', async () => {
		const gate = deferred();
		const authorizations: (string | null)[] = [];
		server.use(
			http.get(`${API_URL}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
				authorizations.push(request.headers.get('Authorization'));
				return ok({ items: [], nextCursor: null });
			}),
		);
		const refresh = serveRefresh(async () => {
			await gate.promise;
			return signedIn(NEW_TOKEN);
		});
		setAccessToken(OLD_TOKEN);

		const refreshing = refreshSession();
		await vi.waitFor(() => expect(refresh.count).toBe(1));
		const request = baseQuery(API_ROUTES.JOBS.LIST, fakeApi(), {});
		await settle();

		expect(authorizations).toStrictEqual([]);

		gate.resolve();
		await Promise.all([refreshing, request]);
		expect(authorizations).toStrictEqual([`Bearer ${NEW_TOKEN}`]);
	});

	it('WHEN there are no locks and the user signs out during the re-auth refresh THEN the holder stays empty', async () => {
		installLocks(undefined);
		vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		const gate = deferred();
		const order: string[] = [];
		server.use(
			http.get(`${API_URL}${API_ROUTES.JOBS.LIST}`, ({ request }) =>
				request.headers.get('Authorization') === `Bearer ${NEW_TOKEN}`
					? ok({ items: [], nextCursor: null })
					: unauthorized(),
			),
			http.post(`${APP_ORIGIN}${SESSION_ROUTES.LOGOUT}`, () => {
				order.push('logout:sent');
				return new HttpResponse(null, { status: 204 });
			}),
		);
		serveRefresh(async () => {
			order.push('refresh:sent');
			await gate.promise;
			return signedIn(NEW_TOKEN);
		});
		const dispatch = vi.fn();
		setAccessToken(OLD_TOKEN);

		const request = baseQuery(API_ROUTES.JOBS.LIST, fakeApi(dispatch), {});
		await vi.waitFor(() => expect(order).toStrictEqual(['refresh:sent']));
		const signOut = withSessionLock(async () => {
			await fetch(SESSION_ROUTES.LOGOUT, { method: 'POST' });
			clearAccessToken();
		});
		await settle();

		expect(order).toStrictEqual(['refresh:sent']);

		gate.resolve();
		await Promise.all([request, signOut]);
		expect(order).toStrictEqual(['refresh:sent', 'logout:sent']);
		expect(getAccessToken()).toBeNull();
		expect(dispatch).not.toHaveBeenCalled();
	});

	it("WHEN an endpoint's refresh answers 'signed-out' THEN the store receives sessionEnded through the base query", async () => {
		const probeApi = api.injectEndpoints({
			endpoints: (build) => ({
				probeReauth: build.query<unknown, void>({
					query: () => API_ROUTES.JOBS.LIST,
				}),
			}),
			overrideExisting: true,
		});
		server.use(
			http.get(`${API_URL}${API_ROUTES.JOBS.LIST}`, () => unauthorized()),
		);
		serveRefresh(() => fail(401, 'INVALID_REFRESH_TOKEN', 'Invalid token'));
		const endReason = createReducer<string | null>(null, (builder) => {
			builder.addCase(sessionEnded, (_state, action) => action.payload.reason);
		});
		const store = configureStore({
			reducer: { [api.reducerPath]: api.reducer, endReason },
			middleware: (getDefault) => getDefault().concat(api.middleware),
		});
		setAccessToken(OLD_TOKEN);

		const result = await store.dispatch(
			probeApi.endpoints.probeReauth.initiate(),
		);

		expect(getRelayError(result.error).code).toBe('UNAUTHORIZED');
		expect(store.getState().endReason).toBe('expired');
		expect(getAccessToken()).toBeNull();
	});
});
