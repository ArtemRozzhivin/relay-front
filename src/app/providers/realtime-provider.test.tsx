import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { RealtimeProvider } from './realtime-provider';

// The pass-through slot (C11): F3.4 replaces these cases when it fills the slot.
describe('RealtimeProvider (slot)', () => {
	it('WHEN it wraps content THEN the content renders unchanged, with nothing added', () => {
		const { container } = render(
			<RealtimeProvider>
				<p>Jobs</p>
				<button type="button">Retry all</button>
			</RealtimeProvider>,
		);

		expect(screen.getByRole('button', { name: 'Retry all' })).toBeVisible();
		expect(container.innerHTML).toBe(
			'<p>Jobs</p><button type="button">Retry all</button>',
		);
	});

	it('WHEN it wraps nothing THEN it renders nothing', () => {
		const { container } = render(<RealtimeProvider>{null}</RealtimeProvider>);

		expect(container).toBeEmptyDOMElement();
	});
});
