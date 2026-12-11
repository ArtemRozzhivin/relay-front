import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ErrorBoundary } from './error-boundary';

const PALETTE_CLASS =
	/(^|\s)[\w:-]*(bg|text|border|ring|fill|stroke)-(white|black|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|primary-\d+)\b/;

function Boom(): never {
	throw new Error('render failed');
}

describe('ErrorBoundary', () => {
	beforeEach(() => {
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
	it('WHEN a child throws THEN focus moves to the "Something went wrong" heading', () => {
		render(
			<>
				<button type="button">Retry</button>
				<ErrorBoundary>
					<Boom />
				</ErrorBoundary>
			</>,
		);

		expect(
			screen.getByRole('heading', { name: 'Something went wrong' }),
		).toHaveFocus();
	});

	it('WHEN the fallback shows THEN it offers a full load of the overview', () => {
		render(
			<ErrorBoundary>
				<Boom />
			</ErrorBoundary>,
		);

		expect(
			screen.getByRole('link', { name: 'Go to the overview' }),
		).toHaveAttribute('href', '/');
	});

	it('WHEN the reset key changes after a crash THEN the children render again', () => {
		const { rerender } = render(
			<ErrorBoundary resetKey="/jobs/1">
				<Boom />
			</ErrorBoundary>,
		);

		rerender(
			<ErrorBoundary resetKey="/jobs">
				<p>Jobs</p>
			</ErrorBoundary>,
		);

		expect(screen.getByText('Jobs')).toBeInTheDocument();
		expect(
			screen.queryByRole('heading', { name: 'Something went wrong' }),
		).not.toBeInTheDocument();
	});

	it('WHEN it re-renders with the same reset key after a crash THEN the fallback stays', () => {
		const { rerender } = render(
			<ErrorBoundary resetKey="/jobs/1">
				<Boom />
			</ErrorBoundary>,
		);

		rerender(
			<ErrorBoundary resetKey="/jobs/1">
				<p>Job</p>
			</ErrorBoundary>,
		);

		expect(
			screen.getByRole('heading', { name: 'Something went wrong' }),
		).toBeInTheDocument();
	});
});
