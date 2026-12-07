import { act, waitFor } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getAccessToken } from '@/shared/api';
import { apiUrl, fail, ok, server, sessionUrl } from '@/shared/api/msw';
import {
	API_ROUTES,
	NETWORK_ERROR_MESSAGE,
	REFRESH_CLIENT_TIMEOUT_MS,
	SESSION_ROUTES,
} from '@/shared/config';
import { toast } from '@/shared/ui';

import { fakeAccessToken, relayUser } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import { initialSessionState } from './session.slice';
import { type RegisterResult, useRegister } from './use-register';

const REGISTER_URL = `${apiUrl}${API_ROUTES.AUTH.REGISTER}`;
const LOGIN_URL = `${sessionUrl}${SESSION_ROUTES.LOGIN}`;
const CREDENTIALS = {
	email: 'new.seller@example.com',
	password: 'correct-horse',
};

const SIGNED_OUT = {
	session: { ...initialSessionState, status: 'signed-out' as const },
};

const user = relayUser({ email: CREDENTIALS.email });

function registerAnswers201() {
	const seen: { body: unknown; authorization: string | null }[] = [];
	server.use(
		http.post(REGISTER_URL, async ({ request }) => {
			seen.push({
				body: await request.json(),
				authorization: request.headers.get('Authorization'),
			});
			return ok(user, { status: 201 });
		}),
	);
	return seen;
}

function countSignIns(answer: () => Response | Promise<Response>) {
	const bodies: unknown[] = [];
	server.use(
		http.post(LOGIN_URL, async ({ request }) => {
			bodies.push(await request.json());
			return answer();
		}),
	);
	return bodies;
}

