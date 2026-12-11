import { ThemeProvider } from 'next-themes';
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Toaster } from './toast';
import { toast } from './toast-function';

beforeEach(() => {
	vi.stubGlobal('matchMedia', (query: string) => ({
		matches: false,
		media: query,
		addEventListener: () => {},
		removeEventListener: () => {},
		addListener: () => {},
		removeListener: () => {},
	}));
});

afterEach(() => {
	act(() => {
		toast.dismiss();
	});
	vi.useRealTimers();
});

describe('toast', () => {
	it('WHEN an error and a success are toasted THEN after 10 s the success is gone and the error stays, with a close button', async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		render(<Toaster />);

		act(() => {
			toast.success('API key revoked.');
			toast.error("Couldn't retry the job.");
		});
		await waitFor(() =>
			expect(screen.getByText("Couldn't retry the job.")).toBeVisible(),
		);
		expect(screen.getByText('API key revoked.')).toBeInTheDocument();

		await act(async () => {
			await vi.advanceTimersByTimeAsync(10_000);
		});

		expect(screen.queryByText('API key revoked.')).not.toBeInTheDocument();
		expect(screen.getByText("Couldn't retry the job.")).toBeInTheDocument();
		expect(
			screen.getByRole('button', { name: 'Close toast' }),
		).toBeInTheDocument();
	});

	it('WHEN the dark theme is on THEN the toasts use the dark theme', async () => {
		render(
			<ThemeProvider
				attribute="class"
				defaultTheme="dark"
				enableSystem={false}
				storageKey="toast-test-dark"
			>
				<Toaster />
			</ThemeProvider>,
		);

		act(() => {
			toast.success('API key revoked.');
		});

		await waitFor(() =>
			expect(
				screen.getByText('API key revoked.').closest('[data-sonner-toaster]'),
			).toHaveAttribute('data-sonner-theme', 'dark'),
		);
	});
});
