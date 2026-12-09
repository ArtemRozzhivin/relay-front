import { type JSX, useState } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { useFocusRescue } from './use-focus-rescue';

function OneShot({ withBefore = true }: { withBefore?: boolean }): JSX.Element {
	const [used, setUsed] = useState(false);
	const rescueFocus = useFocusRescue<HTMLButtonElement>();

	return (
		<div>
			{withBefore ? <a href="#before">Before</a> : null}
			{used ? null : (
				<button ref={rescueFocus} type="button" onClick={() => setUsed(true)}>
					Retry
				</button>
			)}
			<button type="button">After</button>
		</div>
	);
}

function Removable({ shown }: { shown: boolean }): JSX.Element {
	const rescueFocus = useFocusRescue<HTMLButtonElement>();

	return (
		<div>
			<a href="#before">Before</a>
			{shown ? (
				<button ref={rescueFocus} type="button">
					Retry
				</button>
			) : null}
			<button type="button">After</button>
		</div>
	);
}

describe('useFocusRescue', () => {
	it('WHEN a focused control removes itself THEN focus moves to the control before it', async () => {
		const user = userEvent.setup();
		render(<OneShot />);

		await user.click(screen.getByRole('button', { name: 'Retry' }));

		await waitFor(() =>
			expect(screen.getByRole('link', { name: 'Before' })).toHaveFocus(),
		);
		expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
	});

	it('WHEN nothing focusable comes before it THEN focus moves to the control after it', async () => {
		const user = userEvent.setup();
		render(<OneShot withBefore={false} />);

		await user.click(screen.getByRole('button', { name: 'Retry' }));

		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'After' })).toHaveFocus(),
		);
	});

	it('WHEN the control lost focus to the page before it went, as a disabled control can THEN focus still lands next to it', async () => {
		const user = userEvent.setup();
		const { rerender } = render(<Removable shown />);
		await user.click(screen.getByRole('button', { name: 'Retry' }));
		act(() => {
			screen.getByRole('button', { name: 'Retry' }).blur();
		});

		rerender(<Removable shown={false} />);

		await waitFor(() =>
			expect(screen.getByRole('link', { name: 'Before' })).toHaveFocus(),
		);
	});

	it('WHEN the control goes while focus is elsewhere THEN focus stays where it is', async () => {
		const user = userEvent.setup();
		const { rerender } = render(<Removable shown />);
		await user.click(screen.getByRole('button', { name: 'After' }));

		rerender(<Removable shown={false} />);
		await Promise.resolve();

		expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
	});
});
