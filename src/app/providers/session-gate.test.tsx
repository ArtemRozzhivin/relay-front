import { renderToString } from 'react-dom/server';
import { Provider } from 'react-redux';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type AppStore, makeStore } from '@/app/store';

import { signedIn, useStartupSettled } from '@/entities/session';

import {
	api,
	getAccessToken,
	sessionEnded,
	setAccessToken,
	subscribeAccessToken,
} from '@/shared/api';
import { fail, server, sessionUrl } from '@/shared/api/msw';
import {
	NETWORK_ERROR_MESSAGE,
	PROACTIVE_REFRESH_LEAD_MS,
	REFRESH_RETRY_MS,
	SESSION_ROUTES,
} from '@/shared/config';

import { deferred } from '@/__tests__/async';
import {
	adminViewer,
	fakeAccessToken,
	type FakeTokenClaims,
	viewer,
} from '@/__tests__/fixtures';
import { type Answer, inSequence } from '@/__tests__/sequence';
import { renderWithProviders } from '@/__tests__/test-utils';

import { resetStartupRefreshForTests } from './session/startup-refresh';
import { SessionGate } from './session-gate';

const REFRESH_URL = `${sessionUrl}${SESSION_ROUTES.REFRESH}`;
const LIFETIME_MS = 900_000;
const PROACTIVE_DELAY_MS = LIFETIME_MS - PROACTIVE_REFRESH_LEAD_MS;
const TWENTY_MINUTES_MS = 20 * 60_000;

const probeApi = api.injectEndpoints({
	endpoints: (build) => ({
		sessionGateProbe: build.query<string, void>({
			queryFn: () => ({ data: 'cached for this session' }),
		}),
	}),
});

function answerRefreshes(...answers: Answer[]): number[] {
	const requestedAt: number[] = [];
	const next = inSequence(answers);
	server.use(
		http.post(REFRESH_URL, () => {
			requestedAt.push(Date.now());
			return next()();
		}),
	);
	return requestedAt;
}

function session(
	claims: Partial<FakeTokenClaims> = {},
	apiClockBehindBrowserMs = 0,
): Answer {
	return () => {
		const iat = Math.floor((Date.now() - apiClockBehindBrowserMs) / 1000);
		const accessToken = fakeAccessToken({ iat, ...claims });
		const { id, email, role } = viewer({
			...(claims.sub && { id: claims.sub }),
			...(claims.email && { email: claims.email }),
			...(claims.role && { role: claims.role }),
		});
		return HttpResponse.json({ accessToken, user: { id, email, role } });
	};
}

