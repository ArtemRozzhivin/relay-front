import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ROUTING_PATH } from '@/shared/config';

import { adminViewer, fakeUuid, viewer } from '@/__tests__/fixtures';
import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { AppNav } from './app-nav';

const navigation = vi.hoisted(() => ({ pathname: '/' }));
const flags = vi.hoisted(() => ({ testJobTypes: true }));

vi.mock('next/navigation', () => ({
	usePathname: () => navigation.pathname,
}));

vi.mock('@/shared/config', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/shared/config')>()),
	get TEST_JOB_TYPES_ENABLED() {
		return flags.testJobTypes;
	},
}));

function renderNav(pathname: string, who = viewer()) {
	navigation.pathname = pathname;
	return renderWithProviders(<AppNav />, {
		preloadedState: signedInState(who),
	});
}

const ADMIN_KEYS = 'Admin · API keys';

const nav = () => screen.getByRole('navigation', { name: 'Main' });
const link = (name: string) => within(nav()).getByRole('link', { name });
const currentLinks = () =>
	within(nav())
		.getAllByRole('link')
		.filter((element) => element.hasAttribute('aria-current'));

afterEach(() => {
	navigation.pathname = '/';
	flags.testJobTypes = true;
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
		expect(link('Imports')).toHaveAttribute('href', ROUTING_PATH.IMPORTS.ROOT);
		expect(link('Failed jobs')).toHaveAttribute(
			'href',
			ROUTING_PATH.FAILED_JOBS,
		);
		expect(link('Products')).toHaveAttribute('href', ROUTING_PATH.PRODUCTS);
		expect(link('Playground')).toHaveAttribute('href', ROUTING_PATH.PLAYGROUND);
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

	it('WHEN rendered THEN Imports sits right after New import', () => {
		renderNav('/');

		const labels = within(nav())
			.getAllByRole('link')
			.map((element) => element.textContent);
		expect(labels.indexOf('Imports')).toBe(labels.indexOf('New import') + 1);
	});

	it('WHEN on the new-import page THEN New import is current, not Imports', () => {
		renderNav(ROUTING_PATH.IMPORTS.NEW);

		expect(link('New import')).toHaveAttribute('aria-current', 'page');
		expect(currentLinks()).toStrictEqual([link('New import')]);
	});

	it('WHEN on the import history THEN Imports is current, not New import', () => {
		renderNav(ROUTING_PATH.IMPORTS.ROOT);

		expect(link('Imports')).toHaveAttribute('aria-current', 'page');
		expect(currentLinks()).toStrictEqual([link('Imports')]);
	});

	it('WHEN on the overview THEN only Overview is current', () => {
		renderNav(ROUTING_PATH.HOME);

		expect(currentLinks()).toStrictEqual([link('Overview')]);
	});

	it('WHEN on a page with no entry THEN no link is current', () => {
		renderNav(ROUTING_PATH.PIPELINE_DETAILS(fakeUuid()));

		expect(currentLinks()).toStrictEqual([]);
	});

	it("WHEN the viewer is USER THEN the admin API keys entry isn't rendered", () => {
		renderNav('/', viewer({ role: 'USER' }));

		expect(
			within(nav()).queryByRole('link', { name: ADMIN_KEYS }),
		).not.toBeInTheDocument();
		expect(
			within(nav())
				.getAllByRole('link')
				.map((element) => element.getAttribute('href')),
		).not.toContain(ROUTING_PATH.ADMIN.API_KEYS);
		expect(within(nav()).getAllByRole('link')).toHaveLength(9);
	});

	it('WHEN the viewer is USER THEN the Playground entry is rendered, right after Products', () => {
		renderNav('/', viewer({ role: 'USER' }));

		const hrefs = within(nav())
			.getAllByRole('link')
			.map((element) => element.getAttribute('href'));
		expect(link('Playground')).toHaveAttribute('href', ROUTING_PATH.PLAYGROUND);
		expect(hrefs.indexOf(ROUTING_PATH.PLAYGROUND)).toBe(
			hrefs.indexOf(ROUTING_PATH.PRODUCTS) + 1,
		);
	});

	it.each([
		['USER', viewer({ role: 'USER' }), 8],
		['ADMIN', adminViewer(), 9],
	])(
		'WHEN test job types are off and the viewer is %s THEN the Playground entry is not rendered and the rest are',
		(_role, who, count) => {
			flags.testJobTypes = false;

			renderNav('/', who);

			expect(
				within(nav()).queryByRole('link', { name: 'Playground' }),
			).not.toBeInTheDocument();
			expect(link('Products')).toHaveAttribute('href', ROUTING_PATH.PRODUCTS);
			expect(link('API keys')).toHaveAttribute(
				'href',
				ROUTING_PATH.SETTINGS.API_KEYS,
			);
			expect(within(nav()).getAllByRole('link')).toHaveLength(count);
		},
	);

	it('WHEN test job types are off and the address is the playground THEN no link is current', () => {
		flags.testJobTypes = false;

		renderNav(ROUTING_PATH.PLAYGROUND);

		expect(currentLinks()).toStrictEqual([]);
	});

	it('WHEN on the playground THEN Playground alone is current', () => {
		renderNav(ROUTING_PATH.PLAYGROUND);

		expect(link('Playground')).toHaveAttribute('aria-current', 'page');
		expect(currentLinks()).toStrictEqual([link('Playground')]);
	});

	it('WHEN the viewer is ADMIN THEN the admin API keys entry is rendered after the rest', () => {
		renderNav('/', adminViewer());

		expect(link(ADMIN_KEYS)).toHaveAttribute(
			'href',
			ROUTING_PATH.ADMIN.API_KEYS,
		);
		expect(within(nav()).getAllByRole('link')).toHaveLength(10);
		expect(within(nav()).getAllByRole('link').at(-1)).toBe(link(ADMIN_KEYS));
	});

	it('WHEN an admin is on the admin API keys page THEN that link alone is current', () => {
		renderNav(ROUTING_PATH.ADMIN.API_KEYS, adminViewer());

		expect(link(ADMIN_KEYS)).toHaveAttribute('aria-current', 'page');
		expect(currentLinks()).toStrictEqual([link(ADMIN_KEYS)]);
	});
});
