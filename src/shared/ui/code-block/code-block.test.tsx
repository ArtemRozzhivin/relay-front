import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CodeBlock } from './code-block';

const COMMAND = 'curl "https://relay.example.test/jobs?limit=1"';

describe('CodeBlock', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		window.getSelection()?.removeAllRanges();
	});

	it('WHEN it wraps and has a copy label THEN the code shows with a labelled Copy that copies it', async () => {
		const user = userEvent.setup();
		render(<CodeBlock code={COMMAND} copyLabel="Copy key" showCopyLabel />);

		expect(screen.getByText(COMMAND)).toBeVisible();
		expect(screen.queryByRole('region')).not.toBeInTheDocument();
		await user.click(screen.getByRole('button', { name: 'Copy key' }));

		await expect(navigator.clipboard.readText()).resolves.toBe(COMMAND);
	});

	it('WHEN it scrolls THEN the code sits in a named region the keyboard can reach', () => {
		render(<CodeBlock code={COMMAND} overflow="scroll" label="Example" />);

		const region = screen.getByRole('region', { name: 'Example' });
		expect(region).toHaveAttribute('tabindex', '0');
		expect(region).toHaveTextContent(COMMAND);
	});

	it('WHEN there is no copy label THEN there is no Copy button', () => {
		render(<CodeBlock code={COMMAND} overflow="scroll" label="Example" />);

		expect(screen.queryByRole('button')).not.toBeInTheDocument();
	});

	it('WHEN the clipboard refuses THEN Copy selects the code itself for copying by hand', async () => {
		const user = userEvent.setup();
		vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(
			new Error('denied'),
		);
		render(
			<CodeBlock
				code={COMMAND}
				overflow="scroll"
				label="Example"
				copyLabel="Copy example"
			/>,
		);

		await user.click(screen.getByRole('button', { name: 'Copy example' }));

		expect(window.getSelection()?.toString()).toBe(COMMAND);
	});

	it.each([
		['wraps', <CodeBlock key="wrap" code={COMMAND} />],
		[
			'scrolls',
			<CodeBlock
				key="scroll"
				code={COMMAND}
				overflow="scroll"
				label="Example"
			/>,
		],
	])(
		'WHEN it %s THEN its code is marked for page translators to leave alone',
		(_how, block) => {
			render(block);

			const code = screen.getByText(COMMAND);
			expect(code.tagName).toBe('CODE');
			expect(code).toHaveAttribute('translate', 'no');
			expect(code).toHaveClass('notranslate');
		},
	);
});
