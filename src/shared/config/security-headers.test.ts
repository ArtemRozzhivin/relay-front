// @vitest-environment node
import { unstable_getResponseFromNextConfig } from 'next/experimental/testing/server';
import type { IncomingHttpHeaders } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';

import nextConfig from '../../../next.config';

const PAGE_URL = 'http://localhost:3001/jobs';
const SESSION_ROUTE_URL = 'http://localhost:3001/api/session/refresh';
const HSTS = 'max-age=63072000; includeSubDomains';

async function headersFor(
	url: string,
	requestHeaders: IncomingHttpHeaders = {},
): Promise<Headers> {
	const response = await unstable_getResponseFromNextConfig({
		url,
		nextConfig,
		headers: requestHeaders,
	});
	return response.headers;
}

afterEach(() => {
	vi.unstubAllEnvs();
});

describe('next.config headers', () => {
	it.each([PAGE_URL, SESSION_ROUTE_URL])(
		'WHEN %s is served THEN it refuses framing, MIME sniffing, plugins, a <base> and foreign form targets',
		async (url) => {
			const headers = await headersFor(url);

			expect(headers.get('Content-Security-Policy')).toBe(
				"object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
			);
			expect(headers.get('X-Frame-Options')).toBe('DENY');
			expect(headers.get('X-Content-Type-Options')).toBe('nosniff');
		},
	);

	it('WHEN any path is served THEN no Referrer-Policy is set, so same-origin POSTs keep their Origin', async () => {
		vi.stubEnv('NODE_ENV', 'production');

		const headers = await headersFor(PAGE_URL, {
			'x-forwarded-proto': 'https',
		});

		expect(headers.get('Referrer-Policy')).toBeNull();
	});

	it.each([PAGE_URL, SESSION_ROUTE_URL])(
		'WHEN a production server answers %s through a proxy that took HTTPS THEN it sends HSTS',
		async (url) => {
			vi.stubEnv('NODE_ENV', 'production');

			const headers = await headersFor(url, { 'x-forwarded-proto': 'https' });

			expect(headers.get('Strict-Transport-Security')).toBe(HSTS);
		},
	);

	it.each([
		['plain HTTP with no proxy in front', {}],
		['through a proxy that took plain HTTP', { 'x-forwarded-proto': 'http' }],
	])(
		'WHEN a production server answers %s THEN it sends no HSTS',
		async (_case, requestHeaders: IncomingHttpHeaders) => {
			vi.stubEnv('NODE_ENV', 'production');

			const headers = await headersFor(PAGE_URL, requestHeaders);

			expect(headers.get('Strict-Transport-Security')).toBeNull();
			expect(headers.get('X-Content-Type-Options')).toBe('nosniff');
		},
	);

	it('WHEN the dev server answers, even behind an HTTPS proxy, THEN it sends no HSTS', async () => {
		vi.stubEnv('NODE_ENV', 'development');

		const headers = await headersFor(PAGE_URL, {
			'x-forwarded-proto': 'https',
		});

		expect(headers.get('Strict-Transport-Security')).toBeNull();
	});
});

describe('next.config images', () => {
	it('WHEN the app is configured THEN the image optimizer, /_next/image, is off', () => {
		expect(nextConfig.images?.unoptimized).toBe(true);
	});
});
