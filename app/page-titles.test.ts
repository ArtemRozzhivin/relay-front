import type { Metadata } from 'next';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/font/google', () => ({
	Geist: () => ({ variable: 'font-geist-sans' }),
	Geist_Mono: () => ({ variable: 'font-geist-mono' }),
}));

const ROUTES: Array<[string, string, () => Promise<{ metadata: Metadata }>]> = [
	['/', 'Overview', () => import('./(dashboard)/page')],
	['/jobs', 'Jobs', () => import('./(dashboard)/jobs/page')],
	['/jobs/[id]', 'Job details', () => import('./(dashboard)/jobs/[id]/page')],
	[
		'/pipelines/[id]',
		'Pipeline',
		() => import('./(dashboard)/pipelines/[id]/page'),
	],
	[
		'/imports/new',
		'New import',
		() => import('./(dashboard)/imports/new/page'),
	],
	['/imports', 'Imports', () => import('./(dashboard)/imports/page')],
	['/failed', 'Failed jobs', () => import('./(dashboard)/failed/page')],
	['/products', 'Products', () => import('./(dashboard)/products/page')],
	['/playground', 'Playground', () => import('./(dashboard)/playground/page')],
	[
		'/settings/api-keys',
		'API keys',
		() => import('./(dashboard)/settings/api-keys/page'),
	],
	['/settings', 'Account', () => import('./(dashboard)/settings/page')],
	[
		'/admin/api-keys',
		'Admin · API keys',
		() => import('./(dashboard)/admin/api-keys/page'),
	],
	['/login', 'Sign in', () => import('./(auth)/login/page')],
	['/register', 'Create an account', () => import('./(auth)/register/page')],
];

describe('page titles', () => {
	it('WHEN the root layout is read THEN it titles every page "{page} · Relay", and "Relay dashboard" without one', async () => {
		const { metadata } = await import('./layout');

		expect(metadata.title).toStrictEqual({
			default: 'Relay dashboard',
			template: '%s · Relay',
		});
	});

	it.each(ROUTES)(
		'WHEN the route file of %s is read THEN it names the page "%s"',
		async (_route, title, load) => {
			const { metadata } = await load();

			expect(metadata.title).toBe(title);
		},
	);

	it('WHEN every route file is read THEN no two pages share a title', async () => {
		const titles = await Promise.all(
			ROUTES.map(async ([, , load]) => (await load()).metadata.title),
		);

		expect(new Set(titles).size).toBe(ROUTES.length);
	});
});
