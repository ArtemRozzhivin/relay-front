import { afterEach, describe, expect, it, vi } from 'vitest';

import { siteOrigin } from './site';

afterEach(() => {
	vi.unstubAllEnvs();
});

describe('siteOrigin', () => {
	it('WHEN given a host THEN it is that host over https', () => {
		expect(siteOrigin('relay-front.vercel.app')?.href).toBe(
			'https://relay-front.vercel.app/',
		);
	});

	it('WHEN Vercel set its production domain THEN that domain is the origin', () => {
		vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'relay-front.vercel.app');

		expect(siteOrigin()?.href).toBe('https://relay-front.vercel.app/');
	});

	it.each([undefined, ''])(
		'WHEN the production domain is %j THEN there is no origin',
		(host) => {
			vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', host);

			expect(siteOrigin()).toBeUndefined();
		},
	);
});
