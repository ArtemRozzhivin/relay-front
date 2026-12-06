import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { RedirectIfSignedIn } from './redirect-if-signed-in';

// The pass-through slot (C11): F2.3 replaces these cases when it fills the slot.
describe('RedirectIfSignedIn (slot)', () => {
	it('WHEN it wraps content THEN the content renders unchanged, with nothing added', () => {
		const { container } = render(
			<RedirectIfSignedIn>
				<p>Jobs</p>
				<button type="button">Retry all</button>
			</RedirectIfSignedIn>,
		);

		expect(screen.getByRole('button', { name: 'Retry all' })).toBeVisible();
		expect(container.innerHTML).toBe(
			'<p>Jobs</p><button type="button">Retry all</button>',
		);
	});

	it('WHEN it wraps nothing THEN it renders nothing', () => {
		const { container } = render(
			<RedirectIfSignedIn>{null}</RedirectIfSignedIn>,
		);

		expect(container).toBeEmptyDOMElement();
	});
});
