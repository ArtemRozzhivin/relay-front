import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Button } from './button';

describe('Button', () => {
	it('WHEN a button is aria-disabled THEN it looks disabled and stays focusable, with no class of its own', () => {
		render(<Button aria-disabled>Retry</Button>);

		const button = screen.getByRole('button', { name: 'Retry' });
		expect(button).toHaveClass(
			'aria-disabled:cursor-not-allowed',
			'aria-disabled:opacity-50',
		);
		expect(button).toBeEnabled();
	});
});
