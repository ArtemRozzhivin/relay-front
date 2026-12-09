import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ErrorState } from './error-state';

const REQUEST_ID = '3f2b8c1e-9d4a-4e7b-8f60-2a1c5d9e7b34';

describe('ErrorState', () => {
	it('WHEN a query fails THEN the message shows in an alert', () => {
		render(<ErrorState message="Can't reach Relay. Check your connection." />);

		expect(screen.getByRole('alert')).toHaveTextContent(
			"Can't reach Relay. Check your connection.",
		);
	});

	it('WHEN a requestId is given THEN "Reference: {requestId}" shows with a copy button', () => {
		render(
			<ErrorState message="Something went wrong." requestId={REQUEST_ID} />,
		);

		expect(screen.getByText(REQUEST_ID).parentElement).toHaveTextContent(
			`Reference: ${REQUEST_ID}`,
		);
		expect(
			screen.getByRole('button', { name: 'Copy reference' }),
		).toBeInTheDocument();
	});

	it('WHEN there is no requestId THEN no reference line shows', () => {
		render(<ErrorState message="Can't reach Relay. Check your connection." />);

		expect(screen.queryByText(/Reference:/)).toBeNull();
		expect(screen.queryByRole('button', { name: 'Copy reference' })).toBeNull();
	});

	it('WHEN Retry is clicked THEN onRetry runs once', async () => {
		const user = userEvent.setup();
		const onRetry = vi.fn();
		render(<ErrorState message="Something went wrong." onRetry={onRetry} />);

		await user.click(screen.getByRole('button', { name: 'Retry' }));

		expect(onRetry).toHaveBeenCalledTimes(1);
	});

	it('WHEN there is no onRetry THEN no Retry button shows', () => {
		render(<ErrorState message="Something went wrong." />);

		expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
	});

	it('WHEN the variant is not-found THEN the message shows with no Retry and no alert', () => {
		render(
			<ErrorState
				variant="not-found"
				message="This job doesn't exist, or isn't yours."
			/>,
		);

		expect(
			screen.getByText("This job doesn't exist, or isn't yours."),
		).toBeInTheDocument();
		expect(screen.queryByRole('button')).toBeNull();
		expect(screen.queryByRole('alert')).toBeNull();
	});

	it('WHEN titleAs is h1 THEN the title is the page heading, and by default it is no heading', () => {
		const { rerender } = render(
			<ErrorState variant="not-found" title="Job not found" message="Gone." />,
		);
		expect(screen.queryByRole('heading')).toBeNull();

		rerender(
			<ErrorState
				variant="not-found"
				titleAs="h1"
				title="Job not found"
				message="Gone."
			/>,
		);

		expect(
			screen.getByRole('heading', { level: 1, name: 'Job not found' }),
		).toBeInTheDocument();
	});
});
