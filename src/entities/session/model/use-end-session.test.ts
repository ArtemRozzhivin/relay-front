import { act } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	api,
	clearAccessToken,
	getAccessToken,
	refreshSession,
	sessionEnded,
	type SessionEndReason,
	setAccessToken,
	subscribeAccessToken,
	withSessionLock,
} from '@/shared/api';
import { fail, server, sessionUrl } from '@/shared/api/msw';
import { SESSION_ROUTES, SIGN_OUT_LOCK_WAIT_MS } from '@/shared/config';

import { fakeAccessToken, signedInAnswer, viewer } from '@/__tests__/fixtures';
import {
	type FakeLockManager,
	installFakeLocks,
	removeLocks,
	renderHookWithProviders,
	signedInState,
} from '@/__tests__/test-utils';

import { signedIn } from './session.slice';
import { type EndSessionResult, useEndSession } from './use-end-session';

const LOGOUT_URL = `${sessionUrl}${SESSION_ROUTES.LOGOUT}`;
const REFRESH_URL = `${sessionUrl}${SESSION_ROUTES.REFRESH}`;

const probeApi = api.injectEndpoints({
	endpoints: (build) => ({
		endSessionProbe: build.query<string, void>({
			queryFn: () => ({ data: 'cached for the old session' }),
		}),
	}),
});

type Deferred = { promise: Promise<void>; resolve: () => void };

function deferred(): Deferred {
	let resolve!: () => void;
	const promise = new Promise<void>((done) => {
		resolve = done;
	});
	return { promise, resolve };
}

const settle = () => new Promise<void>((done) => setTimeout(done, 20));

const otherTabs: BroadcastChannel[] = [];

function listenAsAnotherTab(): unknown[] {
	const tab = new BroadcastChannel('relay-auth');
	otherTabs.push(tab);
	const heard: unknown[] = [];
	tab.addEventListener('message', (event) => heard.push(event.data));
	return heard;
}

function countLogouts(
	answer: () => Response | Promise<Response> = () =>
		new HttpResponse(null, { status: 204 }),
) {
	const authorizations: (string | null)[] = [];
	server.use(
		http.post(LOGOUT_URL, ({ request }) => {
			authorizations.push(request.headers.get('Authorization'));
			return answer();
		}),
	);
	return authorizations;
}

function failLocks(): void {
	installFakeLocks({
		request: () => Promise.reject(new DOMException('denied', 'SecurityError')),
	} as unknown as LockManager);
}

async function renderSignedIn() {
	const rendered = renderHookWithProviders(() => useEndSession(), {
		preloadedState: signedInState(),
	});
	const seeded = rendered.store.dispatch(
		probeApi.endpoints.endSessionProbe.initiate(),
	);
	await seeded;
	seeded.unsubscribe();
	expect(Object.keys(rendered.store.getState().api.queries)).toHaveLength(1);
	return rendered;
}

async function endSessionIn(
	result: Awaited<ReturnType<typeof renderSignedIn>>['result'],
): Promise<EndSessionResult> {
	let ended: EndSessionResult | undefined;
	await act(async () => {
		ended = await result.current.endSession();
	});
	return ended!;
}

// The click waits on the lock; the session runtime's reaction to the end lands before the grant.
async function endSessionAfterItEnded(reason: SessionEndReason) {
	installFakeLocks<FakeLockManager>();
	setAccessToken(fakeAccessToken());
	const { result, store } = await renderSignedIn();
	const held = deferred();
	const otherTab = withSessionLock(() => held.promise);

	let ending: Promise<EndSessionResult> | undefined;
	act(() => {
		ending = result.current.endSession();
	});
	await settle();
	act(() => {
		clearAccessToken();
		store.dispatch(sessionEnded({ reason }));
	});
	held.resolve();
	await otherTab;

	let ended: EndSessionResult | undefined;
	await act(async () => {
		ended = await ending;
	});
	return { ended: ended!, store };
}

afterEach(() => {
	for (const tab of otherTabs.splice(0)) tab.close();
	vi.restoreAllMocks();
});

