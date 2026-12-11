import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { withSessionLock } from '@/shared/api';
import { fail, server, sessionUrl, TEST_REQUEST_ID } from '@/shared/api/msw';
import {
	NETWORK_ERROR_MESSAGE,
	REFRESH_CLIENT_TIMEOUT_MS,
	SESSION_ROUTES,
	SIGN_IN_LOCK_WAIT_MS,
} from '@/shared/config';

import { fakeAccessToken, relayUser } from '@/__tests__/fixtures';
import { type FakeLockManager, installFakeLocks } from '@/__tests__/test-utils';

import { requestSignIn, requestSignOut } from './session-route-client';

const LOGIN_URL = `${sessionUrl}${SESSION_ROUTES.LOGIN}`;
const LOGOUT_URL = `${sessionUrl}${SESSION_ROUTES.LOGOUT}`;
const CREDENTIALS = { email: 'seller@example.com', password: 'correct-horse' };

const settle = () => new Promise<void>((done) => setTimeout(done, 20));

type Deferred = { promise: Promise<void>; resolve: () => void };

function deferred(): Deferred {
	let resolve!: () => void;
	const promise = new Promise<void>((done) => {
		resolve = done;
	});
	return { promise, resolve };
}

function countSignIns(): unknown[] {
	const bodies: unknown[] = [];
	server.use(
		http.post(LOGIN_URL, async ({ request }) => {
			bodies.push(await request.json());
			return HttpResponse.json({
				accessToken: fakeAccessToken(),
				user: relayUser(),
			});
		}),
	);
	return bodies;
}

