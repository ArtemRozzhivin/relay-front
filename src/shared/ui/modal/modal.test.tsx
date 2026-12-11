import { type JSX, useEffect, useState } from 'react';
import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Button } from '../button';
import { Modal } from './modal';
import { type ModalConfig, ModalProvider, useModal } from './modal-context';
import { ModalRenderer } from './modal-renderer';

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

type ModalApi = ReturnType<typeof useModal>;

function Capture({ onModals }: { onModals: (api: ModalApi) => void }): null {
	const api = useModal();
	useEffect(() => onModals(api));
	return null;
}

function renderModals(): () => ModalApi {
	let latest!: ModalApi;
	render(
		<ModalProvider>
			<Capture
				onModals={(api) => {
					latest = api;
				}}
			/>
			<ModalRenderer />
		</ModalProvider>,
	);
	return () => latest;
}

function openFrom(
	modals: () => ModalApi,
	config: Omit<ModalConfig, 'id'>,
): string {
	let id = '';
	act(() => {
		id = modals().openModal(config);
	});
	return id;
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

describe('Modal description', () => {
	it('WHEN a dialog has a description with a link in it THEN that is its accessible description, read with its title', () => {
		render(
			<Modal
				open
				onClose={() => {}}
				title="Retry this job?"
				description={
					<>
						Its pipeline failed. <a href="#new">Start a new import</a> instead.
					</>
				}
			/>,
		);

		const dialog = screen.getByRole('dialog', { name: 'Retry this job?' });
		expect(dialog).toHaveAccessibleDescription(
			'Its pipeline failed. Start a new import instead.',
		);
		expect(
			screen.getByRole('link', { name: 'Start a new import' }),
		).toBeInTheDocument();
	});

	it('WHEN a dialog has only a description THEN it renders no empty body under it', () => {
		render(
			<Modal
				open
				onClose={() => {}}
				title="Revoke this key?"
				description="Its scripts stop working."
			/>,
		);

		const dialog = screen.getByRole('dialog');
		expect(dialog).toHaveAccessibleDescription('Its scripts stop working.');
		expect(dialog.children).toHaveLength(1);
	});
});

describe('Modal motion', () => {
	it('WHEN a dialog opens THEN it only fades and zooms in place, the zoom only where motion is allowed, over an unblurred dim', async () => {
		render(
			<Modal open onClose={() => {}} title="Revoke this key?">
				Its scripts stop working.
			</Modal>,
		);
		const dialog = await screen.findByRole('dialog');
		const classes = dialog.className.split(/\s+/);

		expect(classes.filter((name) => name.includes('slide-'))).toStrictEqual([]);
		expect(classes.filter((name) => name.includes('zoom-'))).not.toHaveLength(
			0,
		);
		for (const name of classes.filter((c) => c.includes('zoom-'))) {
			expect(name).toMatch(/^motion-safe:/);
		}
		expect(document.querySelector('.bg-overlay')).not.toHaveClass(
			'backdrop-blur-sm',
		);
	});
});

describe('ModalProvider', () => {
	it("WHEN a modal's onClose closes it again THEN onClose runs once and the dialog goes", async () => {
		const modals = renderModals();
		const onClose = vi.fn(() => modals().closeModal(id));
		const id = openFrom(modals, {
			title: 'Cancel job?',
			children: 'It stops.',
			onClose,
		});
		await screen.findByRole('dialog');

		act(() => modals().closeModal(id));

		expect(onClose).toHaveBeenCalledTimes(1);
		await waitFor(() =>
			expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
		);
	});

	it('WHEN every modal is closed and an onClose closes them all again THEN each onClose runs once', () => {
		const modals = renderModals();
		const first = vi.fn(() => modals().closeAllModals());
		const second = vi.fn();
		openFrom(modals, { title: 'One', children: 'One.', onClose: first });
		openFrom(modals, { title: 'Two', children: 'Two.', onClose: second });

		act(() => modals().closeAllModals());

		expect(first).toHaveBeenCalledTimes(1);
		expect(second).toHaveBeenCalledTimes(1);
		expect(modals().modals).toStrictEqual([]);
	});

	it('WHEN a modal opened with dismissOnOutsideClick off is pressed outside THEN it stays open', async () => {
		const modals = renderModals();
		openFrom(modals, {
			title: 'Revoke every key?',
			children: 'Every script stops.',
			dismissOnOutsideClick: false,
		});
		await screen.findByRole('dialog');
		await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

		fireEvent.pointerDown(document.body);

		expect(screen.getByRole('dialog')).toBeInTheDocument();
		expect(modals().modals).toHaveLength(1);
	});
});
