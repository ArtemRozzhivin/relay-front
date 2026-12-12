import { type JSX, useState } from 'react';
import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useFocusRescue } from '@/shared/lib/hooks';

import { ErrorState } from './error-state';

const REQUEST_ID = '3f2b8c1e-9d4a-4e7b-8f60-2a1c5d9e7b34';

const NEXT_REQUEST_ID = '8c4d2e1f-0a9b-4c7d-8e6f-5a4b3c2d1e0f';

const retryButton = () => screen.getByRole('button', { name: 'Retry' });

afterEach(() => {
	vi.useRealTimers();
});

function RetriedRegion(): JSX.Element {
	const [failed, setFailed] = useState(true);

	return (
		<section aria-label="Jobs">
			{failed ? (
				<ErrorState
					message="Something went wrong."
					onRetry={() => setFailed(false)}
				/>
			) : (
				<p>Loading jobs…</p>
			)}
		</section>
	);
}

function FailedPageWithLoadMore({ failed }: { failed: boolean }): JSX.Element {
	const rescueFocus = useFocusRescue<HTMLButtonElement>();

	return (
		<section aria-label="Jobs">
			<a href="#row">Last row</a>
			{failed ? (
				<>
					<ErrorState message="Something went wrong." onRetry={() => {}} />
					<button ref={rescueFocus} type="button">
						Load more
					</button>
				</>
			) : null}
		</section>
	);
}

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

	it('WHEN a rate limit gives a wait THEN the message counts down and Retry does nothing until it ends, then Retry works again', () => {
		vi.useFakeTimers();
		const onRetry = vi.fn();
		render(
			<ErrorState
				message="Too many requests — try again in 3 s."
				requestId={REQUEST_ID}
				onRetry={onRetry}
				retryAfterSeconds={3}
			/>,
		);

		expect(screen.getByRole('alert')).toHaveTextContent(
			'Too many requests — try again in 3 s.',
		);
		expect(retryButton()).toHaveAttribute('aria-disabled', 'true');
		fireEvent.click(retryButton());
		expect(onRetry).not.toHaveBeenCalled();

		act(() => vi.advanceTimersByTime(2_000));
		expect(screen.getByRole('alert')).toHaveTextContent(
			'Too many requests — try again in 1 s.',
		);
		expect(retryButton()).toHaveAttribute('aria-disabled', 'true');

		act(() => vi.advanceTimersByTime(1_000));
		expect(screen.getByRole('alert')).toHaveTextContent(
			'Too many requests — try again shortly.',
		);
		expect(retryButton()).toHaveAttribute('aria-disabled', 'false');
		fireEvent.click(retryButton());
		expect(onRetry).toHaveBeenCalledTimes(1);
	});

	it('WHEN a later answer brings a new wait THEN the countdown starts again from it', () => {
		vi.useFakeTimers();
		const { rerender } = render(
			<ErrorState
				message="Too many requests — try again in 5 s."
				requestId={REQUEST_ID}
				onRetry={vi.fn()}
				retryAfterSeconds={5}
			/>,
		);
		act(() => vi.advanceTimersByTime(5_000));
		expect(retryButton()).toHaveAttribute('aria-disabled', 'false');

		rerender(
			<ErrorState
				message="Too many requests — try again in 30 s."
				requestId={NEXT_REQUEST_ID}
				onRetry={vi.fn()}
				retryAfterSeconds={30}
			/>,
		);

		expect(screen.getByRole('alert')).toHaveTextContent(
			'Too many requests — try again in 30 s.',
		);
		expect(retryButton()).toHaveAttribute('aria-disabled', 'true');
	});

	it('WHEN the wait gives way to another error THEN its message shows and Retry works at once', () => {
		vi.useFakeTimers();
		const onRetry = vi.fn();
		const { rerender } = render(
			<ErrorState
				message="Too many requests — try again in 30 s."
				requestId={REQUEST_ID}
				onRetry={onRetry}
				retryAfterSeconds={30}
			/>,
		);

		rerender(
			<ErrorState
				message="Something went wrong. Please try again."
				requestId={NEXT_REQUEST_ID}
				onRetry={onRetry}
			/>,
		);

		expect(screen.getByRole('alert')).toHaveTextContent(
			'Something went wrong. Please try again.',
		);
		fireEvent.click(retryButton());
		expect(onRetry).toHaveBeenCalledTimes(1);
	});

	it('WHEN Retry replaces the error THEN focus moves to the region that held it, not to the page, until it moves on', async () => {
		const user = userEvent.setup();
		render(<RetriedRegion />);
		const region = screen.getByRole('region', { name: 'Jobs' });

		await user.click(screen.getByRole('button', { name: 'Retry' }));

		expect(screen.getByText('Loading jobs…')).toBeInTheDocument();
		await waitFor(() => expect(region).toHaveFocus());

		act(() => region.blur());
		expect(region).not.toHaveAttribute('tabindex');
	});

	it('WHEN the error goes while focus is elsewhere THEN focus stays where it is', async () => {
		const view = (failed: boolean) => (
			<>
				<input aria-label="Search" />
				<section aria-label="Jobs">
					{failed ? (
						<ErrorState message="Something went wrong." onRetry={vi.fn()} />
					) : null}
				</section>
			</>
		);
		const { rerender } = render(view(true));
		screen.getByRole('textbox', { name: 'Search' }).focus();

		rerender(view(false));
		await act(() => Promise.resolve());

		expect(screen.getByRole('textbox', { name: 'Search' })).toHaveFocus();
		expect(screen.getByRole('region', { name: 'Jobs' })).not.toHaveAttribute(
			'tabindex',
		);
	});

	it('WHEN an error state and a rescued control go together with focus on the error’s Retry THEN only the error state moves it, to the region that held it', async () => {
		const user = userEvent.setup();
		const { rerender } = render(<FailedPageWithLoadMore failed />);
		await user.click(screen.getByRole('button', { name: 'Retry' }));

		rerender(<FailedPageWithLoadMore failed={false} />);

		const region = screen.getByRole('region', { name: 'Jobs' });
		await waitFor(() => expect(region).toHaveFocus());
		await act(() => Promise.resolve());
		expect(region).toHaveFocus();
	});

	it('WHEN they go together with focus on the rescued control THEN only it moves focus, to the control before it', async () => {
		const user = userEvent.setup();
		const { rerender } = render(<FailedPageWithLoadMore failed />);
		await user.click(screen.getByRole('button', { name: 'Load more' }));

		rerender(<FailedPageWithLoadMore failed={false} />);

		await waitFor(() =>
			expect(screen.getByRole('link', { name: 'Last row' })).toHaveFocus(),
		);
		await act(() => Promise.resolve());
		expect(screen.getByRole('link', { name: 'Last row' })).toHaveFocus();
		expect(screen.getByRole('region', { name: 'Jobs' })).not.toHaveAttribute(
			'tabindex',
		);
	});

	it('WHEN the size is compact THEN the title, message, reference and Retry show with no icon and no alert', () => {
		const { container } = render(
			<ErrorState
				size="compact"
				title="Couldn’t load its pipeline."
				message="Something went wrong. Please try again."
				requestId={REQUEST_ID}
				onRetry={() => {}}
			/>,
		);

		const state = container.querySelector('[data-slot="error-state"]');
		expect(state).toHaveTextContent(
			`Couldn’t load its pipeline.Something went wrong. Please try again.Reference: ${REQUEST_ID}`,
		);
		expect(state?.querySelector(':scope > svg')).toBeNull();
		expect(retryButton()).toBeInTheDocument();
		expect(screen.queryByRole('alert')).toBeNull();
	});

	it('WHEN a compact state waits out a rate limit THEN the countdown is not read out on each tick and Retry ignores presses until it ends', () => {
		vi.useFakeTimers();
		const onRetry = vi.fn();
		render(
			<ErrorState
				size="compact"
				message="Too many requests — try again shortly."
				requestId={REQUEST_ID}
				onRetry={onRetry}
				retryAfterSeconds={2}
			/>,
		);

		const countdown = screen.getByText('Too many requests — try again in 2 s.');
		expect(countdown).toHaveAttribute('aria-live', 'off');
		fireEvent.click(retryButton());
		expect(onRetry).not.toHaveBeenCalled();

		act(() => vi.advanceTimersByTime(2_000));
		fireEvent.click(retryButton());
		expect(onRetry).toHaveBeenCalledTimes(1);
	});
});
