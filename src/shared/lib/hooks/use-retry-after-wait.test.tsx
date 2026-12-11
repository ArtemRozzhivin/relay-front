import type { JSX } from 'react';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getRelayError, rateLimitWait } from '@/shared/api';
import type { RelayError } from '@/shared/types';
import { ErrorState } from '@/shared/ui';

const FIRST_ANSWER = '3f2b8c1e-9d4a-4e7b-8f60-2a1c5d9e7b34';
const NEXT_ANSWER = '8c4d2e1f-0a9b-4c7d-8e6f-5a4b3c2d1e0f';

function rateLimited(requestId: string, retryAfterSeconds = 60): RelayError {
	return getRelayError({
		status: 429,
		data: {
			success: false,
			error: { code: 'TOO_MANY_REQUESTS', message: 'Too many requests' },
			requestId,
		},
		requestId,
		retryAfterSeconds,
		receivedAt: Date.now(),
	});
}

// Wired as every page wires a query's error.
function QueryError({ error }: { error: RelayError }): JSX.Element {
	return (
		<ErrorState
			message={error.message}
			requestId={error.requestId}
			retryAfterSeconds={rateLimitWait(error)}
			onRetry={() => {}}
		/>
	);
}

const alert = () => screen.getByRole('alert');
const retryButton = () => screen.getByRole('button', { name: 'Retry' });

afterEach(() => {
	vi.useRealTimers();
});

describe('useRetryAfterWait', () => {
	it('WHEN the error is shown again 50 s into a 60 s wait THEN it counts down the 10 s left, then Retry works', () => {
		vi.useFakeTimers();
		const error = rateLimited(FIRST_ANSWER);
		const first = render(<QueryError error={error} />);
		expect(alert()).toHaveTextContent('Too many requests — try again in 60 s.');

		act(() => vi.advanceTimersByTime(50_000));
		first.unmount();
		render(<QueryError error={error} />);

		expect(alert()).toHaveTextContent('Too many requests — try again in 10 s.');
		expect(retryButton()).toHaveAttribute('aria-disabled', 'true');

		act(() => vi.advanceTimersByTime(10_000));
		expect(retryButton()).toHaveAttribute('aria-disabled', 'false');
	});

	it('WHEN the error is shown again after its wait is over THEN no countdown, and Retry works at once', () => {
		vi.useFakeTimers();
		const error = rateLimited(FIRST_ANSWER);
		const first = render(<QueryError error={error} />);

		act(() => vi.advanceTimersByTime(70_000));
		first.unmount();
		render(<QueryError error={error} />);

		expect(alert()).toHaveTextContent('Too many requests — try again shortly.');
		expect(retryButton()).toHaveAttribute('aria-disabled', 'false');
	});

	it('WHEN the page renders again during the wait THEN the countdown goes on instead of starting over', () => {
		vi.useFakeTimers();
		const error = rateLimited(FIRST_ANSWER);
		const { rerender } = render(<QueryError error={error} />);

		act(() => vi.advanceTimersByTime(20_400));
		rerender(<QueryError error={error} />);
		expect(alert()).toHaveTextContent('Too many requests — try again in 40 s.');

		act(() => vi.advanceTimersByTime(39_600));
		expect(retryButton()).toHaveAttribute('aria-disabled', 'false');
	});

	it('WHEN a second 429 with the same Retry-After comes after the first wait THEN its whole wait counts down again', () => {
		vi.useFakeTimers();
		const { rerender } = render(
			<QueryError error={rateLimited(FIRST_ANSWER, 30)} />,
		);
		act(() => vi.advanceTimersByTime(30_000));
		expect(retryButton()).toHaveAttribute('aria-disabled', 'false');

		rerender(<QueryError error={rateLimited(NEXT_ANSWER, 30)} />);

		expect(alert()).toHaveTextContent('Too many requests — try again in 30 s.');
		expect(retryButton()).toHaveAttribute('aria-disabled', 'true');
	});
});
