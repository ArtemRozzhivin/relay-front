import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TextLink } from './text-link';

describe('TextLink', () => {
	it('WHEN rendered THEN an underlined link to the href, keeping the caller’s classes', () => {
		render(
			<TextLink href="/register?next=%2Fjobs" className="ml-1">
				Create one
			</TextLink>,
		);

		const link = screen.getByRole('link', { name: 'Create one' });
		expect(link).toHaveAttribute('href', '/register?next=%2Fjobs');
		expect(link).toHaveClass('underline', 'text-primary-text', 'ml-1');
	});

	it('WHEN underline is hover THEN the link is underlined only on hover', () => {
		render(
			<TextLink href="/jobs/1" underline="hover">
				Open the job
			</TextLink>,
		);

		const link = screen.getByRole('link', { name: 'Open the job' });
		expect(link).toHaveClass('hover:underline', 'text-primary-text');
		expect(link).not.toHaveClass('underline');
	});
});
