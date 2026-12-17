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

import { fakeAccessToken, relayUser } from '@/__tests__/fixtures';

import { handleLogout } from './handle-logout';

const LOGOUT_URL = `${apiUrl}${API_ROUTES.AUTH.LOGOUT}`;
const REFRESH_URL = `${apiUrl}${API_ROUTES.AUTH.REFRESH}`;
const STALE_BEARER = `Bearer ${fakeAccessToken({ sub: 'stale' })}`;
const FRESH_ACCESS = fakeAccessToken({ sub: 'fresh' });
const COOKIE_TOKEN = 'cookie-refresh-token';
const MINTED_TOKEN = 'minted-refresh-token';

type Resolver = (request: Request) => Response | Promise<Response>;

function logoutRequest({
	origin = appUrl,
	authorization = STALE_BEARER,
	cookie = COOKIE_TOKEN,
	cookieName = 'relay_rt',
}: {
	origin?: string | null;
	authorization?: string | null;
	cookie?: string | null;
	cookieName?: string;
} = {}): NextRequest {
	const headers = new Headers();
	if (origin !== null) headers.set('Origin', origin);
	if (authorization !== null) headers.set('Authorization', authorization);
	if (cookie !== null) headers.set('Cookie', `${cookieName}=${cookie}`);

	return new NextRequest(`${appUrl}${SESSION_ROUTES.LOGOUT}`, {
		method: 'POST',
		headers,
	});
}

function answer(url: string, resolver: Resolver) {
	const calls: Request[] = [];
	server.use(
		http.post(url, ({ request }) => {
			calls.push(request.clone());
			return resolver(request);
		}),
	);
	return calls;
}

const noContent = () => new HttpResponse(null, { status: 204 });

function expectCookieCleared(response: Response, cookieName: string) {
	const setCookie = response.headers.get('set-cookie') ?? '';
	expect(setCookie.startsWith(`${cookieName}=;`)).toBe(true);
	expect(setCookie).toContain('Max-Age=0');
	expect(setCookie).toContain('HttpOnly');
	expect(setCookie).toContain('SameSite=lax');
	expect(setCookie).toContain('Path=/');
}

function expectClearedNoContent(response: Response, cookieName = 'relay_rt') {
	expect(response.status).toBe(204);
	expect(response.body).toBeNull();
	expectCookieCleared(response, cookieName);
}

async function expectClearedNotRevoked(
	response: Response,
	cookieName = 'relay_rt',
) {
	expect(response.status).toBe(200);
	expect(await response.json()).toStrictEqual({ revoked: false });
	expect(response.headers.get('Cache-Control')).toBe('no-store');
	expectCookieCleared(response, cookieName);
}

beforeEach(() => {
	vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
});

