// @vitest-environment node
import { NextRequest } from 'next/server';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
	apiUrl,
	appUrl,
	expectOffContractAnswer,
	fail,
	ok,
	server,
} from '@/shared/api/msw';
import { API_ERROR_CODES, API_ROUTES, SESSION_ROUTES } from '@/shared/config';
import type { ApiErrorResponse } from '@/shared/types';

import { fakeJwt, loginAnswer, relayUser } from '@/__tests__/fixtures';

import { handleLogin } from './handle-login';

const LOGIN_URL = `${apiUrl}${API_ROUTES.AUTH.LOGIN}`;
const NOW_MS = Date.UTC(2026, 11, 6, 12, 0, 0);
const THIRTY_DAYS_S = 30 * 24 * 60 * 60;

const offContract = (resolver: () => Response) => () => {
	expectOffContractAnswer(
		'the handler must refuse a login answer Relay never sends',
	);
	return resolver();
};

const CREDENTIALS = JSON.stringify({
	email: 'seller@example.com',
	password: 'secret-pw',
});

const credentialsPaddedTo = (bytes: number): string =>
	CREDENTIALS + ' '.repeat(bytes - CREDENTIALS.length);

function loginRequest({
	origin = appUrl,
	body = CREDENTIALS,
}: {
	origin?: string | null;
	body?: string | ReadableStream<Uint8Array>;
} = {}): NextRequest {
	const headers = new Headers({ 'Content-Type': 'application/json' });
	if (origin !== null) headers.set('Origin', origin);

	return new NextRequest(`${appUrl}${SESSION_ROUTES.LOGIN}`, {
		method: 'POST',
		headers,
		body,
		duplex: 'half',
	});
}

function answerLogin(resolver: () => Response | Promise<Response>) {
	const calls: Request[] = [];
	server.use(
		http.post(LOGIN_URL, ({ request }) => {
			calls.push(request.clone());
			return resolver();
		}),
	);
	return calls;
}

beforeEach(() => {
	vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
});

