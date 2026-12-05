// @vitest-environment node
// Under jsdom every fetchBaseQuery request fails ("Expected signal … to be an
// instance of AbortSignal", spike F0.5) until F1.9 bridges the two; Node's own
// fetch, Request and AbortSignal run the real base query here. Node has no
// page, so `location` is stubbed with the app's origin: MSW resolves the
// refresh's relative `/api/session/refresh` against it, as a browser would.
// Node 24+ has a real `navigator.locks`; each test installs its own fake (or
// none, for the L9 case).
import { configureStore, createReducer } from '@reduxjs/toolkit';
import type { BaseQueryApi } from '@reduxjs/toolkit/query';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { server } from '@/shared/api/msw/server';
import {
	API_ROUTES,
	getPublicApiBaseUrl,
	SESSION_ROUTES,
} from '@/shared/config';

import { api } from './api';
import { getRelayError } from './api-error';
import { baseQuery } from './base-query';
import {
	clearAccessToken,
	getAccessToken,
	refreshSession,
	resetSessionStateForTests,
	sessionEnded,
	setAccessToken,
	withSessionLock,
} from './session';

const API_URL = getPublicApiBaseUrl();
const APP_ORIGIN = 'http://localhost:3001';
const REFRESH_URL = `${APP_ORIGIN}${SESSION_ROUTES.REFRESH}`;
const REQUEST_ID = '3d9a51e2-8b1c-4c6f-9f0e-1a2b3c4d5e6f';
const HEADER_REQUEST_ID = 'b7e2c1d0-0a9f-4e8d-8c7b-6a5f4e3d2c1b';
const TOKEN = 'header.payload.signature';
const OLD_TOKEN = 'old.access.token';
const NEW_TOKEN = 'new.access.token';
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

const unauthorized = () => fail(401, 'UNAUTHORIZED', 'Unauthorized');

const signedIn = (accessToken: string) =>
	HttpResponse.json({ accessToken, user: USER });

type Deferred = { promise: Promise<void>; resolve: () => void };

function deferred(): Deferred {
	let resolve!: () => void;
	const promise = new Promise<void>((done) => {
		resolve = done;
	});
	return { promise, resolve };
}

const settle = () => new Promise<void>((done) => setTimeout(done, 20));

// A FIFO, exclusive lock per name, as the Web Locks API grants one.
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

// Counts the refresh handler's calls; answers each with `answer`.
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
					? HttpResponse.json(
							{ success: true, data: { id: JOB_ID }, requestId: REQUEST_ID },
							{ status: 202 },
						)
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
		const answer = ({ request }: { request: Request }) => {
			if (request.headers.get('Authorization') === `Bearer ${NEW_TOKEN}`) {
				return ok({ items: [], nextCursor: null });
			}
			rejected += 1;
			if (rejected === 2) bothRejected.resolve();
			return unauthorized();
		};
		server.use(
			http.get(`${API_URL}${API_ROUTES.JOBS.LIST}`, answer),
			http.get(`${API_URL}${API_ROUTES.JOBS.BY_ID(JOB_ID)}`, answer),
		);
		const refresh = serveRefresh(async () => {
			await bothRejected.promise;
			await delay(20);
			return signedIn(NEW_TOKEN);
		});
		setAccessToken(OLD_TOKEN);

		const [list, job] = await Promise.all([
			baseQuery(API_ROUTES.JOBS.LIST, fakeApi(), {}),
			baseQuery(API_ROUTES.JOBS.BY_ID(JOB_ID), fakeApi(), {}),
		]);

		expect(list.error).toBeUndefined();
		expect(job.error).toBeUndefined();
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
				// Another caller's refresh settled while this request was out.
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

	it('WHEN the holder is empty by the time the 401 arrives THEN the request fails as is', async () => {
		let calls = 0;
		server.use(
			http.get(`${API_URL}${API_ROUTES.JOBS.LIST}`, () => {
				calls += 1;
				// The session ended while this request was out.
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
