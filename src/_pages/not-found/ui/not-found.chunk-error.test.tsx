import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ROUTING_PATH } from '@/shared/config';

import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { NotFoundPage } from './not-found';

// Vitest resolves next/dynamic to the Pages Router's loader; the App Router ships this one.
vi.mock('next/dynamic', async () => ({
	default: (await import('next/dist/shared/lib/app-dynamic')).default,
}));

vi.mock('next/navigation', () => ({
	usePathname: () => '/no-such-page',
	useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

vi.mock('@/widgets/app-shell', () => {
	throw new Error('Failed to load chunk');
});

function expectThePageWithoutTheShell(): void {
	expect(
		screen.getByRole('heading', { level: 1, name: 'Page not found' }),
	).toBeVisible();
	expect(
		screen.getByRole('link', { name: 'Back to Overview' }),
	).toHaveAttribute('href', ROUTING_PATH.HOME);
	expect(screen.queryByRole('banner')).not.toBeInTheDocument();
	expect(
		screen.queryByRole('navigation', { name: 'Main' }),
	).not.toBeInTheDocument();
}

describe('NotFoundPage · the shell chunk fails to load', () => {
	it('WHEN the user is signed in and the shell fails to load THEN the page shows without it, and so does the next 404 in the tab', async () => {
		const first = renderWithProviders(<NotFoundPage />, {
			preloadedState: signedInState(),
		});

		await screen.findByRole('main');
		expectThePageWithoutTheShell();
		expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument();

		first.unmount();
		renderWithProviders(<NotFoundPage />, { preloadedState: signedInState() });

		await screen.findByRole('main');
		expectThePageWithoutTheShell();
	});
});