const signedOutAnswer: Answer = () =>
	fail(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid');

const unavailableAnswer: Answer = () =>
	fail(503, 'SERVICE_UNAVAILABLE', 'Relay is unavailable');

function renderGate(options: Parameters<typeof renderWithProviders>[1] = {}) {
	return renderWithProviders(
		<SessionGate>
			<p>Overview</p>
		</SessionGate>,
		options,
	);
}

function StartupProbe() {
	return <p>{`Start-up answered: ${useStartupSettled() ? 'yes' : 'no'}`}</p>;
}

function renderPassThrough(
	options: Parameters<typeof renderWithProviders>[1] = {},
) {
	return renderWithProviders(
		<SessionGate passThrough>
			<p>Sign in</p>
			<StartupProbe />
		</SessionGate>,
		options,
	);
}

async function seedApiCache(store: AppStore): Promise<void> {
	const seeded = store.dispatch(probeApi.endpoints.sessionGateProbe.initiate());
	await seeded;
	seeded.unsubscribe();
	expect(Object.keys(store.getState().api.queries)).toHaveLength(1);
}

function recordTokenReceipts(): number[] {
	const receivedAt: number[] = [];
	const unsubscribe = subscribeAccessToken((token) => {
		if (token !== null) receivedAt.push(Date.now());
	});
	cleanups.push(unsubscribe);
	return receivedAt;
}

const cleanups: (() => void)[] = [];

// Long enough for a refresh queued behind the lock, or a channel message, to land.
async function quietPeriod(): Promise<void> {
	await act(async () => {
		await new Promise((done) => setTimeout(done, 50));
	});
}

beforeEach(() => {
	resetStartupRefreshForTests();
});

afterEach(() => {
	for (const cleanup of cleanups.splice(0)) cleanup();
	resetStartupRefreshForTests();
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('SessionGate at start-up', () => {
	it('WHEN the start-up refresh is pending THEN a full-page loader shows instead of the page', async () => {
		const answered = deferred();
		const requests = answerRefreshes(async () => {
			await answered.promise;
			return session()();
		});

		renderGate();

		expect(screen.getByRole('status')).toHaveTextContent('Loading...');
		expect(screen.queryByText('Overview')).not.toBeInTheDocument();
		await waitFor(() => expect(requests).toHaveLength(1));
		expect(screen.queryByText('Overview')).not.toBeInTheDocument();

		answered.resolve();

		expect(await screen.findByText('Overview')).toBeVisible();
		expect(screen.queryByRole('status')).not.toBeInTheDocument();
	});

	it('WHEN the start-up refresh answers a session THEN the page renders, signed in as the user the token names', async () => {
		answerRefreshes(session({ role: 'ADMIN' }));

		const { store } = renderGate();

		expect(await screen.findByText('Overview')).toBeVisible();
		const { id, email } = viewer();
		expect(store.getState().session).toMatchObject({
			status: 'signed-in',
			viewer: { id, email, role: 'ADMIN' },
			endReason: null,
		});
		expect(getAccessToken()).not.toBeNull();
	});

	it('WHEN the start-up refresh answers 401 THEN the page renders signed out, with no session-ended reason', async () => {
		answerRefreshes(signedOutAnswer);

		const { store } = renderGate();

		expect(await screen.findByText('Overview')).toBeVisible();
		expect(store.getState().session).toMatchObject({
			status: 'signed-out',
			viewer: null,
			endReason: null,
		});
		expect(getAccessToken()).toBeNull();
	});

	it("WHEN the start-up refresh answers 503 THEN a full page says Can't reach Relay with Retry, never the page or the sign-in", async () => {
		answerRefreshes(unavailableAnswer);

		const { store } = renderGate();

		expect(await screen.findByRole('alert')).toHaveTextContent(
			NETWORK_ERROR_MESSAGE,
		);
		expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
		expect(screen.queryByText('Overview')).not.toBeInTheDocument();
		expect(store.getState().session.status).toBe('unavailable');
	});

	it('WHEN Retry is clicked THEN the refresh is called again, and a session opens the page', async () => {
		const user = userEvent.setup();
		const requests = answerRefreshes(unavailableAnswer, session());
		const { store } = renderGate();
		await screen.findByRole('button', { name: 'Retry' });

		await user.click(screen.getByRole('button', { name: 'Retry' }));

		expect(await screen.findByText('Overview')).toBeVisible();
		expect(requests).toHaveLength(2);
		expect(store.getState().session.status).toBe('signed-in');
	});

	it("WHEN Retry gets 503 again THEN Can't reach Relay shows again with Retry", async () => {
		const user = userEvent.setup();
		const requests = answerRefreshes(unavailableAnswer);
		renderGate();
		await screen.findByRole('button', { name: 'Retry' });

		await user.click(screen.getByRole('button', { name: 'Retry' }));

		await waitFor(() => expect(requests).toHaveLength(2));
		expect(await screen.findByRole('alert')).toHaveTextContent(
			NETWORK_ERROR_MESSAGE,
		);
		expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
		expect(screen.queryByText('Overview')).not.toBeInTheDocument();
	});

	it('WHEN Retry gets 401 THEN the page renders signed out', async () => {
		const user = userEvent.setup();
		answerRefreshes(unavailableAnswer, signedOutAnswer);
		const { store } = renderGate();
		await screen.findByRole('button', { name: 'Retry' });

		await user.click(screen.getByRole('button', { name: 'Retry' }));

		expect(await screen.findByText('Overview')).toBeVisible();
		expect(store.getState().session).toMatchObject({
			status: 'signed-out',
			endReason: null,
		});
	});

	it('WHEN Strict Mode mounts the gate twice THEN one refresh request', async () => {
		const requests = answerRefreshes(session());

		// At the root: React 19 runs effects twice only when StrictMode wraps the whole tree.
		renderGate({ reactStrictMode: true });

		expect(await screen.findByText('Overview')).toBeVisible();
		await quietPeriod();
		expect(requests).toHaveLength(1);
	});

	it('WHEN a second gate mounts after the first settled THEN it sends no refresh and opens on the same session', async () => {
		const requests = answerRefreshes(session());
		const first = renderGate();
		await screen.findByText('Overview');
		first.unmount();

		const { store } = renderGate();

		expect(await screen.findByText('Overview')).toBeVisible();
		await quietPeriod();
		expect(requests).toHaveLength(1);
		expect(store.getState().session.status).toBe('signed-in');
	});

	it('WHEN it renders on the server THEN the HTML holds the loader only, and no refresh is sent', async () => {
		const requests = answerRefreshes(session());

		const html = renderToString(
			<Provider store={makeStore()}>
				<SessionGate>
					<p>Overview</p>
				</SessionGate>
			</Provider>,
		);

		expect(html).toContain('Loading');
		expect(html).not.toContain('Overview');
		await quietPeriod();
		expect(requests).toHaveLength(0);
	});
});

describe('SessionGate passing a page through', () => {
	it('WHEN the start-up refresh is pending THEN the page renders at once, told the answer is not in, and told once it is', async () => {
		const answered = deferred();
		const requests = answerRefreshes(async () => {
			await answered.promise;
			return signedOutAnswer();
		});

		const { store } = renderPassThrough();

		expect(screen.getByText('Sign in')).toBeVisible();
		expect(screen.getByText('Start-up answered: no')).toBeVisible();
		expect(screen.queryByRole('status')).not.toBeInTheDocument();
		await waitFor(() => expect(requests).toHaveLength(1));

		answered.resolve();

		expect(await screen.findByText('Start-up answered: yes')).toBeVisible();
		expect(store.getState().session.status).toBe('signed-out');
	});

	it("WHEN the start-up refresh answers 503 THEN the full Can't reach Relay page replaces the page", async () => {
		answerRefreshes(unavailableAnswer);

		renderPassThrough();

		expect(await screen.findByRole('alert')).toHaveTextContent(
			NETWORK_ERROR_MESSAGE,
		);
		expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
		expect(screen.queryByText('Sign in')).not.toBeInTheDocument();
	});

	it('WHEN Retry is clicked THEN the page comes back, told the answer is not in until the new one is', async () => {
		const user = userEvent.setup();
		const answered = deferred();
		answerRefreshes(unavailableAnswer, async () => {
			await answered.promise;
			return signedOutAnswer();
		});
		const { store } = renderPassThrough();
		await screen.findByRole('button', { name: 'Retry' });

		await user.click(screen.getByRole('button', { name: 'Retry' }));

		expect(await screen.findByText('Sign in')).toBeVisible();
		expect(screen.getByText('Start-up answered: no')).toBeVisible();

		answered.resolve();

		expect(await screen.findByText('Start-up answered: yes')).toBeVisible();
		expect(store.getState().session.status).toBe('signed-out');
	});

	it('WHEN it renders on the server THEN the HTML holds the page, told the answer is not in, and no refresh is sent', async () => {
		const requests = answerRefreshes(session());

		const html = renderToString(
			<Provider store={makeStore()}>
				<SessionGate passThrough>
					<p>Sign in</p>
					<StartupProbe />
				</SessionGate>
			</Provider>,
		);

		expect(html).toContain('Sign in');
		expect(html).toContain('Start-up answered: no');
		expect(html).not.toContain('Loading');
		await quietPeriod();
		expect(requests).toHaveLength(0);
	});

	it('WHEN the gate holds a page instead THEN the page, once shown, is told the answer is in', async () => {
		answerRefreshes(session());

		renderWithProviders(
			<SessionGate>
				<StartupProbe />
			</SessionGate>,
			{ startupSettled: false },
		);

		expect(await screen.findByText('Start-up answered: yes')).toBeVisible();
	});
});

describe('SessionGate while signed in', () => {
	it('WHEN another tab broadcasts signed-out THEN the token is dropped, the session ends as signed-out-elsewhere and the API cache is reset', async () => {
		answerRefreshes(session());
		const { store } = renderGate();
		await screen.findByText('Overview');
		await seedApiCache(store);
		const otherTab = new BroadcastChannel('relay-auth');
		cleanups.push(() => otherTab.close());

		otherTab.postMessage({ type: 'signed-out' });

		await waitFor(() =>
			expect(store.getState().session.status).toBe('signed-out'),
		);
		expect(store.getState().session.endReason).toBe('signed-out-elsewhere');
		expect(getAccessToken()).toBeNull();
		expect(store.getState().api.queries).toStrictEqual({});
	});

	it('WHEN another tab posts anything but signed-out THEN this tab stays signed in', async () => {
		answerRefreshes(session());
		const { store } = renderGate();
		await screen.findByText('Overview');
		const otherTab = new BroadcastChannel('relay-auth');
		cleanups.push(() => otherTab.close());

		otherTab.postMessage({ type: 'token', accessToken: fakeAccessToken() });
		await quietPeriod();

		expect(store.getState().session.status).toBe('signed-in');
		expect(getAccessToken()).not.toBeNull();
	});

	it('WHEN a request ends the session (sessionEnded) THEN the token is dropped and the API cache is reset', async () => {
		answerRefreshes(session());
		const { store } = renderGate();
		await screen.findByText('Overview');
		await seedApiCache(store);

		act(() => {
			store.dispatch(sessionEnded({ reason: 'expired' }));
		});

		expect(store.getState().session).toMatchObject({
			status: 'signed-out',
			endReason: 'expired',
		});
		expect(getAccessToken()).toBeNull();
		expect(store.getState().api.queries).toStrictEqual({});
	});

	it("WHEN another caller's refresh brings a token with a new role THEN the viewer's role follows and createdAt is kept", async () => {
		answerRefreshes(session());
		const createdAt = '2026-11-01T09:00:00.000Z';
		const { store } = renderGate();
		await screen.findByText('Overview');
		act(() => {
			store.dispatch(signedIn({ ...viewer(), createdAt }));
		});
		await seedApiCache(store);

		act(() => {
			setAccessToken(
				fakeAccessToken({
					role: 'ADMIN',
					iat: Math.floor(Date.now() / 1000) + 1,
				}),
			);
		});

		expect(store.getState().session.viewer).toStrictEqual({
			...viewer(),
			role: 'ADMIN',
			createdAt,
		});
		expect(Object.keys(store.getState().api.queries)).toHaveLength(1);
	});

	it('WHEN a token for another user arrives THEN the API cache is reset and the viewer replaced', async () => {
		answerRefreshes(session());
		const { store } = renderGate();
		await screen.findByText('Overview');
		await seedApiCache(store);
		const other = adminViewer({ id: '0d9f3c1e-6b7a-4c58-9e2f-1a3b5c7d9e0f' });

		act(() => {
			setAccessToken(
				fakeAccessToken({
					sub: other.id,
					email: other.email,
					role: other.role,
				}),
			);
		});

		expect(store.getState().session.viewer).toStrictEqual(other);
		expect(store.getState().api.queries).toStrictEqual({});
	});

	it("WHEN a token arrives whose user can't be read THEN the API cache is reset all the same", async () => {
		answerRefreshes(session());
		const { store } = renderGate();
		await screen.findByText('Overview');
		await seedApiCache(store);

		act(() => {
			setAccessToken('not-a-jwt');
		});

		expect(store.getState().api.queries).toStrictEqual({});
	});

	it("WHEN a token whose user can't be read is followed by one for the viewer shown THEN the API cache is reset again, and a later token for that viewer keeps it", async () => {
		answerRefreshes(session());
		const { store } = renderGate();
		await screen.findByText('Overview');
		const shown = store.getState().session.viewer;
		const later = (seconds: number) =>
			fakeAccessToken({ iat: Math.floor(Date.now() / 1000) + seconds });

		act(() => {
			setAccessToken('not-a-jwt');
		});
		await seedApiCache(store);
		act(() => {
			setAccessToken(later(1));
		});

		expect(store.getState().session.viewer).toStrictEqual(shown);
		expect(store.getState().api.queries).toStrictEqual({});

		await seedApiCache(store);
		act(() => {
			setAccessToken(later(2));
		});

		expect(Object.keys(store.getState().api.queries)).toHaveLength(1);
	});
});

describe('SessionGate on a page restored from the back/forward cache', () => {
	function restorePage(persisted = true): void {
		act(() => {
			window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted }));
		});
	}

	it('WHEN a signed-in page is restored THEN it refreshes at once, and a live cookie keeps the session', async () => {
		const requests = answerRefreshes(session());
		const { store } = renderGate();
		await screen.findByText('Overview');

		restorePage();

		await waitFor(() => expect(requests).toHaveLength(2));
		await quietPeriod();
		expect(store.getState().session.status).toBe('signed-in');
		expect(getAccessToken()).not.toBeNull();
	});

	it("WHEN the restored page's refresh answers 401 THEN the session ends as expired, the token is dropped and the API cache is reset", async () => {
		answerRefreshes(session(), signedOutAnswer);
		const { store } = renderGate();
		await screen.findByText('Overview');
		await seedApiCache(store);

		restorePage();

		await waitFor(() =>
			expect(store.getState().session.status).toBe('signed-out'),
		);
		expect(store.getState().session.endReason).toBe('expired');
		expect(getAccessToken()).toBeNull();
		expect(store.getState().api.queries).toStrictEqual({});
	});

	it('WHEN a page shows without coming from the back/forward cache THEN nothing is sent', async () => {
		const requests = answerRefreshes(session());
		renderGate();
		await screen.findByText('Overview');

		restorePage(false);
		await quietPeriod();

		expect(requests).toHaveLength(1);
	});

	it('WHEN a signed-out page is restored THEN nothing is sent', async () => {
		const requests = answerRefreshes(signedOutAnswer);
		const { store } = renderGate();
		await screen.findByText('Overview');
		expect(store.getState().session.status).toBe('signed-out');

		restorePage();
		await quietPeriod();

		expect(requests).toHaveLength(1);
	});

	it('WHEN the gate has unmounted THEN a restored page sends nothing', async () => {
		const requests = answerRefreshes(session());
		const { store, unmount } = renderGate();
		await screen.findByText('Overview');
		unmount();

		restorePage();
		await quietPeriod();

		expect(store.getState().session.status).toBe('signed-in');
		expect(requests).toHaveLength(1);
	});
});

