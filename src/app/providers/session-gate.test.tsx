import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SessionGate } from './session-gate';

// The pass-through slot (C11): F2.3 replaces these cases when it fills the slot.
describe('SessionGate (slot)', () => {
	it('WHEN it wraps content THEN the content renders unchanged, with nothing added', () => {
		const { container } = render(
			<SessionGate>
				<p>Jobs</p>
				<button type="button">Retry all</button>
			</SessionGate>,
		);

		expect(screen.getByRole('button', { name: 'Retry all' })).toBeVisible();
		expect(container.innerHTML).toBe(
			'<p>Jobs</p><button type="button">Retry all</button>',
		);
	});

	it('WHEN it wraps nothing THEN it renders nothing', () => {
		const { container } = render(<SessionGate>{null}</SessionGate>);

		expect(container).toBeEmptyDOMElement();
	});
});
