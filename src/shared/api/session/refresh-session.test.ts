// @vitest-environment node
import { delay, http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { server } from '@/shared/api/msw/server';
import {
	REFRESH_CLIENT_TIMEOUT_MS,
	REFRESH_RETRY_MS,
	SESSION_ROUTES,
} from '@/shared/config';

import {
	clearAccessToken,
	getAccessToken,
	setAccessToken,
	subscribeAccessToken,
} from './access-token';
import {
	refreshSession,
	resetSessionStateForTests,
	waitForRefresh,
} from './refresh-session';
import { withSessionLock } from './session-lock';

const APP_ORIGIN = 'http://localhost:3001';
const REFRESH_URL = `${APP_ORIGIN}${SESSION_ROUTES.REFRESH}`;
const LOGOUT_URL = `${APP_ORIGIN}${SESSION_ROUTES.LOGOUT}`;
const OLD_TOKEN = 'old.access.token';
const NEW_TOKEN = 'new.access.token';
const USER = {
	id: '0f6b9a2e-6c1d-4e8f-9a0b-1c2d3e4f5a6b',
	email: 'seller@example.com',
	role: 'USER',
} as const;

type Deferred = { promise: Promise<void>; resolve: () => void };

function deferred(): Deferred {
	let resolve!: () => void;
	const promise = new Promise<void>((done) => {
		resolve = done;
	});
	return { promise, resolve };
}

const settle = () => new Promise<void>((done) => setTimeout(done, 20));

const signedIn = (accessToken: string) =>
	HttpResponse.json({ accessToken, user: USER });

const failure = (status: number, code: string) =>
	HttpResponse.json(
		{
			success: false,
			error: { code, message: code },
			requestId: crypto.randomUUID(),
		},
		{ status },
	);

function createFakeLocks() {
	const tails = new Map<string, Promise<void>>();
	const requested: string[] = [];

	const request = (name: string, callback: (lock: Lock | null) => unknown) => {
		requested.push(name);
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

	return { requested, manager: { request } as unknown as LockManager };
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

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
	// Node has no page: MSW resolves the refresh's relative URL against location.
	vi.stubGlobal('location', new URL(`${APP_ORIGIN}/jobs`));
	warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
	resetSessionStateForTests();
	clearAccessToken();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('refreshSession — answers', () => {
	beforeEach(() => {
		installLocks(createFakeLocks().manager);
	});

	it('WHEN the handler answers 200 THEN the token is held before the session resolves', async () => {
		let request: Request | undefined;
		server.use(
			http.post(REFRESH_URL, ({ request: sent }) => {
				request = sent;
				return signedIn(NEW_TOKEN);
			}),
		);
		const order: string[] = [];
		const unsubscribe = subscribeAccessToken((token) => {
			order.push(`held ${token}`);
		});

		const result = await refreshSession();
		order.push('resolved');
		unsubscribe();

		expect(result).toStrictEqual({ accessToken: NEW_TOKEN, user: USER });
		expect(getAccessToken()).toBe(NEW_TOKEN);
		expect(order).toStrictEqual([`held ${NEW_TOKEN}`, 'resolved']);
		expect(request?.method).toBe('POST');
		expect(request?.url).toBe(REFRESH_URL);
		expect(request?.credentials).not.toBe('include');
		expect(request?.body).toBeNull();
	});

	it("WHEN the handler answers 401 THEN 'signed-out', and the holder is the caller's to clear", async () => {
		server.use(
			http.post(REFRESH_URL, () => failure(401, 'INVALID_REFRESH_TOKEN')),
		);
		setAccessToken(OLD_TOKEN);

		await expect(refreshSession()).resolves.toBe('signed-out');
		expect(getAccessToken()).toBe(OLD_TOKEN);
	});

	it.each([
		['429', () => failure(429, 'TOO_MANY_REQUESTS')],
		['503', () => failure(503, 'SERVICE_UNAVAILABLE')],
		['500', () => failure(500, 'INTERNAL_ERROR')],
		['403', () => failure(403, 'FORBIDDEN')],
		['no answer', () => HttpResponse.error()],
		['a 200 without a token', () => HttpResponse.json({ user: USER })],
		[
			'a 200 whose user has a role Relay has no such thing as',
			() =>
				HttpResponse.json({
					accessToken: NEW_TOKEN,
					user: { ...USER, role: 'OWNER' },
				}),
		],
		[
			'a 200 that is not JSON',
			() => new HttpResponse('<html>ok</html>', { status: 200 }),
		],
	])(
		"WHEN the handler gives %s THEN 'unavailable' and the token is kept",
		async (_label, answer) => {
			server.use(http.post(REFRESH_URL, answer));
			setAccessToken(OLD_TOKEN);

			await expect(refreshSession()).resolves.toBe('unavailable');
			expect(getAccessToken()).toBe(OLD_TOKEN);
		},
	);

	it("WHEN the handler never answers THEN the client deadline gives 'unavailable' and frees the lock", async () => {
		const deadline = new AbortController();
		const timeout = vi
			.spyOn(AbortSignal, 'timeout')
			.mockReturnValue(deadline.signal);
		server.use(
			http.post(REFRESH_URL, async () => {
				await delay('infinite');
				return signedIn(NEW_TOKEN);
			}),
		);
		setAccessToken(OLD_TOKEN);

		const result = refreshSession();
		await settle();
		deadline.abort(new DOMException('timed out', 'TimeoutError'));

		await expect(result).resolves.toBe('unavailable');
		expect(timeout).toHaveBeenCalledWith(REFRESH_CLIENT_TIMEOUT_MS);
		expect(getAccessToken()).toBe(OLD_TOKEN);
		await expect(withSessionLock(async () => 'next')).resolves.toBe('next');
		timeout.mockRestore();
	});

	it("WHEN the lock manager itself fails THEN 'unavailable', without a request", async () => {
		let calls = 0;
		server.use(
			http.post(REFRESH_URL, () => {
				calls += 1;
				return signedIn(NEW_TOKEN);
			}),
		);
		installLocks({
			request: () =>
				Promise.reject(new DOMException('denied', 'SecurityError')),
		} as unknown as LockManager);

		await expect(refreshSession()).resolves.toBe('unavailable');
		expect(calls).toBe(0);
	});
});

describe('refreshSession — one at a time', () => {
	it('WHEN two callers refresh at once THEN one request goes out and both get its session', async () => {
		installLocks(createFakeLocks().manager);
		let calls = 0;
		server.use(
			http.post(REFRESH_URL, async () => {
				calls += 1;
				await delay(10);
				return signedIn(NEW_TOKEN);
			}),
		);

		const first = refreshSession();
		const second = refreshSession();

		expect(second).toBe(first);
		const [a, b] = await Promise.all([first, second]);
		expect(calls).toBe(1);
		expect(a).toBe(b);
		expect(getAccessToken()).toBe(NEW_TOKEN);
	});

	it('WHEN the last refresh has settled THEN the next call starts a new one', async () => {
		installLocks(createFakeLocks().manager);
		let calls = 0;
		server.use(
			http.post(REFRESH_URL, () => {
				calls += 1;
				return signedIn(`${NEW_TOKEN}.${calls}`);
			}),
		);

		await refreshSession();
		await refreshSession();

		expect(calls).toBe(2);
		expect(getAccessToken()).toBe(`${NEW_TOKEN}.2`);
	});

	it('WHEN two tabs refresh at once THEN the lock runs them one after the other, until each answer arrived', async () => {
		const fake = createFakeLocks();
		installLocks(fake.manager);
		const gates = [deferred(), deferred()];
		let started = 0;
		server.use(
			http.post(REFRESH_URL, async () => {
				const call = started;
				started += 1;
				await gates[call]?.promise;
				return signedIn(`tab-token-${call}`);
			}),
		);
		// resetModules gives each "tab" its own session modules over the one shared lock.
		vi.resetModules();
		const tabA = {
			session: await import('./refresh-session'),
			token: await import('./access-token'),
		};
		vi.resetModules();
		const tabB = {
			session: await import('./refresh-session'),
			token: await import('./access-token'),
		};

		const a = tabA.session.refreshSession();
		const b = tabB.session.refreshSession();
		await vi.waitFor(() => expect(started).toBe(1));
		await settle();

		expect(started).toBe(1);

		gates[0]?.resolve();
		await vi.waitFor(() => expect(started).toBe(2));
		gates[1]?.resolve();

		await expect(a).resolves.toMatchObject({ accessToken: 'tab-token-0' });
		await expect(b).resolves.toMatchObject({ accessToken: 'tab-token-1' });
		expect(fake.requested).toStrictEqual(['relay-refresh', 'relay-refresh']);
		expect(tabA.token.getAccessToken()).toBe('tab-token-0');
		expect(tabB.token.getAccessToken()).toBe('tab-token-1');
	});

	it('WHEN a refresh is in flight THEN withSessionLock waits until its answer arrived', async () => {
		installLocks(createFakeLocks().manager);
		const gate = deferred();
		server.use(
			http.post(REFRESH_URL, async () => {
				await gate.promise;
				return signedIn(NEW_TOKEN);
			}),
		);
		let tokenSeenUnderLock: string | null | undefined;

		const refresh = refreshSession();
		const locked = withSessionLock(async () => {
			tokenSeenUnderLock = getAccessToken();
		});
		await settle();

		expect(tokenSeenUnderLock).toBeUndefined();

		gate.resolve();
		await Promise.all([refresh, locked]);
		expect(tokenSeenUnderLock).toBe(NEW_TOKEN);
	});

	it('WHEN waitForRefresh is called THEN it resolves after the in-flight refresh, or at once with none', async () => {
		installLocks(createFakeLocks().manager);
		const gate = deferred();
		server.use(
			http.post(REFRESH_URL, async () => {
				await gate.promise;
				return signedIn(NEW_TOKEN);
			}),
		);

		await expect(waitForRefresh()).resolves.toBeUndefined();

		void refreshSession();
		let waited = false;
		const waiting = waitForRefresh().then(() => {
			waited = true;
		});
		await settle();

		expect(waited).toBe(false);

		gate.resolve();
		await waiting;
		expect(getAccessToken()).toBe(NEW_TOKEN);
	});
});

describe('refreshSession — back-off after unavailable', () => {
	beforeEach(() => {
		installLocks(createFakeLocks().manager);
	});

	function serveUnavailableThenSession() {
		const calls = { count: 0 };
		server.use(
			http.post(REFRESH_URL, () => {
				calls.count += 1;
				return calls.count === 1
					? failure(503, 'SERVICE_UNAVAILABLE')
					: signedIn(NEW_TOKEN);
			}),
		);
		return calls;
	}

	it("WHEN the last refresh answered 'unavailable' THEN a back-off refresh within REFRESH_RETRY_MS resolves 'unavailable' with no request", async () => {
		const now = vi.spyOn(performance, 'now').mockReturnValue(1_000);
		const calls = serveUnavailableThenSession();

		await expect(refreshSession()).resolves.toBe('unavailable');
		now.mockReturnValue(1_000 + REFRESH_RETRY_MS - 1);

		await expect(refreshSession({ backOff: true })).resolves.toBe(
			'unavailable',
		);
		expect(calls.count).toBe(1);
	});

	it("WHEN the last refresh answered 'unavailable' THEN a refresh without back-off (timer, Retry, socket) still goes at once", async () => {
		const calls = serveUnavailableThenSession();

		await refreshSession();

		await expect(refreshSession()).resolves.toMatchObject({
			accessToken: NEW_TOKEN,
		});
		expect(calls.count).toBe(2);
	});

	it('WHEN REFRESH_RETRY_MS has passed THEN a back-off refresh goes', async () => {
		const now = vi.spyOn(performance, 'now').mockReturnValue(1_000);
		const calls = serveUnavailableThenSession();

		await refreshSession();
		now.mockReturnValue(1_000 + REFRESH_RETRY_MS);

		await expect(refreshSession({ backOff: true })).resolves.toMatchObject({
			accessToken: NEW_TOKEN,
		});
		expect(calls.count).toBe(2);
	});

	it('WHEN a later refresh answered THEN back-off no longer holds the next one back', async () => {
		const calls = serveUnavailableThenSession();

		await refreshSession();
		await refreshSession();
		await refreshSession({ backOff: true });

		expect(calls.count).toBe(3);
	});
});

describe('refreshSession — without navigator.locks (L9)', () => {
	beforeEach(() => {
		installLocks(undefined);
	});

	it('WHEN there is no lock manager THEN refreshes still work and the tab warns once', async () => {
		let calls = 0;
		server.use(
			http.post(REFRESH_URL, () => {
				calls += 1;
				return signedIn(NEW_TOKEN);
			}),
		);

		const [a, b] = await Promise.all([refreshSession(), refreshSession()]);
		await refreshSession();

		expect(a).toBe(b);
		expect(calls).toBe(2);
		expect(getAccessToken()).toBe(NEW_TOKEN);
		expect(warn).toHaveBeenCalledTimes(1);
	});

	it('WHEN the user signs out during an in-flight refresh THEN the holder stays empty', async () => {
		const gate = deferred();
		const order: string[] = [];
		server.use(
			http.post(REFRESH_URL, async () => {
				order.push('refresh:sent');
				await gate.promise;
				return signedIn(NEW_TOKEN);
			}),
			http.post(LOGOUT_URL, () => {
				order.push('logout:sent');
				return new HttpResponse(null, { status: 204 });
			}),
		);
		setAccessToken(OLD_TOKEN);

		const refresh = refreshSession();
		await vi.waitFor(() => expect(order).toStrictEqual(['refresh:sent']));
		const signOut = withSessionLock(async () => {
			await fetch(SESSION_ROUTES.LOGOUT, { method: 'POST' });
			clearAccessToken();
		});
		await settle();

		expect(order).toStrictEqual(['refresh:sent']);

		gate.resolve();
		await Promise.all([refresh, signOut]);
		expect(order).toStrictEqual(['refresh:sent', 'logout:sent']);
		expect(getAccessToken()).toBeNull();
	});

	it('WHEN a refresh is asked for while a withSessionLock callback runs THEN it starts after the callback', async () => {
		const gate = deferred();
		let cookieCleared = false;
		let calls = 0;
		server.use(
			http.post(REFRESH_URL, () => {
				calls += 1;
				return cookieCleared
					? failure(401, 'INVALID_REFRESH_TOKEN')
					: signedIn(NEW_TOKEN);
			}),
		);
		setAccessToken(OLD_TOKEN);

		const signOut = withSessionLock(async () => {
			await gate.promise;
			cookieCleared = true;
			clearAccessToken();
		});
		const refresh = refreshSession();
		await settle();

		expect(calls).toBe(0);

		gate.resolve();
		await expect(refresh).resolves.toBe('signed-out');
		await signOut;
		expect(calls).toBe(1);
		expect(getAccessToken()).toBeNull();
	});

	it('WHEN the state is reset THEN a hung refresh is forgotten and the next call starts afresh', async () => {
		const gates = [deferred(), deferred(), deferred()];
		let calls = 0;
		server.use(
			http.post(REFRESH_URL, async () => {
				const call = calls;
				calls += 1;
				await gates[call]?.promise;
				return signedIn(`${NEW_TOKEN}.${call}`);
			}),
		);

		const hung = refreshSession();
		await vi.waitFor(() => expect(calls).toBe(1));

		resetSessionStateForTests();
		const fresh = refreshSession();

		expect(fresh).not.toBe(hung);
		await vi.waitFor(() => expect(calls).toBe(2));
		gates[1]?.resolve();
		await expect(fresh).resolves.toMatchObject({
			accessToken: `${NEW_TOKEN}.1`,
		});
		expect(warn).toHaveBeenCalledTimes(2);

		const third = refreshSession();
		gates[0]?.resolve();
		await hung;
		expect(refreshSession()).toBe(third);
		gates[2]?.resolve();
		await third;
	});
});
