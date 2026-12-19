import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AUTH_SHELL_COPY } from '../config';
import { AuthShell } from './auth-shell';

function renderShell() {
	return render(
		<AuthShell>
			<h1>Sign in</h1>
		</AuthShell>,
	);
}

describe('AuthShell', () => {
	it('WHEN it wraps a page THEN one main landmark holds the logo, what Relay does and the page', () => {
		renderShell();

		const main = screen.getByRole('main');
		expect(within(main).getByText('Relay')).toBeInTheDocument();
		expect(
			within(main).getAllByText(AUTH_SHELL_COPY.statement).length,
		).toBeGreaterThan(0);
		expect(
			within(main).getByRole('heading', { level: 1, name: 'Sign in' }),
		).toBeInTheDocument();
	});

	it('WHEN the brand panel shows THEN it lists what happens after sign-in, in the track’s order', () => {
		renderShell();

		expect(
			within(screen.getByRole('list')).getAllByRole('listitem'),
		).toHaveLength(3);
		expect(screen.getByRole('list')).toHaveTextContent(
			/^Import a catalogue from a CSVAI fills in categories, tags and descriptionsWatch every job live$/,
		);
	});

	it('WHEN the drawing renders THEN screen readers skip it', () => {
		const { container } = renderShell();

		const drawings = container.querySelectorAll('svg');
		expect(drawings.length).toBeGreaterThan(0);
		for (const svg of drawings) {
			expect(svg.closest('[aria-hidden="true"]')).not.toBeNull();
		}
	});

	it('WHEN the statement is shown twice, small above the form and large in the panel THEN only one shows at any width', () => {
		renderShell();

		const [small, large] = screen.getAllByText(AUTH_SHELL_COPY.statement);
		expect(small).toHaveClass('lg:hidden');
		expect(large.closest('.hidden')).toHaveClass('lg:flex');
	});
});
