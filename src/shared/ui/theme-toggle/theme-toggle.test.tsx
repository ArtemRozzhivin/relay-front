import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { ThemeProvider } from 'next-themes';
import { act, render, screen } from '@testing-library/react';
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

	it('WHEN a page saved in the dark theme hydrates THEN the first render matches the server, and then "Dark theme" reads as pressed', async () => {
		const storageKey = 'theme-toggle-test-hydration';
		const saved = new Map<string, string>();
		vi.stubGlobal('localStorage', {
			getItem: (key: string) => saved.get(key) ?? null,
			setItem: (key: string, value: string) => saved.set(key, value),
			removeItem: (key: string) => saved.delete(key),
		});
		const ui = (
			<ThemeProvider
				attribute="class"
				defaultTheme="light"
				enableSystem={false}
				storageKey={storageKey}
			>
				<ThemeToggle />
			</ThemeProvider>
		);
		const container = document.createElement('div');
		container.innerHTML = renderToString(ui);
		document.body.append(container);
		saved.set(storageKey, 'dark');
		const mismatches: unknown[] = [];
		const consoleError = vi
			.spyOn(console, 'error')
			.mockImplementation((...args) => mismatches.push(args));

		const root = await act(async () =>
			hydrateRoot(container, ui, {
				onRecoverableError: (error) => mismatches.push(error),
			}),
		);

		expect(mismatches).toEqual([]);
		expect(screen.getByRole('button', { name: 'Dark theme' })).toHaveAttribute(
			'aria-pressed',
			'true',
		);
		act(() => root.unmount());
		container.remove();
		consoleError.mockRestore();
		vi.unstubAllGlobals();
	});
});
