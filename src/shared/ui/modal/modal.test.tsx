import { type JSX, useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { Button } from '../button';
import { Modal } from './modal';

function Dialog({ removeOpenerOnClose = false }): JSX.Element {
	const [open, setOpen] = useState(false);
	const [hasOpener, setHasOpener] = useState(true);

	const close = () => {
		setOpen(false);
		if (removeOpenerOnClose) setHasOpener(false);
	};

	return (
		<ul>
			<li>
				{hasOpener ? (
					<Button type="button" onClick={() => setOpen(true)}>
						Revoke
					</Button>
				) : null}
				<Modal
					open={open}
					onClose={close}
					title="Revoke this key?"
					footer={
						<Button type="button" onClick={close}>
							Cancel
						</Button>
					}
				>
					Its scripts stop working.
				</Modal>
			</li>
			<li>
				<a href="#next">Next row</a>
			</li>
		</ul>
	);
}

type ConfirmRowProps = {
	disableOnConfirm?: boolean;
	disabled?: boolean;
	shown?: boolean;
};

function ConfirmRow({
	disableOnConfirm = false,
	disabled = false,
	shown = true,
}: ConfirmRowProps): JSX.Element {
	const [open, setOpen] = useState(false);
	const [confirmed, setConfirmed] = useState(false);

	return (
		<ul>
			<li>
				{shown ? (
					<Button
						type="button"
						disabled={disabled || (disableOnConfirm && confirmed)}
						onClick={() => setOpen(true)}
					>
						Revoke
					</Button>
				) : null}
				<Modal
					open={open}
					onClose={() => setOpen(false)}
					title="Revoke this key?"
					footer={
						<Button
							type="button"
							onClick={() => {
								setOpen(false);
								setConfirmed(true);
							}}
						>
							Revoke key
						</Button>
					}
				>
					Its scripts stop working.
				</Modal>
			</li>
			<li>
				<a href="#next">Next row</a>
			</li>
		</ul>
	);
}

describe('Modal', () => {
	it('WHEN a dialog opened by a button is closed with Escape THEN focus returns to that button', async () => {
		const user = userEvent.setup();
		render(<Dialog />);

		await user.click(screen.getByRole('button', { name: 'Revoke' }));
		expect(await screen.findByRole('dialog')).toBeInTheDocument();
		await user.keyboard('{Escape}');

		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Revoke' })).toHaveFocus(),
		);
	});

	it('WHEN a dialog is closed from its own footer button THEN focus returns to the button that opened it', async () => {
		const user = userEvent.setup();
		render(<Dialog />);

		await user.click(screen.getByRole('button', { name: 'Revoke' }));
		await user.click(await screen.findByRole('button', { name: 'Cancel' }));

		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Revoke' })).toHaveFocus(),
		);
	});

	it('WHEN the button that opened a dialog is gone once it closes THEN focus lands on the nearest control left around it', async () => {
		const user = userEvent.setup();
		render(<Dialog removeOpenerOnClose />);

		await user.click(screen.getByRole('button', { name: 'Revoke' }));
		await user.click(await screen.findByRole('button', { name: 'Cancel' }));

		await waitFor(() =>
			expect(screen.getByRole('link', { name: 'Next row' })).toHaveFocus(),
		);
		expect(
			screen.queryByRole('button', { name: 'Revoke' }),
		).not.toBeInTheDocument();
	});
	it('WHEN the button that opened a dialog is disabled once it closes THEN focus lands on the nearest control around it, not on the page', async () => {
		const user = userEvent.setup();
		render(<ConfirmRow disableOnConfirm />);

		await user.click(screen.getByRole('button', { name: 'Revoke' }));
		await user.click(await screen.findByRole('button', { name: 'Revoke key' }));

		await waitFor(() =>
			expect(screen.getByRole('link', { name: 'Next row' })).toHaveFocus(),
		);
		expect(screen.getByRole('button', { name: 'Revoke' })).toBeDisabled();
	});

	it('WHEN the button focus went back to leaves the page later, as a reload removes it THEN focus follows to the nearest control left', async () => {
		const user = userEvent.setup();
		const { rerender } = render(<ConfirmRow />);
		await user.click(screen.getByRole('button', { name: 'Revoke' }));
		await user.click(await screen.findByRole('button', { name: 'Revoke key' }));
		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Revoke' })).toHaveFocus(),
		);

		rerender(<ConfirmRow shown={false} />);

		await waitFor(() =>
			expect(screen.getByRole('link', { name: 'Next row' })).toHaveFocus(),
		);
	});
	it('WHEN the button focus went back to turns disabled later THEN focus moves to the nearest control, as a browser would drop it to the page', async () => {
		const user = userEvent.setup();
		const { rerender } = render(<ConfirmRow />);
		await user.click(screen.getByRole('button', { name: 'Revoke' }));
		await user.click(await screen.findByRole('button', { name: 'Revoke key' }));
		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Revoke' })).toHaveFocus(),
		);

		rerender(<ConfirmRow disabled />);

		await waitFor(() =>
			expect(screen.getByRole('link', { name: 'Next row' })).toHaveFocus(),
		);
	});
});
