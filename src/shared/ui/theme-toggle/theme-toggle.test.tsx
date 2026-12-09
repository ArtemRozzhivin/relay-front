import { ThemeProvider } from 'next-themes';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ThemeToggle } from './theme-toggle';

function renderToggle(defaultTheme: 'light' | 'dark') {
	return render(
		<ThemeProvider
			attribute="class"
			defaultTheme={defaultTheme}
			enableSystem={false}
			storageKey={`theme-toggle-test-${defaultTheme}`}
		>
			<ThemeToggle />
		</ThemeProvider>,
	);
}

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

describe('ThemeToggle', () => {
	it('WHEN the light theme is on THEN "Dark theme" reads as not pressed; WHEN it is pressed THEN it reads as pressed', async () => {
		const user = userEvent.setup();
		renderToggle('light');
		const toggle = screen.getByRole('button', { name: 'Dark theme' });
		expect(toggle).toHaveAttribute('aria-pressed', 'false');

		await user.click(toggle);

		expect(toggle).toHaveAttribute('aria-pressed', 'true');
	});

	it('WHEN the dark theme is on THEN "Dark theme" reads as pressed', () => {
		renderToggle('dark');

		expect(screen.getByRole('button', { name: 'Dark theme' })).toHaveAttribute(
			'aria-pressed',
			'true',
		);
	});
});
