import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ROUTING_PATH } from '@/shared/config';

import { adminViewer, fakeUuid, viewer } from '@/__tests__/fixtures';
import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { AppNav } from './app-nav';

const navigation = vi.hoisted(() => ({ pathname: '/' }));

vi.mock('next/navigation', () => ({
	usePathname: () => navigation.pathname,
}));

vi.mock('../config', async (importOriginal) => {
	const config = await importOriginal<typeof import('../config')>();
	const { Shield } = await import('lucide-react');
	const { ROUTING_PATH: routes } = await import('@/shared/config');

	return {
		...config,
		NAV_ITEMS: [
			...config.NAV_ITEMS,
			{
				label: 'Admin keys',
				href: routes.ADMIN.API_KEYS,
				icon: Shield,
				roles: ['ADMIN'],
			},
		],
	};
});

function renderNav(pathname: string, who = viewer()) {
	navigation.pathname = pathname;
	return renderWithProviders(<AppNav />, {
		preloadedState: signedInState(who),
	});
}

const nav = () => screen.getByRole('navigation', { name: 'Main' });
const link = (name: string) => within(nav()).getByRole('link', { name });
const currentLinks = () =>
	within(nav())
		.getAllByRole('link')
		.filter((element) => element.hasAttribute('aria-current'));

afterEach(() => {
	navigation.pathname = '/';
});

describe('AppNav', () => {
	it('WHEN rendered THEN every entry links to its route', () => {
		renderNav('/');

		expect(link('Overview')).toHaveAttribute('href', ROUTING_PATH.HOME);
		expect(link('Jobs')).toHaveAttribute('href', ROUTING_PATH.JOBS);
		expect(link('New import')).toHaveAttribute(
			'href',
			ROUTING_PATH.IMPORTS.NEW,
		);
		expect(link('Failed jobs')).toHaveAttribute(
			'href',
			ROUTING_PATH.FAILED_JOBS,
		);
		expect(link('Products')).toHaveAttribute('href', ROUTING_PATH.PRODUCTS);
		expect(link('API keys')).toHaveAttribute(
			'href',
			ROUTING_PATH.SETTINGS.API_KEYS,
		);
		expect(link('Account')).toHaveAttribute('href', ROUTING_PATH.SETTINGS.ROOT);
	});

	it('WHEN on an entry\'s own page THEN that link alone has aria-current="page"', () => {
		renderNav(ROUTING_PATH.JOBS);

		expect(link('Jobs')).toHaveAttribute('aria-current', 'page');
		expect(currentLinks()).toStrictEqual([link('Jobs')]);
	});

	it('WHEN on a page below an entry THEN that link alone has aria-current="true"', () => {
		renderNav(ROUTING_PATH.JOB_DETAILS(fakeUuid()));

		expect(link('Jobs')).toHaveAttribute('aria-current', 'true');
		expect(currentLinks()).toStrictEqual([link('Jobs')]);
	});

	it('WHEN on the API keys page THEN API keys is current, not Account', () => {
		renderNav(ROUTING_PATH.SETTINGS.API_KEYS);

		expect(currentLinks()).toStrictEqual([link('API keys')]);
	});

	it('WHEN on the overview THEN only Overview is current', () => {
		renderNav(ROUTING_PATH.HOME);

		expect(currentLinks()).toStrictEqual([link('Overview')]);
	});

	it('WHEN on a page with no entry THEN no link is current', () => {
		renderNav(ROUTING_PATH.PIPELINE_DETAILS(fakeUuid()));

		expect(currentLinks()).toStrictEqual([]);
	});

	it("WHEN the viewer is USER THEN an entry with roles: ['ADMIN'] isn't rendered", () => {
		renderNav('/', viewer({ role: 'USER' }));

		expect(
			within(nav()).queryByRole('link', { name: 'Admin keys' }),
		).not.toBeInTheDocument();
		expect(within(nav()).getAllByRole('link')).toHaveLength(7);
	});

	it("WHEN the viewer is ADMIN THEN the entry with roles: ['ADMIN'] is rendered", () => {
		renderNav('/', adminViewer());

		expect(link('Admin keys')).toHaveAttribute(
			'href',
			ROUTING_PATH.ADMIN.API_KEYS,
		);
	});
});
