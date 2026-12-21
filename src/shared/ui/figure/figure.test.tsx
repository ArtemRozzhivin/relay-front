import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Figure } from './figure';

describe('Figure', () => {
	it('WHEN a number is shown THEN it is large, semibold and tabular, in ink, with a line height of its own', () => {
		render(<Figure>1,200</Figure>);

		const figure = screen.getByText('1,200');
		expect(figure.tagName).toBe('SPAN');
		expect(figure).toHaveClass(
			'text-body-xl',
			'font-semibold',
			'tabular-nums',
			'leading-7.5',
			'text-foreground',
		);
		expect(figure).not.toHaveClass('font-normal');
		expect(figure).not.toHaveClass('text-destructive-text');
	});

	it('WHEN the number is bad THEN the destructive tone paints it red instead of ink', () => {
		render(<Figure tone="destructive">12</Figure>);

		const figure = screen.getByText('12');
		expect(figure).toHaveClass('text-destructive-text');
		expect(figure).not.toHaveClass('text-foreground');
	});

	it('WHEN it leads a strip THEN the large size sets it bigger, tighter and a little narrow', () => {
		render(
			<Figure size="lg" tone="destructive">
				3
			</Figure>,
		);

		const figure = screen.getByText('3');
		expect(figure).toHaveClass(
			'text-body-4xl',
			'leading-8',
			'tracking-tight',
			'font-stretch-90%',
			'font-semibold',
			'tabular-nums',
			'text-destructive-text',
		);
		expect(figure).not.toHaveClass('text-body-xl');
		expect(figure).not.toHaveClass('leading-7.5');
	});

	it('WHEN more text follows the number inside it THEN it stays one inline piece', () => {
		render(
			<Figure>
				312<span> of 500</span>
			</Figure>,
		);

		expect(screen.getByText('312')).toHaveTextContent('312 of 500');
	});
});
