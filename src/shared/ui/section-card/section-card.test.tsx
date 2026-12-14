import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SectionCard } from './section-card';

describe('SectionCard', () => {
	it('WHEN rendered THEN it is a region named by its level-2 title, holding the description, the action and the content', () => {
		render(
			<SectionCard
				headingId="usage"
				title="Using your key"
				description="Send it in this header."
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
		expect(within(region).getByRole('button', { name: 'Copy' })).toBeVisible();
		expect(within(region).getByText('Body')).toBeVisible();
	});

	it('WHEN no description or action is given THEN neither slot is rendered', () => {
		const { container } = render(
			<SectionCard headingId="actions" title="Quick actions">
				<p>Body</p>
			</SectionCard>,
		);

		expect(
			container.querySelector('[data-slot="card-description"]'),
		).toBeNull();
		expect(container.querySelector('[data-slot="card-action"]')).toBeNull();
	});
});
