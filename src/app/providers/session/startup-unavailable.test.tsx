import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { NETWORK_ERROR_MESSAGE } from '@/shared/config';

import { StartupUnavailable } from './startup-unavailable';

const ROUTE_TITLE = 'Sign in · Relay';

afterEach(() => {
	document.title = '';
});

describe('StartupUnavailable', () => {
	it("WHEN it shows THEN its H1 reads Can't reach Relay, above the message and Retry", () => {
		render(<StartupUnavailable onRetry={vi.fn()} />);

		expect(
			screen.getByRole('heading', { level: 1, name: "Can't reach Relay" }),
		).toBeVisible();
		expect(screen.getByRole('alert')).toHaveTextContent(NETWORK_ERROR_MESSAGE);
		expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
	});

	it("WHEN it shows THEN the tab reads Can't reach Relay, and the route's title comes back when it goes", () => {
		document.title = ROUTE_TITLE;

		const { unmount } = render(<StartupUnavailable onRetry={vi.fn()} />);
		expect(document.title).toBe("Can't reach Relay");

		unmount();
		expect(document.title).toBe(ROUTE_TITLE);
	});

	it('WHEN it first shows THEN focus is left where the page load put it', () => {
		render(<StartupUnavailable onRetry={vi.fn()} />);

		expect(document.body).toHaveFocus();
	});

	it('WHEN Retry swaps it for the loader and it comes back THEN focus is on Retry', async () => {
		const user = userEvent.setup();
		const onRetry = vi.fn();
		const { rerender } = render(<StartupUnavailable onRetry={onRetry} />);

		await user.click(screen.getByRole('button', { name: 'Retry' }));
		rerender(<p>Loading...</p>);
		rerender(<StartupUnavailable onRetry={onRetry} />);

		expect(onRetry).toHaveBeenCalledOnce();
		expect(screen.getByRole('button', { name: 'Retry' })).toHaveFocus();
	});

	it('WHEN it comes back after a retry once THEN a later showing leaves focus alone', async () => {
		const user = userEvent.setup();
		const { rerender, unmount } = render(
			<StartupUnavailable onRetry={vi.fn()} />,
		);
		await user.click(screen.getByRole('button', { name: 'Retry' }));
		rerender(<p>Loading...</p>);
		rerender(<StartupUnavailable onRetry={vi.fn()} />);
		unmount();

		render(<StartupUnavailable onRetry={vi.fn()} />);

		expect(document.body).toHaveFocus();
	});
});
