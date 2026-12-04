import { useRef } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CopyButton } from './copy-button';

const REQUEST_ID = '3f2b8c1e-9d4a-4e7b-8f60-2a1c5d9e7b34';

function ReferenceLine(): React.JSX.Element {
	const ref = useRef<HTMLElement>(null);
	return (
		<p>
			Reference: <code ref={ref}>{REQUEST_ID}</code>
			<CopyButton value={REQUEST_ID} targetRef={ref} label="Copy reference" />
		</p>
	);
}

function SecretField(): React.JSX.Element {
	const ref = useRef<HTMLInputElement>(null);
	return (
		<>
			<input ref={ref} readOnly aria-label="Secret" value="rk_live_secret" />
			<CopyButton
				value="rk_live_secret"
				targetRef={ref}
				label="Copy key"
				showLabel
			/>
		</>
	);
}

describe('CopyButton', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		window.getSelection()?.removeAllRanges();
	});

	it('WHEN clicked and the clipboard accepts THEN the value is copied and "Copied" is announced', async () => {
		const user = userEvent.setup();
		render(<ReferenceLine />);

		await user.click(screen.getByRole('button', { name: 'Copy reference' }));

		await expect(navigator.clipboard.readText()).resolves.toBe(REQUEST_ID);
		expect(screen.getByRole('status')).toHaveTextContent('Copied');
	});

	it('WHEN the clipboard rejects THEN the target text is selected and that is announced', async () => {
		const user = userEvent.setup();
		vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(
			new DOMException('Write permission denied.', 'NotAllowedError'),
		);
		render(<ReferenceLine />);

		await user.click(screen.getByRole('button', { name: 'Copy reference' }));

		expect(window.getSelection()?.toString()).toBe(REQUEST_ID);
		expect(screen.getByRole('status')).toHaveTextContent(
			"Couldn't copy. The text is selected: copy it by hand.",
		);
		expect(screen.getByRole('status')).not.toHaveTextContent('Copied');
	});

	it('WHEN the clipboard is missing (no secure context) THEN the target text is selected', async () => {
		const user = userEvent.setup();
		vi.spyOn(navigator, 'clipboard', 'get').mockReturnValue(
			undefined as unknown as Clipboard,
		);
		render(<ReferenceLine />);

		await user.click(screen.getByRole('button', { name: 'Copy reference' }));

		expect(window.getSelection()?.toString()).toBe(REQUEST_ID);
	});

	it('WHEN the target is an input and the clipboard rejects THEN its whole value is selected', async () => {
		const user = userEvent.setup();
		vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(
			new Error('denied'),
		);
		render(<SecretField />);

		await user.click(screen.getByRole('button', { name: 'Copy key' }));

		const input = screen.getByRole<HTMLInputElement>('textbox', {
			name: 'Secret',
		});
		expect(input).toHaveFocus();
		expect(input.selectionStart).toBe(0);
		expect(input.selectionEnd).toBe('rk_live_secret'.length);
	});
});