describe('handleLogin', () => {
	it('WHEN the API signs in THEN 200 with the access token and the full user, never the refresh token', async () => {
		const session = loginAnswer();
		answerLogin(() => ok(session));

		const response = await handleLogin(loginRequest());

		expect(response.status).toBe(200);
		expect(response.headers.get('Cache-Control')).toBe('no-store');
		const body = await response.json();
		expect(body).toStrictEqual({
			accessToken: session.accessToken,
			user: session.user,
		});
		expect(JSON.stringify(body)).not.toContain(session.refreshToken);
	});

	it('WHEN the API signs in THEN relay_rt holds the refresh token: HttpOnly, SameSite=Lax, Path=/, Max-Age from its exp, not Secure outside production', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: NOW_MS });
		const refreshToken = fakeJwt({
			sub: relayUser().id,
			jti: 'r1',
			exp: NOW_MS / 1000 + THIRTY_DAYS_S,
		});
		answerLogin(() => ok({ ...loginAnswer(), refreshToken }));

		const response = await handleLogin(loginRequest());

		expect(response.cookies.get('relay_rt')).toMatchObject({
			value: refreshToken,
			httpOnly: true,
			sameSite: 'lax',
			path: '/',
			secure: false,
			maxAge: THIRTY_DAYS_S,
		});
		const setCookie = response.headers.get('set-cookie') ?? '';
		expect(setCookie).toContain(`relay_rt=${refreshToken}`);
		expect(setCookie).toContain('HttpOnly');
		expect(setCookie).toContain('SameSite=lax');
		expect(setCookie).toContain('Path=/');
		expect(setCookie).toContain(`Max-Age=${THIRTY_DAYS_S}`);
		expect(setCookie).not.toContain('Secure');
	});

	it('WHEN running in production THEN the cookie is Secure and named __Host-relay_rt, with Path=/ and no Domain, so a sibling subdomain cannot plant one', async () => {
		vi.stubEnv('NODE_ENV', 'production');
		const session = loginAnswer();
		answerLogin(() => ok(session));

		const response = await handleLogin(loginRequest());

		expect(response.cookies.get('__Host-relay_rt')).toMatchObject({
			value: session.refreshToken,
			secure: true,
			path: '/',
		});
		expect(response.cookies.get('relay_rt')).toBeUndefined();
		const setCookie = response.headers.get('set-cookie') ?? '';
		expect(setCookie).toMatch(/^__Host-relay_rt=/);
		expect(setCookie).toContain('Secure');
		expect(setCookie).toContain('Path=/');
		expect(setCookie).not.toMatch(/domain=/i);
	});

	it("WHEN the refresh token's exp can't be read THEN the cookie is set without Max-Age, for the browser session", async () => {
		const session = loginAnswer();
		answerLogin(() => ok(session));

		const response = await handleLogin(loginRequest());

		const cookie = response.cookies.get('relay_rt');
		expect(cookie?.value).toBe(session.refreshToken);
		expect(cookie?.maxAge).toBeUndefined();
		expect(response.headers.get('set-cookie')).not.toContain('Max-Age');
	});

	it('WHEN the body holds other keys THEN only email and password reach the API, as JSON', async () => {
		const calls = answerLogin(() => ok(loginAnswer()));

		await handleLogin(
			loginRequest({
				body: JSON.stringify({
					email: 'seller@example.com',
					password: 'secret-pw',
					remember: true,
				}),
			}),
		);

		expect(calls).toHaveLength(1);
		expect(calls[0].headers.get('Content-Type')).toBe('application/json');
		expect(calls[0].headers.get('Cookie')).toBeNull();
		expect(await calls[0].json()).toStrictEqual({
			email: 'seller@example.com',
			password: 'secret-pw',
		});
	});

	it('WHEN the API answers 401 INVALID_CREDENTIALS THEN the same status and envelope pass through and no cookie is set', async () => {
		answerLogin(() =>
			fail(401, API_ERROR_CODES.INVALID_CREDENTIALS, 'Invalid credentials', {
				requestId: 'api-request-1',
			}),
		);

		const response = await handleLogin(loginRequest());

		expect(response.status).toBe(401);
		expect(await response.json()).toStrictEqual({
			success: false,
			error: {
				code: API_ERROR_CODES.INVALID_CREDENTIALS,
				message: 'Invalid credentials',
			},
			requestId: 'api-request-1',
		});
		expect(response.cookies.get('relay_rt')).toBeUndefined();
	});

	it('WHEN the API answers 429 THEN the status, envelope and Retry-After pass through', async () => {
		answerLogin(() =>
			fail(429, API_ERROR_CODES.TOO_MANY_REQUESTS, 'Too many requests', {
				headers: { 'Retry-After': '37' },
			}),
		);

		const response = await handleLogin(loginRequest());

		expect(response.status).toBe(429);
		expect(response.headers.get('Retry-After')).toBe('37');
		expect((await response.json()).error.code).toBe(
			API_ERROR_CODES.TOO_MANY_REQUESTS,
		);
		expect(response.cookies.get('relay_rt')).toBeUndefined();
	});

	it('WHEN the API answers 400 VALIDATION_FAILED THEN its details pass through unchanged', async () => {
		const details = [
			'password: Too small: expected string to have >=8 characters',
		];
		answerLogin(() =>
			fail(
				400,
				API_ERROR_CODES.VALIDATION_FAILED,
				'Request validation failed',
				{
					details,
				},
			),
		);

		const response = await handleLogin(loginRequest());

		expect(response.status).toBe(400);
		expect((await response.json()).error.details).toStrictEqual(details);
	});

	it.each([
		['missing', null],
		['another site', 'https://evil.example'],
		['the API', apiUrl],
		['the literal null', 'null'],
	])(
		'WHEN the Origin is %s THEN 403 FORBIDDEN as an envelope, and the API is never called',
		async (_label, origin) => {
			const calls = answerLogin(() => ok(loginAnswer()));

			const response = await handleLogin(loginRequest({ origin }));

			expect(response.status).toBe(403);
			const body: ApiErrorResponse = await response.json();
			expect(body.success).toBe(false);
			expect(body.error.code).toBe(API_ERROR_CODES.FORBIDDEN);
			expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/);
			expect(calls).toHaveLength(0);
			expect(response.cookies.get('relay_rt')).toBeUndefined();
		},
	);

	it.each([
		['not JSON', 'email=a&password=b'],
		['a JSON array', '[]'],
		['empty', ''],
	])(
		'WHEN the body is %s THEN 400 BAD_REQUEST and the API is never called',
		async (_label, body) => {
			const calls = answerLogin(() => ok(loginAnswer()));

			const response = await handleLogin(loginRequest({ body }));

			expect(response.status).toBe(400);
			expect((await response.json()).error.code).toBe(
				API_ERROR_CODES.BAD_REQUEST,
			);
			expect(calls).toHaveLength(0);
		},
	);

	it('WHEN the body is over 60 000 bytes THEN 413 PAYLOAD_TOO_LARGE, and the API is never called', async () => {
		const calls = answerLogin(() => ok(loginAnswer()));

		const response = await handleLogin(
			loginRequest({ body: credentialsPaddedTo(60_001) }),
		);

		expect(response.status).toBe(413);
		const body: ApiErrorResponse = await response.json();
		expect(body.error.code).toBe(API_ERROR_CODES.PAYLOAD_TOO_LARGE);
		expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/);
		expect(calls).toHaveLength(0);
		expect(response.cookies.get('relay_rt')).toBeUndefined();
	});

	it('WHEN the body is exactly 60 000 bytes THEN it is read and the credentials reach the API', async () => {
		const calls = answerLogin(() => ok(loginAnswer()));

		const response = await handleLogin(
			loginRequest({ body: credentialsPaddedTo(60_000) }),
		);

		expect(response.status).toBe(200);
		expect(calls).toHaveLength(1);
		expect(await calls[0].json()).toStrictEqual({
			email: 'seller@example.com',
			password: 'secret-pw',
		});
	});

	it('WHEN a chunked body never ends THEN reading stops past 60 000 bytes and the answer is 413, with no API call', async () => {
		const calls = answerLogin(() => ok(loginAnswer()));
		const chunk = new TextEncoder().encode(' '.repeat(16_384));
		let pulls = 0;
		let cancelled = false;
		const endless = new ReadableStream<Uint8Array>({
			pull(controller) {
				pulls += 1;
				controller.enqueue(chunk);
			},
			cancel() {
				cancelled = true;
			},
		});

		const response = await handleLogin(loginRequest({ body: endless }));

		expect(response.status).toBe(413);
		expect(calls).toHaveLength(0);
		expect(pulls).toBeLessThan(10);
		await vi.waitFor(() => expect(cancelled).toBe(true));
	});

	it.each([
		['the API is down', () => HttpResponse.error()],
		[
			'a proxy answers HTML',
			() =>
				new HttpResponse('<html>Bad gateway</html>', {
					status: 502,
					headers: { 'Content-Type': 'text/html' },
				}),
		],
		['a 200 has no tokens', offContract(() => ok({ user: relayUser() }))],
		[
			'a 200 has an unknown role',
			offContract(() =>
				ok({
					...loginAnswer(),
					user: { ...relayUser(), role: 'OWNER' },
				}),
			),
		],
		[
			'a 200 is not an envelope',
			offContract(() => HttpResponse.json(loginAnswer())),
		],
	])(
		'WHEN %s THEN 503 SERVICE_UNAVAILABLE with a cause-neutral message, and no cookie',
		async (_label, resolver) => {
			answerLogin(resolver);

			const response = await handleLogin(loginRequest());

			expect(response.status).toBe(503);
			const body: ApiErrorResponse = await response.json();
			expect(body.error).toStrictEqual({
				code: API_ERROR_CODES.SERVICE_UNAVAILABLE,
				message: 'Relay gave no usable answer',
			});
			expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/);
			expect(response.cookies.get('relay_rt')).toBeUndefined();
		},
	);

	it("WHEN the API refuses the credentials THEN one line logs Relay's code and requestId, and nothing the user sent", async () => {
		answerLogin(() =>
			fail(401, API_ERROR_CODES.INVALID_CREDENTIALS, 'Invalid credentials', {
				requestId: 'api-request-1',
			}),
		);

		await handleLogin(loginRequest());

		expect(console.warn).toHaveBeenCalledTimes(1);
		expect(console.warn).toHaveBeenCalledWith('Relay auth error', {
			code: API_ERROR_CODES.INVALID_CREDENTIALS,
			requestId: 'api-request-1',
		});
		const logged = JSON.stringify(vi.mocked(console.warn).mock.calls);
		expect(logged).not.toContain('seller@example.com');
		expect(logged).not.toContain('secret-pw');
	});

	it('WHEN the route answers an error of its own THEN its code and the requestId it answered are logged, and nothing the user sent', async () => {
		answerLogin(() => HttpResponse.error());

		const response = await handleLogin(loginRequest());

		const body: ApiErrorResponse = await response.json();
		expect(console.warn).toHaveBeenCalledTimes(1);
		expect(console.warn).toHaveBeenCalledWith('Session route error', {
			code: API_ERROR_CODES.SERVICE_UNAVAILABLE,
			requestId: body.requestId,
		});
		const logged = JSON.stringify(vi.mocked(console.warn).mock.calls);
		expect(logged).not.toContain('seller@example.com');
		expect(logged).not.toContain('secret-pw');
	});

	it('WHEN the API signs in THEN nothing is logged', async () => {
		const quiet = (['log', 'info', 'error'] as const).map((method) =>
			vi.spyOn(console, method).mockImplementation(() => undefined),
		);
		answerLogin(() => ok(loginAnswer()));

		await handleLogin(loginRequest());

		expect(console.warn).not.toHaveBeenCalled();
		for (const spy of quiet) expect(spy).not.toHaveBeenCalled();
	});

	it('WHEN the API does not answer within 10 s THEN the call is aborted and the handler answers 503', async () => {
		const realTimeout = AbortSignal.timeout.bind(AbortSignal);
		const timeout = vi
			.spyOn(AbortSignal, 'timeout')
			.mockImplementation(() => realTimeout(20));
		answerLogin(async () => {
			await delay('infinite');
			return ok(loginAnswer());
		});

		const response = await handleLogin(loginRequest());

		expect(timeout).toHaveBeenCalledWith(10_000);
		expect(response.status).toBe(503);
	});
});
