import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/__tests__/test-utils';

import { UsageMeter } from './usage-meter';

describe('UsageMeter', () => {
	it('WHEN usage is under the limit THEN it reads "{used} of {limit}" and the bar is named and valued for assistive tech', () => {
		renderWithProviders(
			<UsageMeter label="Products in the store" used={312} limit={500} />,
		);

		expect(screen.getByText('312 of 500')).toBeInTheDocument();
		const bar = screen.getByRole('progressbar', {
			name: 'Products in the store',
		});
		expect(bar).toHaveAttribute('aria-valuenow', '312');
		expect(bar).toHaveAttribute('aria-valuemax', '500');
		expect(bar).toHaveAttribute('aria-valuetext', '312 of 500');
	});

	it('WHEN usage is past the limit, as after a downgrade THEN the numbers stay true, the bar stops at full and the text says it is over', () => {
		renderWithProviders(
			<UsageMeter label="Products in the store" used={3000} limit={500} />,
		);

		expect(
			screen.getByText("3,000 of 500: over the plan's limit"),
		).toBeInTheDocument();
		expect(
			screen.getByRole('progressbar', { name: 'Products in the store' }),
		).toHaveAttribute('aria-valuenow', '500');
	});

	it.each(['row', 'figure'] as const)(
		'WHEN usage is past the limit in the %s layout THEN the bar takes the failed tone; under it, the primary one',
		(layout) => {
			const { rerender } = renderWithProviders(
				<UsageMeter
					layout={layout}
					label="Products in the store"
					used={3000}
					limit={500}
				/>,
			);
			const indicator = () =>
				screen
					.getByRole('progressbar', { name: 'Products in the store' })
					.querySelector('[data-slot="progress-indicator"]');

			expect(indicator()).toHaveClass('bg-destructive');
			rerender(
				<UsageMeter
					layout={layout}
					label="Products in the store"
					used={312}
					limit={500}
				/>,
			);
			expect(indicator()).toHaveClass('bg-primary');
		},
	);

	it('WHEN the layout is figure THEN the label sits over the used count, the limit after it, and past the limit a line says so', () => {
		renderWithProviders(
			<UsageMeter
				layout="figure"
				label="Products in the store"
				used={3000}
				limit={500}
			/>,
		);

		const used = screen.getByText('3,000');
		expect(used).toHaveTextContent('3,000 of 500');
		expect(used).toHaveClass('text-destructive-text');
		expect(screen.getByText("Over the plan's limit")).toBeInTheDocument();
		expect(
			screen.queryByText("3,000 of 500: over the plan's limit"),
		).not.toBeInTheDocument();
	});

	it('WHEN a note is given THEN it shows under the bar', () => {
		renderWithProviders(
			<UsageMeter
				label="AI products this month"
				used={12}
				limit={100}
				note={<p>Resets on January 1, 2027</p>}
			/>,
		);

		expect(screen.getByText('Resets on January 1, 2027')).toBeInTheDocument();
	});
});
