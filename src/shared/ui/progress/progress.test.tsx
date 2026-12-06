import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Progress } from './progress';

const indicatorOf = (container: HTMLElement) =>
	container.querySelector<HTMLElement>('[data-slot="progress-indicator"]');

describe('Progress', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('WHEN value is 40 THEN aria-valuenow is 40', () => {
		render(<Progress value={40} aria-label="Import progress" />);

		expect(screen.getByRole('progressbar')).toHaveAttribute(
			'aria-valuenow',
			'40',
		);
	});

	it('WHEN value is 3 of max 4 THEN the indicator is 75% filled', () => {
		const { container } = render(
			<Progress value={3} max={4} aria-label="Import progress" />,
		);

		expect(indicatorOf(container)?.style.transform).toBe('translateX(-25%)');
	});

	it('WHEN max is 0 THEN the indicator is empty', () => {
		// Radix logs the invalid max on purpose; silence it so the run stays clean.
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { container } = render(
			<Progress value={0} max={0} aria-label="Import progress" />,
		);

		expect(indicatorOf(container)?.style.transform).toBe('translateX(-100%)');
	});

	it('WHEN value is left out THEN the bar is indeterminate and shows the sweeping third-width bar', () => {
		const { container } = render(<Progress aria-label="Rows read" />);

		const bar = screen.getByRole('progressbar');
		expect(bar).not.toHaveAttribute('aria-valuenow');
		expect(bar).toHaveAttribute('data-state', 'indeterminate');
		const indicator = indicatorOf(container);
		expect(indicator).toHaveClass(
			'w-1/3',
			'motion-safe:animate-progress-indeterminate',
		);
		expect(indicator?.style.transform).toBe('');
	});

	it('WHEN value exceeds max THEN the bar is indeterminate and empty', () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { container } = render(
			<Progress value={120} max={100} aria-label="Import progress" />,
		);

		const bar = screen.getByRole('progressbar');
		expect(bar).not.toHaveAttribute('aria-valuenow');
		expect(bar).toHaveAttribute('data-state', 'indeterminate');
		expect(indicatorOf(container)?.style.transform).toBe('translateX(-100%)');
	});
});
