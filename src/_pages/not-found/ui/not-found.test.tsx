import { act, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { initialSessionState } from '@/entities/session';

import { apiUrl, server } from '@/shared/api/msw';
import { API_MAX_PAGE_LIMIT, API_ROUTES } from '@/shared/config';

import { settle } from '@/__tests__/async';
import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { NotFoundPage } from './not-found';

vi.mock('next/navigation', () => ({
	usePathname: () => '/no-such-page',
	useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

const DESCRIPTION =
	"The page you're looking for doesn't exist, or it was moved.";

const signedOutState = () => ({
	session: { ...initialSessionState, status: 'signed-out' as const },
});

const requests: string[] = [];

const recordRequest = ({ request }: { request: Request }): void => {
	requests.push(`${request.method} ${request.url}`);
};

afterEach(() => {
	server.events.removeListener('request:start', recordRequest);
	requests.length = 0;
});

describe('NotFoundPage', () => {
	it('WHEN it renders THEN the main landmark opens with the level-1 heading "Page not found" and the sentence under it', () => {
		renderWithProviders(<NotFoundPage />, { preloadedState: signedInState() });

		const heading = within(screen.getByRole('main')).getByRole('heading', {
			level: 1,
			name: 'Page not found',
		});
		expect(heading.nextElementSibling).toHaveTextContent(DESCRIPTION);
	});

	it('WHEN it renders THEN its one link goes back to Overview', () => {
		renderWithProviders(<NotFoundPage />, { preloadedState: signedInState() });

		const links = within(screen.getByRole('main')).getAllByRole('link');
		expect(links).toHaveLength(1);
		expect(links[0]).toHaveAccessibleName('Back to Overview');
		expect(links[0]).toHaveAttribute('href', '/');
	});

	it('WHEN the user is signed in THEN the page sits in the dashboard shell, with no navigation entry marked current', () => {
		renderWithProviders(<NotFoundPage />, { preloadedState: signedInState() });

		const nav = screen.getByRole('navigation', { name: 'Main' });
		expect(within(nav).getByRole('link', { name: 'Overview' })).toBeVisible();
		expect(
			within(nav)
				.getAllByRole('link')
				.filter((link) => link.hasAttribute('aria-current')),
		).toEqual([]);
		expect(screen.getByRole('banner')).toBeVisible();
	});

	it('WHEN the user is signed in THEN the page sends no request, and the shell asks only for its failed-jobs count and plan', async () => {
		server.events.on('request:start', recordRequest);

		renderWithProviders(<NotFoundPage />, { preloadedState: signedInState() });
		await act(settle);

		expect(requests.toSorted()).toEqual([
			`GET ${apiUrl}${API_ROUTES.BILLING.GET}`,
			`GET ${apiUrl}${API_ROUTES.JOBS.DEAD_LETTERS}?limit=${API_MAX_PAGE_LIMIT}`,
		]);
	});

	it('WHEN the visitor is signed out THEN the page shows in full without the shell, and sends no request', async () => {
		server.events.on('request:start', recordRequest);

		renderWithProviders(<NotFoundPage />, { preloadedState: signedOutState() });
		await act(settle);

		expect(
			screen.getByRole('heading', { level: 1, name: 'Page not found' }),
		).toBeVisible();
		expect(screen.getByText(DESCRIPTION)).toBeVisible();
		expect(
			screen.getByRole('link', { name: 'Back to Overview' }),
		).toHaveAttribute('href', '/');
		expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
		expect(screen.queryByRole('banner')).not.toBeInTheDocument();
		expect(requests).toEqual([]);
	});
});
