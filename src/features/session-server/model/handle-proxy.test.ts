// @vitest-environment node
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { appUrl } from '@/shared/api/msw';
import { ROUTING_PATH } from '@/shared/config';

import { fakeUuid } from '@/__tests__/fixtures';

import { config, proxy } from '../../../../proxy';
import { handleProxy } from './handle-proxy';

function requestWithMode(
	path: string,
	fetchMode: string | null,
	cookie?: string,
	cookieName = 'relay_rt',
): NextRequest {
	const headers = new Headers();
	if (fetchMode !== null) headers.set('Sec-Fetch-Mode', fetchMode);
	if (cookie !== undefined) headers.set('Cookie', `${cookieName}=${cookie}`);
	return new NextRequest(`${appUrl}${path}`, { headers });
}

const pageRequest = (
	path: string,
	cookie?: string,
	cookieName?: string,
): NextRequest => requestWithMode(path, 'navigate', cookie, cookieName);

afterEach(() => {
	vi.unstubAllEnvs();
});

describe('handleProxy', () => {
	it('WHEN a dashboard path is opened without relay_rt THEN 307 to /login with the path and query as an encoded next', () => {
		const response = handleProxy(
			pageRequest(`${ROUTING_PATH.JOBS}?status=FAILED`),
		);

		expect(response.status).toBe(307);
		expect(response.headers.get('Location')).toBe(
			`${appUrl}/login?next=%2Fjobs%3Fstatus%3DFAILED`,
		);
	});

	it('WHEN the root is opened without relay_rt THEN 307 to /login?next=%2F', () => {
		const response = handleProxy(pageRequest(ROUTING_PATH.HOME));

		expect(response.headers.get('Location')).toBe(`${appUrl}/login?next=%2F`);
	});

	it('WHEN relay_rt is empty THEN it counts as absent', () => {
		const response = handleProxy(pageRequest(ROUTING_PATH.PRODUCTS, ''));

		expect(response.status).toBe(307);
	});

	it('WHEN relay_rt is present THEN the request goes on, unredirected, and no cookie is written', () => {
		const response = handleProxy(pageRequest(ROUTING_PATH.JOBS, 'any-token'));

		expect(response.headers.get('Location')).toBeNull();
		expect(response.headers.get('x-middleware-next')).toBe('1');
		expect(response.headers.get('set-cookie')).toBeNull();
	});

	it('WHEN in production only a bare relay_rt is sent THEN it counts as absent and the proxy redirects', () => {
		vi.stubEnv('NODE_ENV', 'production');

		const response = handleProxy(pageRequest(ROUTING_PATH.JOBS, 'any-token'));

		expect(response.status).toBe(307);
	});

	it('WHEN in production __Host-relay_rt is present THEN the request goes on', () => {
		vi.stubEnv('NODE_ENV', 'production');

		const response = handleProxy(
			pageRequest(ROUTING_PATH.JOBS, 'any-token', '__Host-relay_rt'),
		);

		expect(response.headers.get('Location')).toBeNull();
		expect(response.headers.get('x-middleware-next')).toBe('1');
	});

	it.each(['cors', 'no-cors', 'same-origin'])(
		'WHEN a request without relay_rt is not a page load (Sec-Fetch-Mode %s) THEN it goes on and nothing is written',
		(fetchMode) => {
			const response = handleProxy(
				requestWithMode(ROUTING_PATH.JOB_DETAILS(fakeUuid()), fetchMode),
			);

			expect(response.headers.get('Location')).toBeNull();
			expect(response.headers.get('x-middleware-next')).toBe('1');
			expect(response.headers.get('set-cookie')).toBeNull();
		},
	);

	it('WHEN a page load without relay_rt has Sec-Fetch-Mode navigate THEN 307 to /login', () => {
		const response = handleProxy(
			requestWithMode(ROUTING_PATH.JOBS, 'navigate'),
		);

		expect(response.status).toBe(307);
		expect(response.headers.get('Location')).toBe(
			`${appUrl}/login?next=%2Fjobs`,
		);
	});

	it('WHEN a request without relay_rt has no Sec-Fetch-Mode, as from an old browser THEN 307 to /login', () => {
		const response = handleProxy(requestWithMode(ROUTING_PATH.JOBS, null));

		expect(response.status).toBe(307);
		expect(response.headers.get('Location')).toBe(
			`${appUrl}/login?next=%2Fjobs`,
		);
	});

	it('WHEN the root proxy runs THEN it delegates to handleProxy', () => {
		const response = proxy(pageRequest(ROUTING_PATH.FAILED_JOBS));

		expect(response.headers.get('Location')).toBe(
			`${appUrl}/login?next=%2Ffailed`,
		);
	});
});

describe('proxy matcher', () => {
	it.each([
		ROUTING_PATH.HOME,
		ROUTING_PATH.JOBS,
		`${ROUTING_PATH.JOBS}?status=FAILED`,
		ROUTING_PATH.JOB_DETAILS(fakeUuid()),
		ROUTING_PATH.SETTINGS.API_KEYS,
		'/login-help',
		'/registered',
	])('WHEN %s is requested THEN the proxy runs', (path) => {
		expect(
			unstable_doesMiddlewareMatch({ config, url: `${appUrl}${path}` }),
		).toBe(true);
	});

	it.each([
		'/login',
		'/login?next=%2Fjobs',
		'/login/',
		'/register',
		'/api/session/refresh',
		'/_next/static/chunks/main.js',
		'/samples/catalog.csv',
		'/favicon.ico',
	])('WHEN %s is requested THEN the proxy is skipped', (path) => {
		expect(
			unstable_doesMiddlewareMatch({ config, url: `${appUrl}${path}` }),
		).toBe(false);
	});
});
