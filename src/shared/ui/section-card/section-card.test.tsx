import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SectionCard } from './section-card';

describe('SectionCard', () => {
	it('WHEN rendered THEN it is a region named by its level-2 title, holding the description, the status, the action and the content', () => {
		render(
			<SectionCard
				headingId="usage"
				title="Using your key"
				description="Send it in this header."
				status={<span>Running</span>}
				action={<button type="button">Copy</button>}
			>
				<p>Body</p>
			</SectionCard>,
		);

		const region = screen.getByRole('region', { name: 'Using your key' });
		expect(
			within(region).getByRole('heading', { level: 2, name: 'Using your key' }),
		).toHaveAttribute('id', 'usage');
		expect(within(region).getByText('Send it in this header.')).toBeVisible();
		expect(within(region).getByText('Running')).toBeVisible();
		expect(within(region).getByRole('button', { name: 'Copy' })).toBeVisible();
		expect(within(region).getByText('Body')).toBeVisible();
	});

	it('WHEN rendered THEN the region is itself the panel, its header ruled off from a padded body', () => {
		render(
			<SectionCard
				headingId="actions"
				title="Quick actions"
				className="lg:w-96"
				contentClassName="gap-6"
			>
				<p>Body</p>
			</SectionCard>,
		);

		const region = screen.getByRole('region', { name: 'Quick actions' });
		expect(region).toHaveAttribute('data-slot', 'panel');
		expect(region).toHaveClass('rounded-lg', 'border', 'lg:w-96');
		expect(region.querySelector('[data-slot="panel-header"]')).toHaveClass(
			'border-b',
		);
		const body = screen.getByText('Body').parentElement;
		expect(body).toHaveAttribute('data-slot', 'panel-body');
		expect(body).toHaveClass('p-4', 'gap-6');
		expect(body).not.toHaveClass('gap-4');
	});

	it('WHEN it is flush THEN the content sits straight in the card, with no padded body', () => {
		render(
			<SectionCard headingId="recent" title="Recent activity" flush>
				<table aria-label="Jobs" />
			</SectionCard>,
		);

		const region = screen.getByRole('region', { name: 'Recent activity' });
		expect(screen.getByRole('table', { name: 'Jobs' }).parentElement).toBe(
			region,
		);
		expect(region.querySelector('[data-slot="panel-body"]')).toBeNull();
	});

	it('WHEN it is flush with nothing in it THEN its header drops the rule that would double the card edge', () => {
		render(<SectionCard headingId="latest" title="Latest pipeline" flush />);

		expect(
			screen.getByRole('region', { name: 'Latest pipeline' }).lastElementChild,
		).toHaveClass('last:border-b-0');
	});

	it('WHEN no description, status or action is given THEN only the title is in the header', () => {
		render(
			<SectionCard headingId="actions" title="Quick actions">
				<p>Body</p>
			</SectionCard>,
		);

		const header = screen
			.getByRole('region', { name: 'Quick actions' })
			.querySelector('[data-slot="panel-header"]');
		expect(header).toHaveTextContent(/^Quick actions$/);
		expect(header?.querySelectorAll('p, button')).toHaveLength(0);
	});
});
