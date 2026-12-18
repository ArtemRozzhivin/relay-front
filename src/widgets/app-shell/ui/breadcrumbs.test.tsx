import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ROUTING_PATH } from '@/shared/config';

import { fakeUuid } from '@/__tests__/fixtures';

import { Breadcrumbs } from './breadcrumbs';

const navigation = vi.hoisted(() => ({ pathname: '/' }));

vi.mock('next/navigation', () => ({
	usePathname: () => navigation.pathname,
}));

afterEach(() => {
	navigation.pathname = '/';
});

describe('Breadcrumbs', () => {
	it('WHEN on a job THEN a Breadcrumb landmark links back to Jobs and marks the job as the current page', () => {
		navigation.pathname = ROUTING_PATH.JOB_DETAILS(fakeUuid());

		render(<Breadcrumbs />);

		const trail = screen.getByRole('navigation', { name: 'Breadcrumb' });
		expect(within(trail).getByRole('link', { name: 'Jobs' })).toHaveAttribute(
			'href',
			ROUTING_PATH.JOBS,
		);
		expect(within(trail).getByText('Job details')).toHaveAttribute(
			'aria-current',
			'page',
		);
	});

	it('WHEN on Billing THEN Settings stands before it as text, not a link', () => {
		navigation.pathname = ROUTING_PATH.SETTINGS.BILLING;

		render(<Breadcrumbs />);

		const trail = screen.getByRole('navigation', { name: 'Breadcrumb' });
		expect(within(trail).queryByRole('link')).not.toBeInTheDocument();
		expect(within(trail).getByRole('list')).toHaveTextContent(
			/^Settings\/Billing$/,
		);
	});

	it('WHEN on a top-level page THEN nothing renders', () => {
		navigation.pathname = ROUTING_PATH.PRODUCTS;

		const { container } = render(<Breadcrumbs />);

		expect(container).toBeEmptyDOMElement();
	});
});
