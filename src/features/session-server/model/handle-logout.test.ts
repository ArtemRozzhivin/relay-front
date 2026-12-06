// @vitest-environment node
import { NextRequest } from 'next/server';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiUrl, appUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ERROR_CODES, API_ROUTES, SESSION_ROUTES } from '@/shared/config';

import { fakeAccessToken } from '@/__tests__/fixtures';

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

function expectClearedNoContent(response: Response, cookieName = 'relay_rt') {
	expect(response.status).toBe(204);
	expect(response.body).toBeNull();
	const setCookie = response.headers.get('set-cookie') ?? '';
	expect(setCookie.startsWith(`${cookieName}=;`)).toBe(true);
	expect(setCookie).toContain('Max-Age=0');
	expect(setCookie).toContain('HttpOnly');
	expect(setCookie).toContain('SameSite=lax');
	expect(setCookie).toContain('Path=/');
}

afterEach(() => {
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
});

describe('handleLogout', () => {
	it("WHEN the API logs out THEN the browser's Authorization is forwarded, the cookie is cleared and the answer is 204", async () => {
		const logouts = answer(LOGOUT_URL, noContent);
		const refreshes = answer(REFRESH_URL, () =>
			ok({ accessToken: FRESH_ACCESS, refreshToken: MINTED_TOKEN }),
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
			ok({ accessToken: FRESH_ACCESS, refreshToken: MINTED_TOKEN }),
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
			ok({ accessToken: FRESH_ACCESS, refreshToken: MINTED_TOKEN }),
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
			ok({ accessToken: FRESH_ACCESS, refreshToken: MINTED_TOKEN }),
		);

		const response = await handleLogout(logoutRequest({ authorization: null }));

		expectClearedNoContent(response);
		expect(refreshes).toHaveLength(1);
		expect(logouts).toHaveLength(1);
		expect(logouts[0].headers.get('Authorization')).toBe(
			`Bearer ${FRESH_ACCESS}`,
		);
	});

	it('WHEN the access token has expired and there is no cookie THEN nothing is refreshed and the answer is still 204', async () => {
		answer(LOGOUT_URL, () =>
			fail(401, API_ERROR_CODES.UNAUTHORIZED, 'Unauthorized'),
		);
		const refreshes = answer(REFRESH_URL, () =>
			ok({ accessToken: FRESH_ACCESS, refreshToken: MINTED_TOKEN }),
		);

		const response = await handleLogout(logoutRequest({ cookie: null }));

		expectClearedNoContent(response);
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
		['the refresh gets no answer', () => HttpResponse.error()],
	])(
		'WHEN the access token has expired and %s THEN no second logout is sent, the cookie is cleared and the answer is 204',
		async (_label, refresh) => {
			const logouts = answer(LOGOUT_URL, () =>
				fail(401, API_ERROR_CODES.UNAUTHORIZED, 'Unauthorized'),
			);
			answer(REFRESH_URL, refresh);

			const response = await handleLogout(logoutRequest());

			expectClearedNoContent(response);
			expect(logouts).toHaveLength(1);
		},
	);

	it.each([
		['is down', () => HttpResponse.error()],
		[
			'answers 500',
			() => fail(500, API_ERROR_CODES.INTERNAL_ERROR, 'Internal server error'),
		],
		[
			'refuses an API key with 403',
			() => fail(403, API_ERROR_CODES.API_KEY_NOT_ALLOWED, 'Not allowed'),
		],
		[
			'rate limits the logout',
			() => fail(429, API_ERROR_CODES.TOO_MANY_REQUESTS, 'Too many'),
		],
	])(
		'WHEN the API %s THEN nothing is refreshed, the cookie is cleared and the answer is 204',
		async (_label, logout) => {
			answer(LOGOUT_URL, logout);
			const refreshes = answer(REFRESH_URL, () =>
				ok({ accessToken: FRESH_ACCESS, refreshToken: MINTED_TOKEN }),
			);

			const response = await handleLogout(logoutRequest());

			expectClearedNoContent(response);
			expect(refreshes).toHaveLength(0);
		},
	);

	it.each([
		['missing', null],
		['another site', 'https://evil.example'],
	])(
		'WHEN the Origin is %s THEN 403 FORBIDDEN, the API is never called and the cookie is untouched',
		async (_label, origin) => {
			const logouts = answer(LOGOUT_URL, noContent);
			const refreshes = answer(REFRESH_URL, () =>
				ok({ accessToken: FRESH_ACCESS, refreshToken: MINTED_TOKEN }),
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