describe('handleLogout', () => {
	it("WHEN the API logs out THEN the browser's Authorization is forwarded, the cookie is cleared and the answer is 204", async () => {
		const logouts = answer(LOGOUT_URL, noContent);
		const refreshes = answer(REFRESH_URL, () =>
			ok({
				accessToken: FRESH_ACCESS,
				refreshToken: MINTED_TOKEN,
				user: relayUser(),
			}),
		);

		const response = await handleLogout(logoutRequest());

		expectClearedNoContent(response);
		expect(logouts).toHaveLength(1);
		expect(logouts[0].headers.get('Authorization')).toBe(STALE_BEARER);
		expect(logouts[0].headers.get('Cookie')).toBeNull();
		expect(refreshes).toHaveLength(0);
	});

	it("WHEN the access token has expired THEN the cookie's token is refreshed, the new access token logs out, and the minted refresh token is never stored", async () => {
		const logouts = answer(LOGOUT_URL, (request) =>
			request.headers.get('Authorization') === STALE_BEARER
				? fail(401, API_ERROR_CODES.UNAUTHORIZED, 'Unauthorized')
				: noContent(),
		);
		const refreshes = answer(REFRESH_URL, () =>
			ok({
				accessToken: FRESH_ACCESS,
				refreshToken: MINTED_TOKEN,
				user: relayUser(),
			}),
		);

		const response = await handleLogout(logoutRequest());

		expectClearedNoContent(response);
		expect(refreshes).toHaveLength(1);
		expect(await refreshes[0].json()).toStrictEqual({
			refreshToken: COOKIE_TOKEN,
		});
		expect(logouts.map((call) => call.headers.get('Authorization'))).toEqual([
			STALE_BEARER,
			`Bearer ${FRESH_ACCESS}`,
		]);
		expect(response.headers.get('set-cookie')).not.toContain(MINTED_TOKEN);
	});

	it('WHEN in production THEN the expired-token retry refreshes with __Host-relay_rt, and that is the cookie cleared, Secure', async () => {
		vi.stubEnv('NODE_ENV', 'production');
		answer(LOGOUT_URL, (request) =>
			request.headers.get('Authorization') === STALE_BEARER
				? fail(401, API_ERROR_CODES.UNAUTHORIZED, 'Unauthorized')
				: noContent(),
		);
		const refreshes = answer(REFRESH_URL, () =>
			ok({
				accessToken: FRESH_ACCESS,
				refreshToken: MINTED_TOKEN,
				user: relayUser(),
			}),
		);

		const response = await handleLogout(
			logoutRequest({ cookieName: '__Host-relay_rt' }),
		);

		expectClearedNoContent(response, '__Host-relay_rt');
		expect(response.headers.get('set-cookie')).toContain('Secure');
		expect(await refreshes[0].json()).toStrictEqual({
			refreshToken: COOKIE_TOKEN,
		});
	});

	it('WHEN no Authorization header is sent THEN it refreshes with the cookie and logs out with the new token', async () => {
		const logouts = answer(LOGOUT_URL, noContent);
		const refreshes = answer(REFRESH_URL, () =>
			ok({
				accessToken: FRESH_ACCESS,
				refreshToken: MINTED_TOKEN,
				user: relayUser(),
			}),
		);

		const response = await handleLogout(logoutRequest({ authorization: null }));

		expectClearedNoContent(response);
		expect(refreshes).toHaveLength(1);
		expect(logouts).toHaveLength(1);
		expect(logouts[0].headers.get('Authorization')).toBe(
			`Bearer ${FRESH_ACCESS}`,
		);
	});

	it('WHEN the access token has expired and there is no cookie THEN nothing is refreshed, the cookie is cleared and the answer is 200 { revoked: false }', async () => {
		answer(LOGOUT_URL, () =>
			fail(401, API_ERROR_CODES.UNAUTHORIZED, 'Unauthorized'),
		);
		const refreshes = answer(REFRESH_URL, () =>
			ok({
				accessToken: FRESH_ACCESS,
				refreshToken: MINTED_TOKEN,
				user: relayUser(),
			}),
		);

		const response = await handleLogout(logoutRequest({ cookie: null }));

		await expectClearedNotRevoked(response);
		expect(refreshes).toHaveLength(0);
	});

	it('WHEN neither an Authorization header nor a cookie is sent THEN the API is never called and the answer is 200 { revoked: false }', async () => {
		const logouts = answer(LOGOUT_URL, noContent);
		const refreshes = answer(REFRESH_URL, () =>
			ok({
				accessToken: FRESH_ACCESS,
				refreshToken: MINTED_TOKEN,
				user: relayUser(),
			}),
		);

		const response = await handleLogout(
			logoutRequest({ authorization: null, cookie: null }),
		);

		await expectClearedNotRevoked(response);
		expect(logouts).toHaveLength(0);
		expect(refreshes).toHaveLength(0);
	});

	it.each([
		[
			'the refresh is refused',
			() => fail(401, API_ERROR_CODES.INVALID_REFRESH_TOKEN, 'Invalid'),
		],
		[
			'the refresh is rate limited',
			() =>
				fail(429, API_ERROR_CODES.TOO_MANY_REQUESTS, 'Too many', {
					headers: { 'Retry-After': '30' },
				}),
		],
		[
			'the refresh answers 503',
			() => fail(503, API_ERROR_CODES.SERVICE_UNAVAILABLE, 'Unavailable'),
		],
		['the refresh gets no answer', () => HttpResponse.error()],
		[
			'the refresh answers without an access token',
			() => {
				expectOffContractAnswer(
					'the handler must cope with a refresh answer that lacks the access token',
				);
				return ok({ refreshToken: MINTED_TOKEN });
			},
		],
	])(
		'WHEN the access token has expired and %s THEN no second logout is sent, the cookie is cleared and the answer is 200 { revoked: false }',
		async (_label, refresh) => {
			const logouts = answer(LOGOUT_URL, () =>
				fail(401, API_ERROR_CODES.UNAUTHORIZED, 'Unauthorized'),
			);
			answer(REFRESH_URL, refresh);

			const response = await handleLogout(logoutRequest());

			await expectClearedNotRevoked(response);
			expect(logouts).toHaveLength(1);
		},
	);

	it.each([
		[
			'answers 401',
			() => fail(401, API_ERROR_CODES.UNAUTHORIZED, 'Unauthorized'),
		],
		[
			'is rate limited',
			() => fail(429, API_ERROR_CODES.TOO_MANY_REQUESTS, 'Too many'),
		],
		[
			'answers 503',
			() => fail(503, API_ERROR_CODES.SERVICE_UNAVAILABLE, 'Unavailable'),
		],
		['gets no answer', () => HttpResponse.error()],
	])(
		'WHEN the access token has expired, the refresh succeeds and the second logout %s THEN the cookie is cleared and the answer is 200 { revoked: false }',
		async (_label, retriedLogout) => {
			const logouts = answer(LOGOUT_URL, (request) =>
				request.headers.get('Authorization') === STALE_BEARER
					? fail(401, API_ERROR_CODES.UNAUTHORIZED, 'Unauthorized')
					: retriedLogout(),
			);
			answer(REFRESH_URL, () =>
				ok({
					accessToken: FRESH_ACCESS,
					refreshToken: MINTED_TOKEN,
					user: relayUser(),
				}),
			);

			const response = await handleLogout(logoutRequest());

			await expectClearedNotRevoked(response);
			expect(logouts.map((call) => call.headers.get('Authorization'))).toEqual([
				STALE_BEARER,
				`Bearer ${FRESH_ACCESS}`,
			]);
			expect(response.headers.get('set-cookie')).not.toContain(MINTED_TOKEN);
		},
	);

	it.each([
		['gets no answer', () => HttpResponse.error()],
		[
			'answers 500',
			() => fail(500, API_ERROR_CODES.INTERNAL_ERROR, 'Internal server error'),
		],
		[
			'answers 503',
			() => fail(503, API_ERROR_CODES.SERVICE_UNAVAILABLE, 'Unavailable'),
		],
		[
			'answers with HTML',
			() =>
				new HttpResponse('<html>Bad gateway</html>', {
					status: 502,
					headers: { 'Content-Type': 'text/html' },
				}),
		],
		[
			'refuses an API key with 403',
			() => fail(403, API_ERROR_CODES.API_KEY_NOT_ALLOWED, 'Not allowed'),
		],
		[
			'is rate limited',
			() => fail(429, API_ERROR_CODES.TOO_MANY_REQUESTS, 'Too many'),
		],
	])(
		'WHEN the API logout %s THEN nothing is refreshed, the cookie is cleared and the answer is 200 { revoked: false }',
		async (_label, logout) => {
			answer(LOGOUT_URL, logout);
			const refreshes = answer(REFRESH_URL, () =>
				ok({
					accessToken: FRESH_ACCESS,
					refreshToken: MINTED_TOKEN,
					user: relayUser(),
				}),
			);

			const response = await handleLogout(logoutRequest());

			await expectClearedNotRevoked(response);
			expect(refreshes).toHaveLength(0);
		},
	);

	it("WHEN the API refuses the logout THEN Relay's code and requestId are logged, never the access token or the cookie", async () => {
		answer(LOGOUT_URL, () =>
			fail(403, API_ERROR_CODES.API_KEY_NOT_ALLOWED, 'Not allowed', {
				requestId: 'api-request-4',
			}),
		);

		await handleLogout(logoutRequest());

		expect(console.warn).toHaveBeenCalledTimes(1);
		expect(console.warn).toHaveBeenCalledWith('Relay auth error', {
			code: API_ERROR_CODES.API_KEY_NOT_ALLOWED,
			requestId: 'api-request-4',
		});
		const logged = JSON.stringify(vi.mocked(console.warn).mock.calls);
		expect(logged).not.toContain(STALE_BEARER.slice('Bearer '.length));
		expect(logged).not.toContain(COOKIE_TOKEN);
	});

	it('WHEN the API logs out THEN nothing is logged', async () => {
		answer(LOGOUT_URL, noContent);

		await handleLogout(logoutRequest());

		expect(console.warn).not.toHaveBeenCalled();
	});

	it('WHEN the API logout does not answer within 10 s THEN the call is aborted, nothing is refreshed and the answer is 200 { revoked: false }', async () => {
		const realTimeout = AbortSignal.timeout.bind(AbortSignal);
		const timeout = vi
			.spyOn(AbortSignal, 'timeout')
			.mockImplementation(() => realTimeout(20));
		answer(LOGOUT_URL, async () => {
			await delay('infinite');
			return noContent();
		});
		const refreshes = answer(REFRESH_URL, () =>
			ok({
				accessToken: FRESH_ACCESS,
				refreshToken: MINTED_TOKEN,
				user: relayUser(),
			}),
		);

		const response = await handleLogout(logoutRequest());

		expect(timeout).toHaveBeenCalledWith(10_000);
		await expectClearedNotRevoked(response);
		expect(refreshes).toHaveLength(0);
	});

	it('WHEN in production and the API logout fails THEN __Host-relay_rt is cleared, Secure, and the answer is 200 { revoked: false }', async () => {
		vi.stubEnv('NODE_ENV', 'production');
		answer(LOGOUT_URL, () =>
			fail(503, API_ERROR_CODES.SERVICE_UNAVAILABLE, 'Unavailable'),
		);

		const response = await handleLogout(
			logoutRequest({ cookieName: '__Host-relay_rt' }),
		);

		await expectClearedNotRevoked(response, '__Host-relay_rt');
		expect(response.headers.get('set-cookie')).toContain('Secure');
	});

	it.each([
		['missing', null],
		['another site', 'https://evil.example'],
	])(
		'WHEN the Origin is %s THEN 403 FORBIDDEN, the API is never called and the cookie is untouched',
		async (_label, origin) => {
			const logouts = answer(LOGOUT_URL, noContent);
			const refreshes = answer(REFRESH_URL, () =>
				ok({
					accessToken: FRESH_ACCESS,
					refreshToken: MINTED_TOKEN,
					user: relayUser(),
				}),
			);

			const response = await handleLogout(logoutRequest({ origin }));

			expect(response.status).toBe(403);
			expect((await response.json()).error.code).toBe(
				API_ERROR_CODES.FORBIDDEN,
			);
			expect(logouts).toHaveLength(0);
			expect(refreshes).toHaveLength(0);
			expect(response.headers.get('set-cookie')).toBeNull();
		},
	);
});
