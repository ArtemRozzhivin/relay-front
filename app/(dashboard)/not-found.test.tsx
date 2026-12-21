import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { PAGE_TITLES, ROUTING_PATH } from '@/shared/config';

import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import DashboardLayout from './layout';
import NotFound from './not-found';

vi.mock('next/navigation', () => ({
	usePathname: () => ROUTING_PATH.PLAYGROUND,
	useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

describe('dashboard not-found', () => {
	it('WHEN a dashboard page calls notFound() THEN the not-found page shows inside the dashboard layout, under one sidebar and one top bar', () => {
		renderWithProviders(
			<DashboardLayout>
				<NotFound />
			</DashboardLayout>,
			{ preloadedState: signedInState() },
		);

		expect(screen.getAllByRole('navigation', { name: 'Main' })).toHaveLength(1);
		expect(screen.getAllByRole('banner')).toHaveLength(1);
		const main = screen.getByRole('main');
		expect(
			within(main).getByRole('heading', {
				level: 1,
				name: PAGE_TITLES.NOT_FOUND,
			}),
		).toBeVisible();
		expect(
			within(main).getByRole('link', { name: 'Back to Overview' }),
		).toHaveAttribute('href', ROUTING_PATH.HOME);
	});
});
