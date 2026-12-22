import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiUrl, ok, server } from '@/shared/api/msw';
import { API_ROUTES, ROUTING_PATH } from '@/shared/config';

import { settle } from '@/__tests__/async';
import {
	adminViewer,
	deadLetterCounts,
	fakeUuid,
	viewer,
} from '@/__tests__/fixtures';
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

const ADMIN_KEYS = 'All API keys';

function answerCounts(
	byErrorCode: Parameters<typeof deadLetterCounts>[0],
): string[] {
	const reads: string[] = [];
	server.use(
		http.get(
			`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTER_COUNTS}`,
			({ request }) => {
				reads.push(new URL(request.url).search);
				return ok(deadLetterCounts(byErrorCode));
			},
		),
	);
	return reads;
}

const nav = () => screen.getByRole('navigation', { name: 'Main' });
const link = (name: string) => within(nav()).getByRole('link', { name });
const menuButton = () => within(nav()).getByRole('button', { name: 'Menu' });
const entries = () =>
	document.getElementById(menuButton().getAttribute('aria-controls') ?? '');
const group = (name: string) => within(nav()).getByRole('list', { name });
const labelsIn = (element: HTMLElement) =>
	within(element)
		.getAllByRole('link')
		.map((link) => link.textContent);
const currentLinks = () =>
	within(nav())
		.getAllByRole('link')
		.filter((element) => element.hasAttribute('aria-current'));

