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

import {
	fakeAccessToken,
	FIXTURE_USER_ID,
	relayUser,
} from '@/__tests__/fixtures';

import { handleRefresh } from './handle-refresh';

const REFRESH_URL = `${apiUrl}${API_ROUTES.AUTH.REFRESH}`;
const OLD_TOKEN = 'old-refresh-token';
const NEW_TOKEN = 'new-refresh-token';

function refreshRequest({
	origin = appUrl,
	cookie = OLD_TOKEN,
	cookieHeader = cookie === null ? null : `relay_rt=${cookie}`,
}: {
	origin?: string | null;
	cookie?: string | null;
	cookieHeader?: string | null;
} = {}): NextRequest {
	const headers = new Headers();
	if (origin !== null) headers.set('Origin', origin);
	if (cookieHeader !== null) headers.set('Cookie', cookieHeader);

	return new NextRequest(`${appUrl}${SESSION_ROUTES.REFRESH}`, {
		method: 'POST',
		headers,
	});
}

function answerRefresh(resolver: () => Response | Promise<Response>) {
	const calls: Request[] = [];
	server.use(
		http.post(REFRESH_URL, ({ request }) => {
			calls.push(request.clone());
			return resolver();
		}),
	);
	return calls;
}

function expectCookieCleared(response: Response, name = 'relay_rt') {
	const setCookie = response.headers.get('set-cookie') ?? '';
	expect(setCookie.startsWith(`${name}=;`)).toBe(true);
	expect(setCookie).toContain('Max-Age=0');
	expect(setCookie).toContain('HttpOnly');
	expect(setCookie).toContain('SameSite=lax');
	expect(setCookie).toContain('Path=/');
}

beforeEach(() => {
	vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
});

