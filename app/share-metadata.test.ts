import type { Metadata } from 'next';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	PAGE_DESCRIPTIONS,
	ROUTING_PATH,
	SITE_NAME,
	SITE_STATEMENT,
} from '@/shared/config';

vi.mock('next/font/google', () => ({
	Instrument_Sans: () => ({ variable: 'font-instrument-sans' }),
	Geist_Mono: () => ({ variable: 'font-geist-mono' }),
}));

afterEach(() => {
	vi.unstubAllEnvs();
	vi.resetModules();
});

describe('metadata for shared links', () => {
	it('WHEN the root layout is read THEN every page shares as Relay, with its statement and a large image', async () => {
		const { metadata } = await import('./layout');

		expect(metadata.description).toBe(SITE_STATEMENT);
		expect(metadata.openGraph).toStrictEqual({
			siteName: SITE_NAME,
			type: 'website',
		});
		expect(metadata.twitter).toStrictEqual({ card: 'summary_large_image' });
	});

	it('WHEN Vercel built it for production THEN links resolve against the production domain', async () => {
		vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'relay-front.vercel.app');

		const { metadata } = await import('./layout');

		expect(String(metadata.metadataBase)).toBe(
			'https://relay-front.vercel.app/',
		);
	});

	it('WHEN built anywhere else THEN no base is set, and Next falls back on its own', async () => {
		vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', undefined);

		const { metadata } = await import('./layout');

		expect(metadata.metadataBase).toBeUndefined();
	});

	it.each([
		['./(auth)/login/page', PAGE_DESCRIPTIONS.LOGIN, ROUTING_PATH.LOGIN],
		[
			'./(auth)/register/page',
			PAGE_DESCRIPTIONS.REGISTER,
			ROUTING_PATH.REGISTER,
		],
	])(
		'WHEN %s is read THEN it has its own description, and its address without a query is canonical',
		async (file, description, canonical) => {
			const { metadata } = (await import(/* @vite-ignore */ file)) as {
				metadata: Metadata;
			};

			expect(metadata.description).toBe(description);
			expect(metadata.alternates).toStrictEqual({ canonical });
		},
	);

	it('WHEN the descriptions are read THEN no two pages share one, and none repeats the site default', () => {
		const descriptions = [SITE_STATEMENT, ...Object.values(PAGE_DESCRIPTIONS)];

		expect(new Set(descriptions).size).toBe(descriptions.length);
	});
});
