import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Skeleton } from '../skeleton';
import { LoadingSpinner } from './spinner';

describe('loading indicators', () => {
	it('WHEN the spinner renders THEN it spins only where the user allows motion', () => {
		render(<LoadingSpinner />);

		const classes = screen.getByRole('status', { name: 'Loading' }).classList;
		expect(classes).toContain('motion-safe:animate-spin');
		expect(classes).not.toContain('animate-spin');
	});

	it('WHEN a skeleton renders THEN it pulses only where the user allows motion', () => {
		render(<Skeleton data-testid="placeholder" />);

		const classes = screen.getByTestId('placeholder').classList;
		expect(classes).toContain('motion-safe:animate-pulse');
		expect(classes).not.toContain('animate-pulse');
	});
});
