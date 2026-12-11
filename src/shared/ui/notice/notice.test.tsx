import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Notice } from './notice';

describe('Notice', () => {
	it('WHEN no tone is given THEN a muted box holds the text, with the role the caller set', () => {
		render(<Notice role="alert">Your session has ended.</Notice>);

		const notice = screen.getByRole('alert');
		expect(notice).toHaveTextContent('Your session has ended.');
		expect(notice).toHaveClass('bg-muted');
		expect(notice).toHaveAttribute('data-tone', 'muted');
	});

	it('WHEN the tone is destructive THEN the box and its text take the destructive colours', () => {
		render(
			<Notice tone="destructive" className="mb-2">
				Couldn&apos;t sign out.
			</Notice>,
		);

		const text = screen.getByText("Couldn't sign out.");
		expect(text).toHaveClass('text-destructive-text');
		expect(text.parentElement).toHaveClass('bg-destructive/10', 'mb-2');
	});
});