function controlTheDeadline() {
	const deadline = new AbortController();
	const timeout = vi
		.spyOn(AbortSignal, 'timeout')
		.mockReturnValue(deadline.signal);

	return {
		timeout,
		expire: () => deadline.abort(new DOMException('timed out', 'TimeoutError')),
	};
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('requestSignIn', () => {
	it('WHEN the handler answers { accessToken, user } THEN ok with the token and the user as sent, createdAt included', async () => {
		const user = relayUser();
		const accessToken = fakeAccessToken();
		server.use(
			http.post(LOGIN_URL, () => HttpResponse.json({ accessToken, user })),
		);

		await expect(requestSignIn(CREDENTIALS)).resolves.toStrictEqual({
			ok: true,
			data: { accessToken, user },
		});
	});

	it('WHEN signing in THEN it POSTs JSON with only email and password, same origin, no Authorization', async () => {
		let sent: Request | null = null;
		let body: unknown = null;
		server.use(
			http.post(LOGIN_URL, async ({ request }) => {
				sent = request.clone();
				body = await request.json();
				return HttpResponse.json({
					accessToken: fakeAccessToken(),
					user: relayUser(),
				});
			}),
		);

		await requestSignIn({ ...CREDENTIALS, remember: true } as never);

		expect(body).toStrictEqual(CREDENTIALS);
		expect(sent!.method).toBe('POST');
		expect(sent!.headers.get('Content-Type')).toBe('application/json');
		expect(sent!.headers.get('Authorization')).toBeNull();
	});

	it('WHEN the handler answers 401 INVALID_CREDENTIALS THEN the error carries its code, the copy and the requestId', async () => {
		server.use(
			http.post(LOGIN_URL, () =>
				fail(401, 'INVALID_CREDENTIALS', 'Invalid credentials'),
			),
		);

		const result = await requestSignIn(CREDENTIALS);

		expect(result).toMatchObject({
			ok: false,
			error: {
				kind: 'api',
				status: 401,
				code: 'INVALID_CREDENTIALS',
				message: 'Email or password is incorrect.',
				requestId: TEST_REQUEST_ID,
			},
		});
	});

	it('WHEN the handler answers 429 with Retry-After: 7 THEN retryAfterSeconds is 7', async () => {
		server.use(
			http.post(LOGIN_URL, () =>
				fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
					headers: { 'Retry-After': '7' },
				}),
			),
		);

		const result = await requestSignIn(CREDENTIALS);

		expect(result).toMatchObject({
			ok: false,
			error: {
				status: 429,
				code: 'TOO_MANY_REQUESTS',
				retryAfterSeconds: 7,
				isCap: false,
			},
		});
	});

	it('WHEN the handler answers 503 SERVICE_UNAVAILABLE THEN the error reads "Can\'t reach Relay"', async () => {
		server.use(
			http.post(LOGIN_URL, () =>
				fail(503, 'SERVICE_UNAVAILABLE', 'The API did not answer'),
			),
		);

		const result = await requestSignIn(CREDENTIALS);

		expect(result).toMatchObject({
			ok: false,
			error: {
				status: 503,
				code: 'SERVICE_UNAVAILABLE',
				message: NETWORK_ERROR_MESSAGE,
			},
		});
	});

	it('WHEN nothing answers THEN a network error', async () => {
		server.use(http.post(LOGIN_URL, () => HttpResponse.error()));

		const result = await requestSignIn(CREDENTIALS);

		expect(result).toMatchObject({
			ok: false,
			error: { kind: 'network', code: 'NETWORK_ERROR', status: null },
		});
	});

	it('WHEN the handler never answers THEN the client deadline gives a network error', async () => {
		const { timeout, expire } = controlTheDeadline();
		server.use(
			http.post(LOGIN_URL, async () => {
				await delay('infinite');
				return HttpResponse.json({});
			}),
		);

		const pending = requestSignIn(CREDENTIALS);
		await settle();
		expire();

		await expect(pending).resolves.toMatchObject({
			ok: false,
			error: { kind: 'network' },
		});
		expect(timeout).toHaveBeenCalledWith(REFRESH_CLIENT_TIMEOUT_MS);
	});

	it.each([
		['no access token', { user: relayUser() }],
		['no user', { accessToken: fakeAccessToken() }],
		[
			'a user without a role',
			{ accessToken: 'a.b.c', user: { id: 'x', email: 'y' } },
		],
		[
			'a role Relay has no such thing as',
			{ accessToken: 'a.b.c', user: { ...relayUser(), role: 'OWNER' } },
		],
	])(
		'WHEN a 200 body has %s THEN an unknown error, never a session',
		async (_, body) => {
			server.use(http.post(LOGIN_URL, () => HttpResponse.json(body)));

			const result = await requestSignIn(CREDENTIALS);

			expect(result).toMatchObject({
				ok: false,
				error: { kind: 'unknown', status: 200, code: 'UNKNOWN_ERROR' },
			});
		},
	);

	it('WHEN a proxy answers 502 with HTML THEN an unknown error with that status', async () => {
		server.use(
			http.post(
				LOGIN_URL,
				() => new HttpResponse('<html>Bad gateway</html>', { status: 502 }),
			),
		);

		const result = await requestSignIn(CREDENTIALS);

		expect(result).toMatchObject({
			ok: false,
			error: { kind: 'unknown', status: 502, code: 'UNKNOWN_ERROR' },
		});
	});
});

