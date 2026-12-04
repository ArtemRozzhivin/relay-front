import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { Tooltip, TooltipContent, TooltipTrigger } from './tooltip';

describe('Tooltip', () => {
	it('WHEN rendered without a TooltipProvider and the trigger is focused THEN the tooltip shows', async () => {
		const user = userEvent.setup();
		render(
			<Tooltip>
				<TooltipTrigger>Retry</TooltipTrigger>
				<TooltipContent>Run the job again</TooltipContent>
			</Tooltip>,
		);

		await user.tab();

		expect(screen.getByRole('button', { name: 'Retry' })).toHaveFocus();
		expect(
			await screen.findByRole('tooltip', { name: 'Run the job again' }),
		).toBeInTheDocument();
	});
});
