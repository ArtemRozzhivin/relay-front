import { renderToString } from 'react-dom/server';
import { Provider } from 'react-redux';
import { screen, within } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { makeStore } from '@/app/store';

import { initialSessionState } from '@/entities/session';

import { SITE_STATEMENT } from '@/shared/config';

import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { AUTH_SHELL_COPY } from '../config';
import { AuthShell } from './auth-shell';

const router = vi.hoisted(() => ({
	replace: vi.fn<(href: string) => void>(),
	push: vi.fn<(href: string) => void>(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => router }));

const signedOutState = {
	session: { ...initialSessionState, status: 'signed-out' as const },
};

const shell = (
	<AuthShell title="Sign in">
		<button type="button">Continue</button>
	</AuthShell>
);

function renderShell(
	options: Parameters<typeof renderWithProviders>[1] = {
		preloadedState: signedOutState,
	},
) {
	return renderWithProviders(shell, options);
}

afterEach(() => {
	router.replace.mockReset();
});

describe('AuthShell', () => {
	it('WHEN it wraps a page THEN one main landmark holds the logo, what Relay does, the title as the level-1 heading and the page', () => {
		renderShell();

		const main = screen.getByRole('main');
		expect(within(main).getByText('Relay')).toBeInTheDocument();
		expect(within(main).getAllByText(SITE_STATEMENT).length).toBeGreaterThan(0);
		expect(
			within(main).getByRole('heading', { level: 1, name: 'Sign in' }),
		).toBeInTheDocument();
		expect(
			within(main).getByRole('button', { name: 'Continue' }),
		).toBeVisible();
	});

	it('WHEN the brand panel shows THEN it lists what happens after sign-in, in the track’s order', () => {
		renderShell();

		expect(
			within(screen.getByRole('list')).getAllByRole('listitem'),
		).toHaveLength(3);
		expect(screen.getByRole('list')).toHaveTextContent(
			/^Import a catalogue from a CSVAI fills in categories, tags and descriptionsWatch every job live$/,
		);
	});

	it('WHEN the drawing renders THEN screen readers skip it', () => {
		const { container } = renderShell();

		const drawings = container.querySelectorAll('svg');
		expect(drawings.length).toBeGreaterThan(0);
		for (const svg of drawings) {
			expect(svg.closest('[aria-hidden="true"]')).not.toBeNull();
		}
	});

	it('WHEN the statement is shown twice, small above the form and large in the panel THEN only one shows at any width', () => {
		renderShell();

		const [small, large] = screen.getAllByText(SITE_STATEMENT);
		expect(small).toHaveClass('lg:hidden');
		expect(large.closest('.hidden')).toHaveClass('lg:flex');
	});

	it('WHEN the session is not known yet THEN the title and the panel show, and the loader holds the page’s place', () => {
		renderShell({ preloadedState: signedOutState, startupSettled: false });

		expect(
			screen.getByRole('heading', { level: 1, name: 'Sign in' }),
		).toBeVisible();
		expect(screen.getByRole('list')).toBeInTheDocument();
		expect(screen.getByRole('status')).toHaveTextContent('Loading...');
		expect(
			screen.queryByRole('button', { name: 'Continue' }),
		).not.toBeInTheDocument();
	});

	it('WHEN a signed-in tab opens it THEN it is sent on, and the page never renders under the title', () => {
		renderShell({
			preloadedState: signedInState(),
			searchParams: { next: '/jobs' },
		});

		expect(router.replace).toHaveBeenCalledExactlyOnceWith('/jobs');
		expect(
			screen.getByRole('heading', { level: 1, name: 'Sign in' }),
		).toBeVisible();
		expect(
			screen.queryByRole('button', { name: 'Continue' }),
		).not.toBeInTheDocument();
	});

	it('WHEN it renders on the server THEN the HTML holds the title, the statement and the facts, with the loader in place of the page', () => {
		const html = renderToString(
			<NuqsTestingAdapter>
				<Provider store={makeStore()}>{shell}</Provider>
			</NuqsTestingAdapter>,
		);

		expect(html).toMatch(/<h1[^>]*>Sign in<\/h1>/);
		expect(html).toContain(SITE_STATEMENT);
		for (const fact of AUTH_SHELL_COPY.facts) expect(html).toContain(fact);
		expect(html).toContain('Loading');
		expect(html).not.toContain('Continue');
	});
});
