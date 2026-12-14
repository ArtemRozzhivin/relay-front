import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { StatusBadge } from './status-badge';

describe('StatusBadge', () => {
	it('WHEN there is no detail THEN only the badge, in its tone', () => {
		const { container } = render(<StatusBadge label="Done" tone="done" />);

		expect(screen.getByText('Done')).toHaveAttribute('data-tone', 'done');
		expect(container.childElementCount).toBe(1);
	});

	it('WHEN the detail is asked for as text THEN it shows under the badge', () => {
		render(
			<StatusBadge
				label="Retrying"
				tone="retrying"
				detail="Attempt 2 failed: Timed out"
			/>,
		);

		expect(screen.getByText('Retrying')).toHaveAttribute(
			'data-tone',
			'retrying',
		);
		expect(screen.getByText('Attempt 2 failed: Timed out')).toBeVisible();
	});

	it('WHEN the detail is asked for as a tooltip THEN screen readers read it with the label, a hover shows it, and nothing takes focus', async () => {
		const user = userEvent.setup();
		const { container } = render(
			<StatusBadge
				label="Image failed"
				tone="failed"
				detail="The server answered 404"
				detailAs="tooltip"
			/>,
		);

		const badge = screen.getByText('Image failed');
		expect(badge).toHaveTextContent('Image failed: The server answered 404');
		expect(container.querySelector('button, a, [tabindex]')).toBeNull();

		await user.hover(badge);

		expect(
			await screen.findByRole('tooltip', { name: 'The server answered 404' }),
		).toBeInTheDocument();
	});
});
