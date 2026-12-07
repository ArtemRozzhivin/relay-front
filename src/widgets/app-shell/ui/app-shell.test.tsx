import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ROUTING_PATH } from '@/shared/config';

import { viewer } from '@/__tests__/fixtures';
import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { AppShell } from './app-shell';

vi.mock('next/navigation', () => ({
	usePathname: () => ROUTING_PATH.JOBS,
	useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

describe('AppShell', () => {
	it('WHEN a viewer is signed in THEN the page sits beside the navigation, under a header with the connection status and the user menu', () => {
		const me = viewer({ email: 'seller@example.com' });

		renderWithProviders(
			<AppShell>
				<main>Jobs page</main>
			</AppShell>,
			{ preloadedState: signedInState(me) },
		);

		expect(screen.getByRole('main')).toHaveTextContent('Jobs page');
		expect(screen.getByRole('link', { name: 'Relay' })).toHaveAttribute(
			'href',
			ROUTING_PATH.HOME,
		);
		expect(
			screen.getByRole('navigation', { name: 'Main' }),
		).toBeInTheDocument();
		expect(screen.getByRole('link', { name: 'Jobs' })).toHaveAttribute(
			'aria-current',
			'page',
		);
		expect(screen.getByRole('banner')).toContainElement(
			screen.getByRole('status'),
		);
		expect(screen.getByRole('banner')).toContainElement(
			screen.getByRole('button', { name: 'seller@example.com' }),
		);
	});
});
