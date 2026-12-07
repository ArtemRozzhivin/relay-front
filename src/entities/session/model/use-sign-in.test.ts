import { act, waitFor } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { getAccessToken, subscribeAccessToken } from '@/shared/api';
import { fail, server, sessionUrl } from '@/shared/api/msw';
import { SESSION_ROUTES } from '@/shared/config';

import { fakeAccessToken, relayUser, viewer } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import { initialSessionState, signedIn } from './session.slice';
import { useSignIn } from './use-sign-in';

const LOGIN_URL = `${sessionUrl}${SESSION_ROUTES.LOGIN}`;
const CREDENTIALS = { email: 'seller@example.com', password: 'correct-horse' };

const SIGNED_OUT_AFTER_EXPIRY = {
	session: {
		...initialSessionState,
		status: 'signed-out' as const,
		endReason: 'expired' as const,
		rememberedEmail: 'seller@example.com',
	},
};

function answerWithSession() {
	const user = relayUser();
	const accessToken = fakeAccessToken({
		sub: user.id,
		email: user.email,
		role: user.role,
	});
	server.use(
		http.post(LOGIN_URL, () => HttpResponse.json({ accessToken, user })),
	);
	return { user, accessToken };
}

describe('useSignIn', () => {
	it('WHEN the handler answers a session THEN the token is held and the viewer is the full User, createdAt included', async () => {
		const { user, accessToken } = answerWithSession();
		const { result, store } = renderHookWithProviders(() => useSignIn(), {
			preloadedState: SIGNED_OUT_AFTER_EXPIRY,
		});

		let outcome: Awaited<ReturnType<typeof result.current.signIn>> | null =
			null;
		await act(async () => {
			outcome = await result.current.signIn(CREDENTIALS);
		});

		expect(outcome).toMatchObject({ ok: true, data: { accessToken } });
		expect(getAccessToken()).toBe(accessToken);
		expect(store.getState().session).toStrictEqual({
			status: 'signed-in',
			viewer: {
				id: user.id,
				email: user.email,
				role: user.role,
				createdAt: user.createdAt,
			},
			endReason: null,
			rememberedEmail: null,
		});
	});

	it('WHEN the token arrives THEN the holder has it before the store is signed in', async () => {
		const { accessToken } = answerWithSession();
		const { result, store } = renderHookWithProviders(() => useSignIn(), {
			preloadedState: SIGNED_OUT_AFTER_EXPIRY,
		});
		const statusWhenTokenArrived: string[] = [];
		const unsubscribe = subscribeAccessToken((token) => {
			if (token === accessToken) {
				statusWhenTokenArrived.push(store.getState().session.status);
			}
		});

		await act(async () => {
			await result.current.signIn(CREDENTIALS);
		});
		unsubscribe();

		expect(statusWhenTokenArrived).toStrictEqual(['signed-out']);
		expect(store.getState().session.status).toBe('signed-in');
	});

	it('WHEN the gate dispatches the viewer decoded from the new token first THEN the sign-in’s full User still adds createdAt', async () => {
		const { user } = answerWithSession();
		const { result, store } = renderHookWithProviders(() => useSignIn(), {
			preloadedState: SIGNED_OUT_AFTER_EXPIRY,
		});
		const unsubscribe = subscribeAccessToken((token) => {
			if (token) store.dispatch(signedIn(viewer({ id: user.id })));
		});

		await act(async () => {
			await result.current.signIn(CREDENTIALS);
		});
		unsubscribe();

		expect(store.getState().session.viewer?.createdAt).toBe(user.createdAt);
	});

	it('WHEN the handler answers 429 with Retry-After THEN retryAfterSeconds, no token, still signed out', async () => {
		server.use(
			http.post(LOGIN_URL, () =>
				fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
					headers: { 'Retry-After': '7' },
				}),
			),
		);
		const { result, store } = renderHookWithProviders(() => useSignIn(), {
			preloadedState: SIGNED_OUT_AFTER_EXPIRY,
		});

		let outcome: Awaited<ReturnType<typeof result.current.signIn>> | null =
			null;
		await act(async () => {
			outcome = await result.current.signIn(CREDENTIALS);
		});

		expect(outcome).toMatchObject({
			ok: false,
			error: { code: 'TOO_MANY_REQUESTS', retryAfterSeconds: 7 },
		});
		expect(getAccessToken()).toBeNull();
		expect(store.getState().session).toStrictEqual(
			SIGNED_OUT_AFTER_EXPIRY.session,
		);
	});

	it('WHEN the handler answers 401 INVALID_CREDENTIALS THEN that code, no token, no session', async () => {
		server.use(
			http.post(LOGIN_URL, () =>
				fail(401, 'INVALID_CREDENTIALS', 'Invalid credentials'),
			),
		);
		const { result, store } = renderHookWithProviders(() => useSignIn(), {
			preloadedState: SIGNED_OUT_AFTER_EXPIRY,
		});

		let outcome: Awaited<ReturnType<typeof result.current.signIn>> | null =
			null;
		await act(async () => {
			outcome = await result.current.signIn(CREDENTIALS);
		});

		expect(outcome).toMatchObject({
			ok: false,
			error: { code: 'INVALID_CREDENTIALS' },
		});
		expect(getAccessToken()).toBeNull();
		expect(store.getState().session.status).toBe('signed-out');
	});

	it('WHEN a sign-in is under way THEN isLoading is true until the answer', async () => {
		server.use(
			http.post(LOGIN_URL, async () => {
				await delay(30);
				return HttpResponse.json({
					accessToken: fakeAccessToken(),
					user: relayUser(),
				});
			}),
		);
		const { result } = renderHookWithProviders(() => useSignIn());

		expect(result.current.isLoading).toBe(false);
		let pending: Promise<unknown> = Promise.resolve();
		act(() => {
			pending = result.current.signIn(CREDENTIALS);
		});

		await waitFor(() => expect(result.current.isLoading).toBe(true));
		await act(async () => {
			await pending;
		});
		expect(result.current.isLoading).toBe(false);
	});
});
