import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PageLoading } from '../page-loading';
import { Skeleton } from '../skeleton';
import { LoadingSpinner } from './spinner';

describe('loading indicators', () => {
	it('WHEN the spinner renders THEN it spins only where the user allows motion', () => {
		const { container } = render(<LoadingSpinner />);

		const classes = container.querySelector('[data-slot="spinner"]')?.classList;
		expect(classes).toContain('motion-safe:animate-spin');
		expect(classes).not.toContain('animate-spin');
	});

	it('WHEN the spinner mounts THEN its status region is in the page before "Loading" is written into it', () => {
		const observer = new MutationObserver(() => {});
		observer.observe(document.body, { childList: true, subtree: true });

		render(<LoadingSpinner />);
		const writtenInto = observer.takeRecords().map((record) => record.target);
		observer.disconnect();

		const status = screen.getByRole('status');
		expect(status).toHaveTextContent('Loading');
		expect(writtenInto).toContain(status);
	});

	it('WHEN the spinner shows text THEN the status reads it and the visible copy is hidden from screen readers', () => {
		render(<LoadingSpinner text="Loading jobs" />);

		expect(screen.getByRole('status')).toHaveTextContent('Loading jobs');
		expect(screen.getByText('Loading jobs', { selector: 'p' })).toHaveAttribute(
			'aria-hidden',
			'true',
		);
	});

	it('WHEN the text changes THEN the same status region reads the new text', () => {
		const { rerender } = render(<LoadingSpinner text="Loading jobs" />);
		const status = screen.getByRole('status');

		rerender(<LoadingSpinner text="Loading products" />);

		expect(screen.getByRole('status')).toBe(status);
		expect(status).toHaveTextContent('Loading products');
	});

	it('WHEN a page is loading THEN one status region reads its text, with no live region around it', () => {
		const { container } = render(<PageLoading />);

		expect(screen.getAllByRole('status')).toHaveLength(1);
		expect(screen.getByRole('status')).toHaveTextContent('Loading...');
		expect(container.querySelector('[aria-live]')).toBeNull();
	});

	it('WHEN a skeleton renders THEN it pulses only where the user allows motion', () => {
		render(<Skeleton data-testid="placeholder" />);

		const classes = screen.getByTestId('placeholder').classList;
		expect(classes).toContain('motion-safe:animate-pulse');
		expect(classes).not.toContain('animate-pulse');
	});
});
