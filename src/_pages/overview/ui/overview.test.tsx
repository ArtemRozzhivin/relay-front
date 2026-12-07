import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ROUTING_PATH } from '@/shared/config';

import { OverviewPage } from './overview';

describe('OverviewPage', () => {
	it('WHEN opened THEN the quick actions link to New import and Products', () => {
		render(<OverviewPage />);

		const quickActions = screen.getByRole('region', { name: 'Quick actions' });
		expect(
			within(quickActions).getByRole('link', { name: 'New import' }),
		).toHaveAttribute('href', ROUTING_PATH.IMPORTS.NEW);
		expect(
			within(quickActions).getByRole('link', { name: 'Products' }),
		).toHaveAttribute('href', ROUTING_PATH.PRODUCTS);
	});

	it('WHEN opened THEN it shows the heading and the quick actions only: no made-up figures or empty cards', () => {
		render(<OverviewPage />);

		expect(
			screen.getByRole('heading', { level: 1, name: 'Overview' }),
		).toBeVisible();
		expect(screen.getAllByRole('link')).toHaveLength(2);
		expect(screen.getAllByRole('region')).toHaveLength(1);
		expect(screen.queryByText(/\d/)).not.toBeInTheDocument();
	});
});