async function runRegister() {
	const rendered = renderHookWithProviders(() => useRegister(), {
		preloadedState: SIGNED_OUT,
	});
	let outcome: RegisterResult | null = null;
	await act(async () => {
		outcome = await rendered.result.current.register(CREDENTIALS);
	});
	return { ...rendered, outcome: outcome as RegisterResult | null };
}

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('useRegister', () => {
	it('WHEN register answers 201 and the sign-in succeeds THEN signed in with the full User and the token held', async () => {
		const registered = registerAnswers201();
		const accessToken = fakeAccessToken({ email: CREDENTIALS.email });
		const signIns = countSignIns(() =>
			HttpResponse.json({ accessToken, user }),
		);

		const { outcome, store } = await runRegister();

		expect(outcome).toMatchObject({ ok: true, data: { accessToken } });
		expect(registered).toStrictEqual([
			{ body: CREDENTIALS, authorization: null },
		]);
		expect(signIns).toStrictEqual([CREDENTIALS]);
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

	it("WHEN register answers 201 but the sign-in gets 429 THEN { step: 'sign-in' }, the email remembered, nobody signed in", async () => {
		registerAnswers201();
		countSignIns(() =>
			fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
				headers: { 'Retry-After': '30' },
			}),
		);

		const { outcome, store } = await runRegister();

		expect(outcome).toMatchObject({
			ok: false,
			step: 'sign-in',
			error: { code: 'TOO_MANY_REQUESTS', retryAfterSeconds: 30 },
		});
		expect(getAccessToken()).toBeNull();
		expect(store.getState().session).toStrictEqual({
			...SIGNED_OUT.session,
			rememberedEmail: CREDENTIALS.email,
		});
	});

	it("WHEN register answers 201 but the sign-in gets no answer THEN { step: 'sign-in' } with a network error", async () => {
		registerAnswers201();
		countSignIns(() => HttpResponse.error());

		const { outcome, store } = await runRegister();

		expect(outcome).toMatchObject({
			ok: false,
			step: 'sign-in',
			error: { kind: 'network' },
		});
		expect(store.getState().session.rememberedEmail).toBe(CREDENTIALS.email);
	});

	it("WHEN register answers 409 EMAIL_ALREADY_REGISTERED THEN { step: 'register' }, no sign-in, no email remembered", async () => {
		server.use(
			http.post(REGISTER_URL, () =>
				fail(409, 'EMAIL_ALREADY_REGISTERED', 'Email already registered'),
			),
		);
		const signIns = countSignIns(() => HttpResponse.json({}));

		const { outcome, store } = await runRegister();

		expect(outcome).toMatchObject({
			ok: false,
			step: 'register',
			error: { status: 409, code: 'EMAIL_ALREADY_REGISTERED' },
		});
		expect(signIns).toHaveLength(0);
		expect(store.getState().session).toStrictEqual(SIGNED_OUT.session);
	});

	it("WHEN register answers 429 with Retry-After: 3600 THEN { step: 'register' } with retryAfterSeconds 3600", async () => {
		server.use(
			http.post(REGISTER_URL, () =>
				fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
					headers: { 'Retry-After': '3600' },
				}),
			),
		);
		const signIns = countSignIns(() => HttpResponse.json({}));

		const { outcome } = await runRegister();

		expect(outcome).toMatchObject({
			ok: false,
			step: 'register',
			error: { code: 'TOO_MANY_REQUESTS', retryAfterSeconds: 3600 },
		});
		expect(signIns).toHaveLength(0);
	});

	it("WHEN register never answers THEN the sign-in deadline ends it: { step: 'register' } with a network error, the one network toast, the form free again", async () => {
		const toastError = vi.spyOn(toast, 'error').mockReturnValue('toast-id');
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		server.use(
			http.post(REGISTER_URL, async () => {
				await delay('infinite');
				return ok(user, { status: 201 });
			}),
		);
		const signIns = countSignIns(() => HttpResponse.json({}));
		const { result, store } = renderHookWithProviders(() => useRegister(), {
			preloadedState: SIGNED_OUT,
		});

		let outcome: RegisterResult | undefined;
		act(() => {
			void result.current.register(CREDENTIALS).then((settled) => {
				outcome = settled;
			});
		});
		await act(() => vi.advanceTimersByTimeAsync(REFRESH_CLIENT_TIMEOUT_MS - 1));
		expect(outcome).toBeUndefined();
		expect(result.current.isLoading).toBe(true);

		await act(() => vi.advanceTimersByTimeAsync(1));

		expect(outcome).toMatchObject({
			ok: false,
			step: 'register',
			error: { kind: 'network' },
		});
		expect(Object.values(store.getState().api.mutations)).toMatchObject([
			{ status: 'rejected', error: { status: 'TIMEOUT_ERROR' } },
		]);
		expect(toastError).toHaveBeenCalledExactlyOnceWith(NETWORK_ERROR_MESSAGE, {
			id: 'relay-network-error',
		});
		expect(result.current.isLoading).toBe(false);
		expect(signIns).toHaveLength(0);
		expect(store.getState().session.rememberedEmail).toBeNull();
	});

	it('WHEN register runs THEN isLoading stays true through both steps', async () => {
		server.use(
			http.post(REGISTER_URL, async () => {
				await delay(20);
				return ok(user, { status: 201 });
			}),
		);
		countSignIns(async () => {
			await delay(20);
			return HttpResponse.json({ accessToken: fakeAccessToken(), user });
		});
		const { result } = renderHookWithProviders(() => useRegister(), {
			preloadedState: SIGNED_OUT,
		});
		const seen: boolean[] = [];

		let pending: Promise<unknown> = Promise.resolve();
		act(() => {
			pending = result.current.register(CREDENTIALS);
		});
		await waitFor(() => expect(result.current.isLoading).toBe(true));
		while (getAccessToken() === null) {
			seen.push(result.current.isLoading);
			await act(() => delay(5));
		}
		await act(async () => {
			await pending;
		});

		expect(seen.length).toBeGreaterThan(1);
		expect(seen.every(Boolean)).toBe(true);
		expect(result.current.isLoading).toBe(false);
	});
});
