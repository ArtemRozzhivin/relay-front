import { type JSX, useRef, useState } from 'react';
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

function ClearFilters(): JSX.Element {
	const [cleared, setCleared] = useState(false);
	const rescueFocus = useFocusRescue<HTMLButtonElement>();

	return (
		<>
			<nav aria-label="Main">
				<a href="#jobs">Jobs</a>
			</nav>
			<main>
				<section aria-label="Filters">
					{cleared ? null : (
						<button
							ref={rescueFocus}
							type="button"
							onClick={() => setCleared(true)}
						>
							Clear filters
						</button>
					)}
				</section>
				<a href="#row">First row</a>
			</main>
		</>
	);
}

function KeyRow({ revoked }: { revoked: boolean }): JSX.Element {
	const rescueFocus = useFocusRescue<HTMLButtonElement>();

	return (
		<div>
			<button type="button" disabled={!revoked}>
				New key
			</button>
			{revoked ? null : (
				<button ref={rescueFocus} type="button">
					Revoke
				</button>
			)}
			<a href="#usage">Usage</a>
		</div>
	);
}

function LastControl({ shown }: { shown: boolean }): JSX.Element {
	const rescueFocus = useFocusRescue<HTMLButtonElement>();

	return (
		<section aria-label="Jobs">
			{shown ? (
				<button ref={rescueFocus} type="button">
					Retry
				</button>
			) : null}
		</section>
	);
}

function QueuedRow({ name }: { name: string }): JSX.Element {
	const [queued, setQueued] = useState(false);
	const rescueFocus = useFocusRescue<HTMLButtonElement>();

	return (
		<li>
			<a href={`#${name}`}>{name}</a>
			{queued ? null : (
				<button ref={rescueFocus} type="button" onClick={() => setQueued(true)}>
					Retry {name}
				</button>
			)}
		</li>
	);
}

function ClearSelection(): JSX.Element {
	const [cleared, setCleared] = useState(false);
	const selectAll = useRef<HTMLInputElement>(null);
	const rescueFocus = useFocusRescue<HTMLDivElement>('control', selectAll);

	return (
		<div>
			<a href="#filters">Filters</a>
			{cleared ? null : (
				<div ref={rescueFocus}>
					<button type="button" onClick={() => setCleared(true)}>
						Clear selection
					</button>
				</div>
			)}
			<input ref={selectAll} type="checkbox" aria-label="Select all" />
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
	it('WHEN the control goes THEN focus stays in its own part of the page before going to a nearer control outside it', async () => {
		const user = userEvent.setup();
		render(<ClearFilters />);

		await user.click(screen.getByRole('button', { name: 'Clear filters' }));

		await waitFor(() =>
			expect(screen.getByRole('link', { name: 'First row' })).toHaveFocus(),
		);
	});

	it('WHEN a control before it turns enabled in the same update THEN focus lands on that control', async () => {
		const user = userEvent.setup();
		const { rerender } = render(<KeyRow revoked={false} />);
		await user.click(screen.getByRole('button', { name: 'Revoke' }));

		rerender(<KeyRow revoked />);

		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'New key' })).toHaveFocus(),
		);
	});

	it('WHEN no control is left around it THEN focus goes to the region that held it, not to the page', async () => {
		const user = userEvent.setup();
		const { rerender } = render(<LastControl shown />);
		await user.click(screen.getByRole('button', { name: 'Retry' }));

		rerender(<LastControl shown={false} />);

		await waitFor(() =>
			expect(screen.getByRole('region', { name: 'Jobs' })).toHaveFocus(),
		);
	});

	it('WHEN the control focus landed on goes too, in a later update THEN focus follows to the nearest control left', async () => {
		const user = userEvent.setup();
		const list = (names: string[]) => (
			<ul>
				{names.map((name) => (
					<QueuedRow key={name} name={name} />
				))}
			</ul>
		);
		const { rerender } = render(list(['first', 'second']));
		await user.click(screen.getByRole('button', { name: 'Retry second' }));
		await waitFor(() =>
			expect(screen.getByRole('link', { name: 'second' })).toHaveFocus(),
		);

		rerender(list(['first']));

		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Retry first' })).toHaveFocus(),
		);
	});

	it('WHEN a preferred control is given and still on the page THEN focus lands there, not on the nearest control', async () => {
		const user = userEvent.setup();
		render(<ClearSelection />);

		await user.click(screen.getByRole('button', { name: 'Clear selection' }));

		await waitFor(() =>
			expect(
				screen.getByRole('checkbox', { name: 'Select all' }),
			).toHaveFocus(),
		);
	});
});
