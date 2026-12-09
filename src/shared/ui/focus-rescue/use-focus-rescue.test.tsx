import { type JSX, useState } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { ErrorState } from '../error-state';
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

function FailedPage({ failed }: { failed: boolean }): JSX.Element {
	const rescueFocus = useFocusRescue<HTMLButtonElement>();

	return (
		<section aria-label="Jobs">
			<a href="#row">Last row</a>
			{failed ? (
				<>
					<ErrorState message="Something went wrong." onRetry={() => {}} />
					<button ref={rescueFocus} type="button">
						Load more
					</button>
				</>
			) : null}
		</section>
	);
}

function RetryRow({ name }: { name: string }): JSX.Element {
	const rescueFocus = useFocusRescue<HTMLButtonElement>();

	return (
		<li>
			<a href={`#${name}`}>{name}</a>
			<button ref={rescueFocus} type="button">
				Retry {name}
			</button>
			<button type="button">Start over {name}</button>
		</li>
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

	it('WHEN an error state and a rescued control go together with focus on the error’s Retry THEN only the error state moves it, to the region that held it', async () => {
		const user = userEvent.setup();
		const { rerender } = render(<FailedPage failed />);
		await user.click(screen.getByRole('button', { name: 'Retry' }));

		rerender(<FailedPage failed={false} />);

		const region = screen.getByRole('region', { name: 'Jobs' });
		await waitFor(() => expect(region).toHaveFocus());
		await act(() => Promise.resolve());
		expect(region).toHaveFocus();
	});

	it('WHEN they go together with focus on the rescued control THEN only it moves focus, to the control before it', async () => {
		const user = userEvent.setup();
		const { rerender } = render(<FailedPage failed />);
		await user.click(screen.getByRole('button', { name: 'Load more' }));

		rerender(<FailedPage failed={false} />);

		await waitFor(() =>
			expect(screen.getByRole('link', { name: 'Last row' })).toHaveFocus(),
		);
		await act(() => Promise.resolve());
		expect(screen.getByRole('link', { name: 'Last row' })).toHaveFocus();
		expect(screen.getByRole('region', { name: 'Jobs' })).not.toHaveAttribute(
			'tabindex',
		);
	});

	it('WHEN the focused control goes with its whole row THEN focus lands on the nearest control left, in the row before', async () => {
		const user = userEvent.setup();
		const list = (names: string[]) => (
			<ul>
				{names.map((name) => (
					<RetryRow key={name} name={name} />
				))}
			</ul>
		);
		const { rerender } = render(list(['first', 'second']));
		await user.click(screen.getByRole('button', { name: 'Retry second' }));

		rerender(list(['first']));

		await waitFor(() =>
			expect(
				screen.getByRole('button', { name: 'Start over first' }),
			).toHaveFocus(),
		);
	});
});
