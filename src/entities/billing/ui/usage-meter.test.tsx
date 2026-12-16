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