describe('requestSignIn — the session lock', () => {
	it("WHEN another holder has the 'relay-refresh' lock THEN the sign-in waits until it is free, then posts", async () => {
		const locks = installFakeLocks<FakeLockManager>();
		const signIns = countSignIns();
		const held = deferred();
		const otherHolder = withSessionLock(() => held.promise);

		const pending = requestSignIn(CREDENTIALS);
		await settle();
		expect(signIns).toHaveLength(0);

		held.resolve();
		await otherHolder;

		await expect(pending).resolves.toMatchObject({ ok: true });
		expect(signIns).toStrictEqual([CREDENTIALS]);
		expect(locks.requested).toStrictEqual(['relay-refresh', 'relay-refresh']);
	});

	it('WHEN the holder never lets go THEN the sign-in posts without the lock once SIGN_IN_LOCK_WAIT_MS has passed', async () => {
		installFakeLocks<FakeLockManager>();
		void withSessionLock(() => new Promise<void>(() => undefined));
		const wait = new AbortController();
		const timeout = vi
			.spyOn(AbortSignal, 'timeout')
			.mockImplementationOnce(() => wait.signal);
		const signIns = countSignIns();

		const pending = requestSignIn(CREDENTIALS);
		await settle();
		expect(signIns).toHaveLength(0);
		expect(timeout).toHaveBeenNthCalledWith(1, SIGN_IN_LOCK_WAIT_MS);

		wait.abort(new DOMException('timed out', 'TimeoutError'));

		await expect(pending).resolves.toMatchObject({ ok: true });
		expect(signIns).toStrictEqual([CREDENTIALS]);
	});

	it('WHEN the lock manager refuses THEN the sign-in still posts, once', async () => {
		installFakeLocks({
			request: () =>
				Promise.reject(new DOMException('denied', 'SecurityError')),
		} as unknown as LockManager);
		const signIns = countSignIns();

		await expect(requestSignIn(CREDENTIALS)).resolves.toMatchObject({
			ok: true,
		});
		expect(signIns).toStrictEqual([CREDENTIALS]);
	});
});

describe('requestSignOut', () => {
	it('WHEN a token is given THEN it POSTs with Authorization: Bearer <token>, and 204 is ok with that status', async () => {
		const token = fakeAccessToken();
		let authorization: string | null = null;
		server.use(
			http.post(LOGOUT_URL, ({ request }) => {
				authorization = request.headers.get('Authorization');
				return new HttpResponse(null, { status: 204 });
			}),
		);

		await expect(requestSignOut(token)).resolves.toStrictEqual({
			ok: true,
			data: { status: 204 },
		});
		expect(authorization).toBe(`Bearer ${token}`);
	});

	it('WHEN the handler answers 200 { revoked: false } THEN ok with status 200', async () => {
		server.use(
			http.post(LOGOUT_URL, () => HttpResponse.json({ revoked: false })),
		);

		await expect(requestSignOut('a.b.c')).resolves.toStrictEqual({
			ok: true,
			data: { status: 200 },
		});
	});

	it('WHEN no token is held THEN it POSTs without Authorization', async () => {
		let hadAuthorization: boolean | null = null;
		server.use(
			http.post(LOGOUT_URL, ({ request }) => {
				hadAuthorization = request.headers.has('Authorization');
				return new HttpResponse(null, { status: 204 });
			}),
		);

		await expect(requestSignOut(null)).resolves.toMatchObject({ ok: true });
		expect(hadAuthorization).toBe(false);
	});

	it('WHEN the handler refuses with 403 FORBIDDEN THEN an error result, never a throw', async () => {
		server.use(
			http.post(LOGOUT_URL, () => fail(403, 'FORBIDDEN', 'Foreign origin')),
		);

		await expect(requestSignOut('a.b.c')).resolves.toMatchObject({
			ok: false,
			error: { status: 403, code: 'FORBIDDEN' },
		});
	});

	it('WHEN nothing answers THEN a network error, never a throw', async () => {
		server.use(http.post(LOGOUT_URL, () => HttpResponse.error()));

		await expect(requestSignOut('a.b.c')).resolves.toMatchObject({
			ok: false,
			error: { kind: 'network' },
		});
	});

	it('WHEN the handler never answers THEN the deadline outlasts its three 10 s API calls, then a network error', async () => {
		const { timeout, expire } = controlTheDeadline();
		server.use(
			http.post(LOGOUT_URL, async () => {
				await delay('infinite');
				return new HttpResponse(null, { status: 204 });
			}),
		);

		const pending = requestSignOut('a.b.c');
		await settle();
		expire();

		await expect(pending).resolves.toMatchObject({
			ok: false,
			error: { kind: 'network' },
		});
		expect(timeout.mock.calls[0]?.[0]).toBeGreaterThan(3 * 10_000);
	});
});