describe('useEndSession', () => {
	it('WHEN the user signs out THEN logout, token cleared, signedOut, API cache reset, signed-out broadcast, in that order', async () => {
		const token = fakeAccessToken();
		setAccessToken(token);
		const events: string[] = [];
		countLogouts(() => {
			events.push('logout');
			return new HttpResponse(null, { status: 204 });
		});
		const { result, store } = await renderSignedIn();
		const unsubscribeToken = subscribeAccessToken((held) => {
			if (held === null) events.push('token cleared');
		});
		const unsubscribeStore = store.subscribe(() => {
			const state = store.getState();
			const once = (event: string) => {
				if (!events.includes(event)) events.push(event);
			};
			if (state.session.status === 'signed-out') once('signed out');
			if (Object.keys(state.api.queries).length === 0) once('api reset');
		});
		const postMessage = BroadcastChannel.prototype.postMessage;
		vi.spyOn(BroadcastChannel.prototype, 'postMessage').mockImplementation(
			function (this: BroadcastChannel, message: unknown) {
				events.push('broadcast');
				postMessage.call(this, message);
			},
		);
		const heard = listenAsAnotherTab();

		const ended = await endSessionIn(result);
		unsubscribeToken();
		unsubscribeStore();

		expect(events).toStrictEqual([
			'logout',
			'token cleared',
			'signed out',
			'api reset',
			'broadcast',
		]);
		expect(ended).toStrictEqual({ cookieCleared: true, revoked: true });
		await vi.waitFor(() =>
			expect(heard).toStrictEqual([{ type: 'signed-out' }]),
		);
	});

	it('WHEN the logout answers 200 { revoked: false } THEN this browser is signed out, the cookie is reported cleared and the other sessions not revoked', async () => {
		setAccessToken(fakeAccessToken());
		countLogouts(() => HttpResponse.json({ revoked: false }));
		const { result, store } = await renderSignedIn();
		const heard = listenAsAnotherTab();

		const ended = await endSessionIn(result);

		expect(ended).toStrictEqual({ cookieCleared: true, revoked: false });
		expect(getAccessToken()).toBeNull();
		expect(store.getState().session.status).toBe('signed-out');
		expect(store.getState().api.queries).toStrictEqual({});
		await vi.waitFor(() =>
			expect(heard).toStrictEqual([{ type: 'signed-out' }]),
		);
	});

	it('WHEN a token is held THEN the logout carries it as a Bearer', async () => {
		const token = fakeAccessToken();
		setAccessToken(token);
		const authorizations = countLogouts();
		const { result } = await renderSignedIn();

		await endSessionIn(result);

		expect(authorizations).toStrictEqual([`Bearer ${token}`]);
	});

	it('WHEN the user signs out THEN the session is signed-out with no endReason, the token gone and the API cache empty', async () => {
		setAccessToken(fakeAccessToken());
		countLogouts();
		const { result, store } = await renderSignedIn();

		await endSessionIn(result);

		expect(getAccessToken()).toBeNull();
		expect(store.getState().session).toMatchObject({
			status: 'signed-out',
			viewer: null,
			endReason: null,
		});
		expect(store.getState().api.queries).toStrictEqual({});
	});

	it.each<[string, () => Response]>([
		['gets no answer', () => HttpResponse.error()],
		['is refused with 403', () => fail(403, 'FORBIDDEN', 'Foreign origin')],
		['fails with 500', () => fail(500, 'INTERNAL_ERROR', 'Boom')],
		[
			'fails with 503',
			() => fail(503, 'SERVICE_UNAVAILABLE', 'Relay is unavailable'),
		],
	])(
		'WHEN the logout call %s THEN this browser is signed out all the same, and neither the cookie nor the revocation is reported done',
		async (_, answer) => {
			setAccessToken(fakeAccessToken());
			countLogouts(answer);
			const { result, store } = await renderSignedIn();
			const heard = listenAsAnotherTab();

			const ended = await endSessionIn(result);

			expect(ended).toStrictEqual({ cookieCleared: false, revoked: false });
			expect(getAccessToken()).toBeNull();
			expect(store.getState().session.status).toBe('signed-out');
			expect(store.getState().api.queries).toStrictEqual({});
			await vi.waitFor(() =>
				expect(heard).toStrictEqual([{ type: 'signed-out' }]),
			);
		},
	);

	it('WHEN the logout never answers THEN the client deadline ends it, the browser is signed out, the cookie is reported not cleared and the lock is free', async () => {
		const deadline = new AbortController();
		vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal);
		setAccessToken(fakeAccessToken());
		countLogouts(async () => {
			await delay('infinite');
			return new HttpResponse(null, { status: 204 });
		});
		const { result, store } = await renderSignedIn();

		let ending: Promise<EndSessionResult> | undefined;
		act(() => {
			ending = result.current.endSession();
		});
		await settle();
		expect(store.getState().session.status).toBe('signed-in');
		deadline.abort(new DOMException('timed out', 'TimeoutError'));
		await act(async () => {
			await expect(ending).resolves.toStrictEqual({
				cookieCleared: false,
				revoked: false,
			});
		});

		expect(store.getState().session.status).toBe('signed-out');
		expect(getAccessToken()).toBeNull();
		await expect(withSessionLock(async () => 'next')).resolves.toBe('next');
	});

	it("WHEN the sign-out runs THEN it holds the 'relay-refresh' lock and waits while another holder has it", async () => {
		const locks = installFakeLocks<FakeLockManager>();
		setAccessToken(fakeAccessToken());
		const authorizations = countLogouts();
		const { result, store } = await renderSignedIn();
		const held = deferred();
		const otherHolder = withSessionLock(() => held.promise);

		let ending: Promise<EndSessionResult> | undefined;
		act(() => {
			ending = result.current.endSession();
		});
		await settle();
		expect(authorizations).toHaveLength(0);
		expect(store.getState().session.status).toBe('signed-in');

		held.resolve();
		await otherHolder;
		await act(async () => {
			await ending;
		});

		expect(locks.requested).toStrictEqual(['relay-refresh', 'relay-refresh']);
		expect(authorizations).toHaveLength(1);
		expect(store.getState().session.status).toBe('signed-out');
	});

	it('WHEN the holder never lets go THEN the sign-out stops waiting after SIGN_OUT_LOCK_WAIT_MS and completes without the lock', async () => {
		installFakeLocks<FakeLockManager>();
		const token = fakeAccessToken();
		setAccessToken(token);
		const authorizations = countLogouts();
		const broadcast = listenAsAnotherTab();
		const { result, store } = await renderSignedIn();
		void withSessionLock(() => new Promise<void>(() => undefined));
		const wait = new AbortController();
		const timeout = vi
			.spyOn(AbortSignal, 'timeout')
			.mockImplementationOnce(() => wait.signal);

		let ending: Promise<EndSessionResult> | undefined;
		act(() => {
			ending = result.current.endSession();
		});
		await settle();
		expect(timeout).toHaveBeenNthCalledWith(1, SIGN_OUT_LOCK_WAIT_MS);
		expect(authorizations).toHaveLength(0);
		expect(store.getState().session.status).toBe('signed-in');

		wait.abort(new DOMException('timed out', 'TimeoutError'));
		let ended: EndSessionResult | undefined;
		await act(async () => {
			ended = await ending;
		});

		expect(ended).toStrictEqual({ cookieCleared: true, revoked: true });
		expect(authorizations).toStrictEqual([`Bearer ${token}`]);
		expect(store.getState().session.status).toBe('signed-out');
		await vi.waitFor(() =>
			expect(broadcast).toStrictEqual([{ type: 'signed-out' }]),
		);
	});

	it('WHEN a refresh is in flight THEN the logout waits for it and carries the refreshed token', async () => {
		setAccessToken(fakeAccessToken({ iat: 1_000 }));
		const refreshed = signedInAnswer();
		server.use(
			http.post(REFRESH_URL, async () => {
				await delay(20);
				return HttpResponse.json(refreshed);
			}),
		);
		const authorizations = countLogouts();
		const { result } = await renderSignedIn();

		const refreshing = refreshSession();
		await endSessionIn(result);

		await expect(refreshing).resolves.toStrictEqual(refreshed);
		expect(authorizations).toStrictEqual([`Bearer ${refreshed.accessToken}`]);
		expect(getAccessToken()).toBeNull();
	});

	it("WHEN another tab's sign-out ended this one while the click waited for the lock THEN nothing is sent, no broadcast, and the sign-out reports done", async () => {
		const authorizations = countLogouts(() =>
			HttpResponse.json({ revoked: false }),
		);
		const broadcast = vi.spyOn(BroadcastChannel.prototype, 'postMessage');

		const { ended, store } = await endSessionAfterItEnded(
			'signed-out-elsewhere',
		);

		expect(authorizations).toHaveLength(0);
		expect(broadcast).not.toHaveBeenCalled();
		expect(ended).toStrictEqual({ cookieCleared: true, revoked: true });
		expect(store.getState().session).toMatchObject({
			status: 'signed-out',
			endReason: 'signed-out-elsewhere',
		});
	});

	it('WHEN another tab ended the session and a sign-in here started a newer one while the click waited for the lock THEN the newer session is kept: nothing is sent, no broadcast, and the sign-out reports done', async () => {
		installFakeLocks<FakeLockManager>();
		setAccessToken(fakeAccessToken({ iat: 1_000 }));
		const authorizations = countLogouts();
		const broadcast = vi.spyOn(BroadcastChannel.prototype, 'postMessage');
		const { result, store } = await renderSignedIn();
		const held = deferred();
		const otherTab = withSessionLock(() => held.promise);

		let ending: Promise<EndSessionResult> | undefined;
		act(() => {
			ending = result.current.endSession();
		});
		await settle();
		const newer = fakeAccessToken({ iat: 2_000 });
		act(() => {
			clearAccessToken();
			store.dispatch(sessionEnded({ reason: 'signed-out-elsewhere' }));
			setAccessToken(newer);
			store.dispatch(signedIn(viewer()));
		});
		held.resolve();
		await otherTab;
		let ended: EndSessionResult | undefined;
		await act(async () => {
			ended = await ending;
		});

		expect(authorizations).toHaveLength(0);
		expect(broadcast).not.toHaveBeenCalled();
		expect(ended).toStrictEqual({ cookieCleared: true, revoked: true });
		expect(getAccessToken()).toBe(newer);
		expect(store.getState().session.status).toBe('signed-in');
	});

	it('WHEN the session expired while the click waited for the lock THEN the logout goes without Authorization and its { revoked: false } is reported', async () => {
		const authorizations = countLogouts(() =>
			HttpResponse.json({ revoked: false }),
		);

		const { ended, store } = await endSessionAfterItEnded('expired');

		expect(authorizations).toStrictEqual([null]);
		expect(ended).toStrictEqual({ cookieCleared: true, revoked: false });
		expect(store.getState().session).toMatchObject({
			status: 'signed-out',
			endReason: null,
		});
	});

	it('WHEN no token is held THEN the logout goes without Authorization, the browser is signed out and the cookie is reported cleared', async () => {
		const authorizations = countLogouts();
		const { result, store } = await renderSignedIn();

		const ended = await endSessionIn(result);

		expect(authorizations).toStrictEqual([null]);
		expect(ended).toStrictEqual({ cookieCleared: true, revoked: true });
		expect(store.getState().session.status).toBe('signed-out');
	});

	it('WHEN navigator.locks is missing THEN the per-tab queue stands in and the browser is signed out', async () => {
		removeLocks();
		vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		setAccessToken(fakeAccessToken());
		const authorizations = countLogouts();
		const { result, store } = await renderSignedIn();

		await endSessionIn(result);

		expect(authorizations).toHaveLength(1);
		expect(store.getState().session.status).toBe('signed-out');
		expect(getAccessToken()).toBeNull();
	});

	it('WHEN the lock manager itself fails THEN the logout is still sent, without the lock, the browser is signed out and the cookie is reported cleared', async () => {
		failLocks();
		const token = fakeAccessToken();
		setAccessToken(token);
		const authorizations = countLogouts();
		const { result, store } = await renderSignedIn();
		const heard = listenAsAnotherTab();

		const ended = await endSessionIn(result);

		expect(authorizations).toStrictEqual([`Bearer ${token}`]);
		expect(ended).toStrictEqual({ cookieCleared: true, revoked: true });
		expect(getAccessToken()).toBeNull();
		expect(store.getState().session.status).toBe('signed-out');
		expect(store.getState().api.queries).toStrictEqual({});
		await vi.waitFor(() =>
			expect(heard).toStrictEqual([{ type: 'signed-out' }]),
		);
	});

	it("WHEN the lock fails after the sign-out ran under it THEN it isn't run again: one logout, one broadcast, and its outcome stands", async () => {
		installFakeLocks({
			request: async (_name: string, callback: () => Promise<unknown>) => {
				await callback();
				throw new DOMException('released', 'AbortError');
			},
		} as unknown as LockManager);
		const token = fakeAccessToken();
		setAccessToken(token);
		const authorizations = countLogouts();
		const broadcast = vi.spyOn(BroadcastChannel.prototype, 'postMessage');
		const { result, store } = await renderSignedIn();

		const ended = await endSessionIn(result);

		expect(authorizations).toStrictEqual([`Bearer ${token}`]);
		expect(broadcast).toHaveBeenCalledTimes(1);
		expect(ended).toStrictEqual({ cookieCleared: true, revoked: true });
		expect(store.getState().session.status).toBe('signed-out');
	});

	it("WHEN the sign-out throws after it started under the lock THEN it isn't run again and endSession rejects with that error", async () => {
		setAccessToken(fakeAccessToken());
		const authorizations = countLogouts();
		const { result, store } = await renderSignedIn();
		let thrown = false;
		const unsubscribe = store.subscribe(() => {
			if (thrown || store.getState().session.status !== 'signed-out') return;
			thrown = true;
			throw new Error('subscriber bug');
		});

		let failure: unknown;
		await act(async () => {
			await result.current.endSession().catch((error: unknown) => {
				failure = error;
			});
		});
		unsubscribe();

		expect(failure).toStrictEqual(new Error('subscriber bug'));
		expect(authorizations).toHaveLength(1);
	});

	it('WHEN the lock manager fails and the logout gets no answer THEN the browser is signed out, and neither the cookie nor the revocation is reported done', async () => {
		failLocks();
		setAccessToken(fakeAccessToken());
		const authorizations = countLogouts(() => HttpResponse.error());
		const { result, store } = await renderSignedIn();

		const ended = await endSessionIn(result);

		expect(authorizations).toHaveLength(1);
		expect(ended).toStrictEqual({ cookieCleared: false, revoked: false });
		expect(getAccessToken()).toBeNull();
		expect(store.getState().session.status).toBe('signed-out');
	});
});
