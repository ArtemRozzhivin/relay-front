import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { formatDateTime } from '@/shared/lib';

import { RelativeTime } from './relative-time';

const NOW = new Date('2026-12-04T10:00:00.000Z').getTime();

const THREE_MINUTES_AGO = new Date(NOW - 3 * 60_000).toISOString();

function freezeClock(toFake: ('Date' | 'setInterval' | 'clearInterval')[]) {
	vi.useFakeTimers({ toFake });
	vi.setSystemTime(NOW);
}

afterEach(() => {
	vi.useRealTimers();
});

describe('RelativeTime', () => {
	it('WHEN rendered THEN it shows how long ago in a <time> holding the exact moment, and focusing it shows the date and time', async () => {
		freezeClock(['Date']);
		render(<RelativeTime iso={THREE_MINUTES_AGO} />);
		const time = screen.getByText('3 minutes ago');

		act(() => time.parentElement?.focus());

		expect(time).toHaveAttribute('datetime', THREE_MINUTES_AGO);
		expect(
			await screen.findByRole('tooltip', {
				name: formatDateTime(THREE_MINUTES_AGO),
			}),
		).toBeInTheDocument();
	});

	it('WHEN the page sits idle THEN the time moves on each minute without a re-render from above', () => {
		freezeClock(['Date', 'setInterval', 'clearInterval']);
		render(<RelativeTime iso={THREE_MINUTES_AGO} />);

		act(() => vi.advanceTimersByTime(10 * 60_000));

		expect(screen.getByText('13 minutes ago')).toBeInTheDocument();
	});
});