// After React's root listener, so a link sees the click as the browser would; jsdom can't navigate.
const stopNavigation = (event: Event): void => {
	event.preventDefault();
};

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
		expect(link('Pipelines')).toHaveAttribute('href', ROUTING_PATH.PIPELINES);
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
		expect(link('Billing')).toHaveAttribute(
			'href',
			ROUTING_PATH.SETTINGS.BILLING,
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

	it('WHEN on the billing page THEN Billing is current, not Account', () => {
		renderNav(ROUTING_PATH.SETTINGS.BILLING);

		expect(link('Billing')).toHaveAttribute('aria-current', 'page');
		expect(currentLinks()).toStrictEqual([link('Billing')]);
	});

	it('WHEN rendered THEN Overview, Pipelines, Jobs and Failed jobs come first, then the Catalogue, Developers and Settings groups, each a list named by its label', () => {
		renderNav('/', viewer({ role: 'USER' }));

		expect(labelsIn(nav()).slice(0, 4)).toStrictEqual([
			'Overview',
			'Pipelines',
			'Jobs',
			'Failed jobs',
		]);
		expect(labelsIn(group('Catalogue'))).toStrictEqual([
			'Products',
			'Imports',
			'New import',
		]);
		expect(labelsIn(group('Developers'))).toStrictEqual([
			'Playground',
			'API keys',
		]);
		expect(labelsIn(group('Settings'))).toStrictEqual(['Billing', 'Account']);
		expect(
			within(nav()).queryByRole('list', { name: 'Admin' }),
		).not.toBeInTheDocument();
	});

	it('WHEN jobs have failed for good THEN Failed jobs carries their count, read out after its name', async () => {
		const reads = answerCounts({ ATTEMPTS_EXHAUSTED: 2 });

		renderNav('/');

		expect(
			await within(nav()).findByRole('link', { name: /^Failed jobs\s?, 2$/ }),
		).toHaveAttribute('href', ROUTING_PATH.FAILED_JOBS);
		expect(reads).toStrictEqual(['']);
	});

	it("WHEN more failed jobs wait than a page of the list holds THEN the count is Relay's exact total, with no page read", async () => {
		const listReads = vi.fn();
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTERS}`, () => {
				listReads();
				return undefined;
			}),
		);
		answerCounts({ TERMINAL_FAILURE: 1200, DELIVERY_ABANDONED: 34 });

		renderNav('/');

		expect(
			await within(nav()).findByRole('link', {
				name: /^Failed jobs\s?, 1,234$/,
			}),
		).toBeVisible();
		expect(listReads).not.toHaveBeenCalled();
	});

	it('WHEN no job has failed for good THEN Failed jobs carries no count', async () => {
		renderNav('/');
		await act(settle);

		expect(link('Failed jobs')).toHaveTextContent(/^Failed jobs$/);
	});

	it('WHEN rendered THEN Pipelines sits right after Overview', () => {
		renderNav('/');

		const labels = within(nav())
			.getAllByRole('link')
			.map((element) => element.textContent);
		expect(labels.indexOf('Pipelines')).toBe(labels.indexOf('Overview') + 1);
	});

	it('WHEN on the pipelines list THEN Pipelines alone is current, as the page', () => {
		renderNav(ROUTING_PATH.PIPELINES);

		expect(link('Pipelines')).toHaveAttribute('aria-current', 'page');
		expect(currentLinks()).toStrictEqual([link('Pipelines')]);
	});

	it('WHEN on a pipeline THEN Pipelines alone is current, as the page above it', () => {
		renderNav(ROUTING_PATH.PIPELINE_DETAILS(fakeUuid()));

		expect(link('Pipelines')).toHaveAttribute('aria-current', 'true');
		expect(currentLinks()).toStrictEqual([link('Pipelines')]);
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
		renderNav('/no-such-page');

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
		expect(within(nav()).getAllByRole('link')).toHaveLength(11);
	});

	it('WHEN the viewer is USER THEN the Playground entry is rendered, first in Developers', () => {
		renderNav('/', viewer({ role: 'USER' }));

		expect(link('Playground')).toHaveAttribute('href', ROUTING_PATH.PLAYGROUND);
		expect(labelsIn(group('Developers'))[0]).toBe('Playground');
	});

	it.each([
		['USER', viewer({ role: 'USER' }), 10],
		['ADMIN', adminViewer(), 11],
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
		expect(within(nav()).getAllByRole('link')).toHaveLength(12);
		expect(within(nav()).getAllByRole('link').at(-1)).toBe(link(ADMIN_KEYS));
		expect(labelsIn(group('Admin'))).toStrictEqual([ADMIN_KEYS]);
	});

	it('WHEN an admin is on the admin API keys page THEN that link alone is current', () => {
		renderNav(ROUTING_PATH.ADMIN.API_KEYS, adminViewer());

		expect(link(ADMIN_KEYS)).toHaveAttribute('aria-current', 'page');
		expect(currentLinks()).toStrictEqual([link(ADMIN_KEYS)]);
	});

	describe('below md, behind the Menu button', () => {
		beforeEach(() => {
			document.addEventListener('click', stopNavigation);
		});

		afterEach(() => {
			document.removeEventListener('click', stopNavigation);
		});

		it('WHEN rendered THEN the list is collapsed below md and shown from md up, and the button, inside the landmark, says so and points at it', () => {
			renderNav('/');

			expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
			expect(entries()).toContainElement(link('Overview'));
			expect(menuButton()).toHaveClass('md:hidden');
			expect(entries()).toHaveClass('hidden', 'md:flex', 'flex-col');
		});

		it('WHEN the button is pressed with Enter THEN the list opens; WHEN pressed again with Space THEN it closes', async () => {
			const user = userEvent.setup();
			renderNav('/');

			menuButton().focus();
			await user.keyboard('{Enter}');

			expect(menuButton()).toHaveAttribute('aria-expanded', 'true');
			expect(entries()).toHaveClass('flex');
			expect(entries()).not.toHaveClass('hidden');

			await user.keyboard(' ');

			expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
			expect(entries()).toHaveClass('hidden');
		});

		it('WHEN an entry is chosen from the open list THEN it closes', async () => {
			const user = userEvent.setup();
			renderNav('/');
			await user.click(menuButton());

			await user.click(link('Jobs'));

			expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
			expect(entries()).toHaveClass('hidden');
		});

		it('WHEN the page changes while the list is open (Back, Forward, a link elsewhere) THEN it closes', async () => {
			const user = userEvent.setup();
			const { rerender } = renderNav('/');
			await user.click(menuButton());

			navigation.pathname = ROUTING_PATH.JOBS;
			rerender(<AppNav />);

			expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
			expect(entries()).toHaveClass('hidden');
		});
	});
});
