import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ErrorBoundary } from './error-boundary';

// Tailwind's own palette (bg-gray-50, text-red-600, bg-white…) and the template's undefined bg-primary-500.
const PALETTE_CLASS =
	/(^|\s)[\w:-]*(bg|text|border|ring|fill|stroke)-(white|black|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|primary-\d+)\b/;

function Boom(): never {
	throw new Error('render failed');
}

describe('ErrorBoundary', () => {
	beforeEach(() => {
		// React and componentDidCatch both log the caught error on purpose; keep the run quiet.
		vi.spyOn(console, 'error').mockImplementation(() => {});
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('WHEN a child throws THEN the Reload button has a token background', () => {
		render(
			<ErrorBoundary>
				<Boom />
			</ErrorBoundary>,
		);

		const button = screen.getByRole('button', { name: 'Reload page' });
		// A solid kit Button: its fill is --btn-bg, which globals.css points at --primary.
		expect(button).toHaveAttribute('data-slot', 'button');
		expect(button).toHaveAttribute('data-variant', 'solid');
		expect(button).toHaveAttribute('data-color', 'primary');
		expect(button).toHaveClass('bg-(--btn-bg)', 'text-(--btn-fg)');
		expect(button.className).not.toMatch(/primary-500/);
	});

	it('WHEN the fallback renders THEN no element uses a palette class', () => {
		const { container } = render(
			<ErrorBoundary>
				<Boom />
			</ErrorBoundary>,
		);

		expect(
			screen.getByRole('heading', { name: 'Something went wrong' }),
		).toBeInTheDocument();
		for (const element of container.querySelectorAll('*')) {
			expect(element.getAttribute('class') ?? '').not.toMatch(PALETTE_CLASS);
		}
	});
});