describe('handleRefresh', () => {
	it('WHEN the API renews the session THEN 200 with the access token and the user decoded from it, and relay_rt holds the new token', async () => {
		const accessToken = fakeAccessToken({
			sub: FIXTURE_USER_ID,
			email: 'operator@example.com',
			role: 'ADMIN',
		});
		const calls = answerRefresh(() =>
			ok({ accessToken, refreshToken: NEW_TOKEN, user: relayUser() }),
		);

		const response = await handleRefresh(refreshRequest());

		expect(response.status).toBe(200);
		expect(response.headers.get('Cache-Control')).toBe('no-store');
		const body = await response.json();
		expect(body).toStrictEqual({
			accessToken,
			user: {
				id: FIXTURE_USER_ID,
				email: 'operator@example.com',
				role: 'ADMIN',
			},
		});
		expect(JSON.stringify(body)).not.toContain(NEW_TOKEN);
		expect(response.cookies.get('relay_rt')).toMatchObject({
			value: NEW_TOKEN,
			httpOnly: true,
			sameSite: 'lax',
			path: '/',
		});
		expect(calls).toHaveLength(1);
		expect(await calls[0].json()).toStrictEqual({ refreshToken: OLD_TOKEN });
		expect(calls[0].headers.get('Cookie')).toBeNull();
	});

	it.each([
		['absent', null],
		['empty', ''],
	])(
		'WHEN the relay_rt cookie is %s THEN 401 INVALID_REFRESH_TOKEN without calling the API, and no cookie is written',
		async (_label, cookie) => {
			const calls = answerRefresh(() =>
				ok({
					accessToken: fakeAccessToken(),
					refreshToken: NEW_TOKEN,
					user: relayUser(),
				}),
			);

			const response = await handleRefresh(refreshRequest({ cookie }));

			expect(response.status).toBe(401);
			const body: ApiErrorResponse = await response.json();
			expect(body.error.code).toBe(API_ERROR_CODES.INVALID_REFRESH_TOKEN);
			expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/);
			expect(calls).toHaveLength(0);
			expect(response.headers.get('set-cookie')).toBeNull();
		},
	);

	it.each([
		['missing', null],
		['another site', 'https://evil.example'],
	])(
		'WHEN the Origin is %s THEN 403 FORBIDDEN, the API is never called and the cookie is kept',
		async (_label, origin) => {
			const calls = answerRefresh(() =>
				ok({
					accessToken: fakeAccessToken(),
					refreshToken: NEW_TOKEN,
					user: relayUser(),
				}),
			);

			const response = await handleRefresh(refreshRequest({ origin }));

			expect(response.status).toBe(403);
			expect((await response.json()).error.code).toBe(
				API_ERROR_CODES.FORBIDDEN,
			);
			expect(calls).toHaveLength(0);
			expect(response.headers.get('set-cookie')).toBeNull();
		},
	);

	it.each([
		[API_ERROR_CODES.INVALID_REFRESH_TOKEN, 'Invalid refresh token'],
		[API_ERROR_CODES.INVALID_CREDENTIALS, 'Invalid credentials'],
		[API_ERROR_CODES.UNAUTHORIZED, 'Unauthorized'],
	])(
		'WHEN the API answers 401 %s THEN 401 with the API envelope and the cookie is cleared',
		async (code, message) => {
			answerRefresh(() =>
				fail(401, code, message, { requestId: 'api-request-2' }),
			);

			const response = await handleRefresh(refreshRequest());

			expect(response.status).toBe(401);
			expect(await response.json()).toStrictEqual({
				success: false,
				error: { code, message },
				requestId: 'api-request-2',
			});
			expectCookieCleared(response);
		},
	);

	it('WHEN in production THEN the cleared cookie is __Host-relay_rt and keeps Secure', async () => {
		vi.stubEnv('NODE_ENV', 'production');
		answerRefresh(() =>
			fail(401, API_ERROR_CODES.INVALID_REFRESH_TOKEN, 'Invalid'),
		);

		const response = await handleRefresh(
			refreshRequest({ cookieHeader: `__Host-relay_rt=${OLD_TOKEN}` }),
		);

		expectCookieCleared(response, '__Host-relay_rt');
		expect(response.headers.get('set-cookie')).toContain('Secure');
	});

	it('WHEN in production THEN the token is read from __Host-relay_rt and the new one is stored there, Secure', async () => {
		vi.stubEnv('NODE_ENV', 'production');
		const calls = answerRefresh(() =>
			ok({
				accessToken: fakeAccessToken(),
				refreshToken: NEW_TOKEN,
				user: relayUser(),
			}),
		);

		const response = await handleRefresh(
			refreshRequest({ cookieHeader: `__Host-relay_rt=${OLD_TOKEN}` }),
		);

		expect(response.status).toBe(200);
		expect(await calls[0].json()).toStrictEqual({ refreshToken: OLD_TOKEN });
		expect(response.cookies.get('__Host-relay_rt')).toMatchObject({
			value: NEW_TOKEN,
			secure: true,
			path: '/',
		});
		expect(response.headers.get('set-cookie')).not.toMatch(/domain=/i);
	});

	it('WHEN in production a sibling subdomain has planted a later relay_rt beside __Host-relay_rt THEN only the __Host- token reaches the API', async () => {
		vi.stubEnv('NODE_ENV', 'production');
		const calls = answerRefresh(() =>
			ok({
				accessToken: fakeAccessToken(),
				refreshToken: NEW_TOKEN,
				user: relayUser(),
			}),
		);

		await handleRefresh(
			refreshRequest({
				cookieHeader: `__Host-relay_rt=${OLD_TOKEN}; relay_rt=attacker-token`,
			}),
		);

		expect(calls).toHaveLength(1);
		expect(await calls[0].json()).toStrictEqual({ refreshToken: OLD_TOKEN });
	});

	it('WHEN in production only a bare relay_rt is sent THEN it counts as no cookie: 401 INVALID_REFRESH_TOKEN, no API call, nothing written', async () => {
		vi.stubEnv('NODE_ENV', 'production');
		const calls = answerRefresh(() =>
			ok({
				accessToken: fakeAccessToken(),
				refreshToken: NEW_TOKEN,
				user: relayUser(),
			}),
		);

		const response = await handleRefresh(
			refreshRequest({ cookieHeader: 'relay_rt=attacker-token' }),
		);

		expect(response.status).toBe(401);
		expect((await response.json()).error.code).toBe(
			API_ERROR_CODES.INVALID_REFRESH_TOKEN,
		);
		expect(calls).toHaveLength(0);
		expect(response.headers.get('set-cookie')).toBeNull();
	});

	it('WHEN the API answers 429 THEN 429 with its envelope and Retry-After, and the cookie is kept', async () => {
		answerRefresh(() =>
			fail(429, API_ERROR_CODES.TOO_MANY_REQUESTS, 'Too many requests', {
				headers: { 'Retry-After': '12' },
			}),
		);

		const response = await handleRefresh(refreshRequest());

		expect(response.status).toBe(429);
		expect(response.headers.get('Retry-After')).toBe('12');
		expect((await response.json()).error.code).toBe(
			API_ERROR_CODES.TOO_MANY_REQUESTS,
		);
		expect(response.headers.get('set-cookie')).toBeNull();
	});

	it.each([
		[
			'500 INTERNAL_ERROR',
			() => fail(500, API_ERROR_CODES.INTERNAL_ERROR, 'Internal server error'),
			'Relay answered 500',
		],
		[
			'503 SERVICE_UNAVAILABLE',
			() => fail(503, API_ERROR_CODES.SERVICE_UNAVAILABLE, 'Down'),
			'Relay answered 503',
		],
		[
			'400 VALIDATION_FAILED',
			() => fail(400, API_ERROR_CODES.VALIDATION_FAILED, 'Invalid'),
			'Relay answered 400',
		],
		['no answer', () => HttpResponse.error(), 'Relay gave no usable answer'],
		[
			"a proxy's HTML 502",
			() => new HttpResponse('<html>502</html>', { status: 502 }),
			'Relay gave no usable answer',
		],
		[
			'a 200 without a refresh token',
			() => {
				expectOffContractAnswer(
					'the handler must refuse a refresh answer that lacks the refresh token',
				);
				return ok({ accessToken: 'a.b.c' });
			},
			'Relay gave no usable answer',
		],
	])(
		'WHEN the API gives %s THEN 503 SERVICE_UNAVAILABLE saying so, and the cookie is kept',
		async (_label, resolver, message) => {
			answerRefresh(resolver);

			const response = await handleRefresh(refreshRequest());

			expect(response.status).toBe(503);
			expect((await response.json()).error).toStrictEqual({
				code: API_ERROR_CODES.SERVICE_UNAVAILABLE,
				message,
			});
			expect(response.headers.get('set-cookie')).toBeNull();
		},
	);

	it("WHEN the API answers an error the route doesn't pass on THEN Relay's code and requestId and the route's 503 are logged, never a token", async () => {
		answerRefresh(() =>
			fail(500, API_ERROR_CODES.INTERNAL_ERROR, 'Internal server error', {
				requestId: 'api-request-3',
			}),
		);

		const response = await handleRefresh(refreshRequest());

		const body: ApiErrorResponse = await response.json();
		expect(vi.mocked(console.warn).mock.calls).toStrictEqual([
			[
				'Relay auth error',
				{ code: API_ERROR_CODES.INTERNAL_ERROR, requestId: 'api-request-3' },
			],
			[
				'Session route error',
				{
					code: API_ERROR_CODES.SERVICE_UNAVAILABLE,
					requestId: body.requestId,
				},
			],
		]);
		expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(
			OLD_TOKEN,
		);
	});

	it('WHEN there is no cookie THEN the 401 is logged with its code and the requestId it answered', async () => {
		const response = await handleRefresh(refreshRequest({ cookie: null }));

		const body: ApiErrorResponse = await response.json();
		expect(console.warn).toHaveBeenCalledTimes(1);
		expect(console.warn).toHaveBeenCalledWith('Session route error', {
			code: API_ERROR_CODES.INVALID_REFRESH_TOKEN,
			requestId: body.requestId,
		});
	});

	it('WHEN the API renews the session THEN nothing is logged, so neither token can reach a log', async () => {
		answerRefresh(() =>
			ok({
				accessToken: fakeAccessToken(),
				refreshToken: NEW_TOKEN,
				user: relayUser(),
			}),
		);

		await handleRefresh(refreshRequest());

		expect(console.warn).not.toHaveBeenCalled();
	});

	it('WHEN the API does not answer within 10 s THEN 503 and the cookie is kept', async () => {
		const realTimeout = AbortSignal.timeout.bind(AbortSignal);
		const timeout = vi
			.spyOn(AbortSignal, 'timeout')
			.mockImplementation(() => realTimeout(20));
		answerRefresh(async () => {
			await delay('infinite');
			return ok({
				accessToken: fakeAccessToken(),
				refreshToken: NEW_TOKEN,
				user: relayUser(),
			});
		});

		const response = await handleRefresh(refreshRequest());

		expect(timeout).toHaveBeenCalledWith(10_000);
		expect(response.status).toBe(503);
		expect(response.headers.get('set-cookie')).toBeNull();
	});

	it.each([
		['is not a JWT', 'not-a-jwt', null],
		['has no role', fakeAccessToken({ role: undefined }), null],
		[
			'is missing',
			undefined,
			'the handler must keep the new refresh token when the access token is left out',
		],
	])(
		'WHEN the new access token %s THEN the new refresh token is still stored and the answer is 503 saying no user could be read',
		async (_label, accessToken, offContract) => {
			if (offContract !== null) expectOffContractAnswer(offContract);
			answerRefresh(() =>
				ok({ accessToken, refreshToken: NEW_TOKEN, user: relayUser() }),
			);

			const response = await handleRefresh(refreshRequest());

			expect(response.status).toBe(503);
			expect(response.cookies.get('relay_rt')?.value).toBe(NEW_TOKEN);
			const body: ApiErrorResponse = await response.json();
			expect(body.error.message).toBe(
				'No user could be read from the new access token',
			);
			expect(JSON.stringify(body)).not.toContain(NEW_TOKEN);
		},
	);
});