describe('SessionGate proactive refresh', () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
		vi.setSystemTime(new Date('2026-12-07T10:00:00.000Z'));
	});

	// Inside act, so the answers' re-renders are flushed; the DOM updates only once it returns.
	async function waitUntil(check: () => void): Promise<void> {
		await act(async () => {
			await vi.waitFor(check);
		});
	}

	async function advance(ms: number): Promise<void> {
		await act(async () => {
			await vi.advanceTimersByTimeAsync(ms);
		});
	}

	async function signIn(...answers: Answer[]) {
		const requests = answerRefreshes(...answers);
		const receivedAt = recordTokenReceipts();
		const rendered = renderGate();
		await waitUntil(() => expect(receivedAt).toHaveLength(1));
		expect(screen.getByText('Overview')).toBeVisible();
		return { ...rendered, requests, receivedAt };
	}

	it('WHEN a session arrives THEN the next refresh runs lifetime − 60 s after its receipt, not before', async () => {
		const { requests, receivedAt } = await signIn(session());
		expect(requests).toHaveLength(1);

		await advance(receivedAt[0] + PROACTIVE_DELAY_MS - 1 - Date.now());
		expect(requests).toHaveLength(1);

		await advance(1);
		await waitUntil(() => expect(requests).toHaveLength(2));
		expect(requests[1] - receivedAt[0]).toBe(PROACTIVE_DELAY_MS);
	});

	it('WHEN the browser clock is 20 minutes ahead of the API THEN still one refresh per lifetime, never a loop', async () => {
		const { requests, receivedAt } = await signIn(
			session({}, TWENTY_MINUTES_MS),
		);

		await advance(receivedAt[0] + 3 * PROACTIVE_DELAY_MS + 1 - Date.now());
		await waitUntil(() => expect(requests).toHaveLength(4));

		const gaps = requests.slice(1).map((at, index) => at - receivedAt[index]);
		expect(gaps).toStrictEqual([
			PROACTIVE_DELAY_MS,
			PROACTIVE_DELAY_MS,
			PROACTIVE_DELAY_MS,
		]);
	});

	it('WHEN the lifetime is two minutes or less THEN the refresh runs half the lifetime after receipt', async () => {
		const { requests, receivedAt } = await signIn(() => {
			const iat = Math.floor(Date.now() / 1000);
			return HttpResponse.json({
				accessToken: fakeAccessToken({ iat, exp: iat + 100 }),
				user: viewer(),
			});
		});

		await advance(receivedAt[0] + 50_000 - 1 - Date.now());
		expect(requests).toHaveLength(1);

		await advance(1);
		await waitUntil(() => expect(requests).toHaveLength(2));
	});

	it('WHEN the proactive refresh answers 401 THEN the session ends as expired, the token is dropped and the API cache is reset', async () => {
		const { store, receivedAt } = await signIn(session(), signedOutAnswer);
		await seedApiCache(store);

		await advance(receivedAt[0] + PROACTIVE_DELAY_MS - Date.now());

		await waitUntil(() =>
			expect(store.getState().session.status).toBe('signed-out'),
		);
		expect(store.getState().session.endReason).toBe('expired');
		expect(getAccessToken()).toBeNull();
		expect(store.getState().api.queries).toStrictEqual({});
	});

	it('WHEN the proactive refresh answers 503 THEN it retries every 15 s while the token is still valid, then stops', async () => {
		const { store, requests, receivedAt } = await signIn(
			session(),
			unavailableAnswer,
		);
		const received = receivedAt[0];

		await advance(received + PROACTIVE_DELAY_MS - Date.now());
		await waitUntil(() => expect(requests).toHaveLength(2));
		for (let retry = 1; retry <= 3; retry += 1) {
			await advance(
				received + PROACTIVE_DELAY_MS + retry * REFRESH_RETRY_MS - Date.now(),
			);
			await waitUntil(() => expect(requests).toHaveLength(2 + retry));
		}
		await advance(received + 2 * LIFETIME_MS - Date.now());

		expect(requests.slice(1).map((at) => at - received)).toStrictEqual([
			PROACTIVE_DELAY_MS,
			PROACTIVE_DELAY_MS + REFRESH_RETRY_MS,
			PROACTIVE_DELAY_MS + 2 * REFRESH_RETRY_MS,
			PROACTIVE_DELAY_MS + 3 * REFRESH_RETRY_MS,
		]);
		expect(store.getState().session.status).toBe('signed-in');
	});

	it('WHEN the tab becomes visible after the refresh time passed THEN it refreshes at once', async () => {
		const { requests, receivedAt } = await signIn(session());
		// A hidden tab's timer can fire late: move the clock without running it.
		vi.setSystemTime(receivedAt[0] + PROACTIVE_DELAY_MS + 5_000);

		act(() => {
			document.dispatchEvent(new Event('visibilitychange'));
		});

		await waitUntil(() => expect(requests).toHaveLength(2));
	});

	it('WHEN the tab becomes visible before the refresh time THEN nothing is sent', async () => {
		const { requests, receivedAt } = await signIn(session());
		vi.setSystemTime(receivedAt[0] + PROACTIVE_DELAY_MS - 5_000);

		act(() => {
			document.dispatchEvent(new Event('visibilitychange'));
		});
		await act(async () => {
			await Promise.resolve();
		});

		expect(requests).toHaveLength(1);
	});

	it('WHEN a gate mounts after the held token changed THEN it adopts that token and refreshes it in time', async () => {
		const { store, requests, unmount } = await signIn(session());
		act(() => {
			setAccessToken(
				fakeAccessToken({ iat: Math.floor(Date.now() / 1000) + 1 }),
			);
		});
		unmount();

		const remountedAt = Date.now();
		renderGate({ store });
		await advance(2 * LIFETIME_MS);

		await waitUntil(() => expect(requests.length).toBeGreaterThan(1));
		expect(requests[1] - remountedAt).toBe(PROACTIVE_DELAY_MS);
	});

	it('WHEN the session ends THEN no proactive refresh follows', async () => {
		const { store, requests } = await signIn(session());

		act(() => {
			store.dispatch(sessionEnded({ reason: 'expired' }));
		});
		await advance(2 * LIFETIME_MS);

		expect(requests).toHaveLength(1);
	});
});
