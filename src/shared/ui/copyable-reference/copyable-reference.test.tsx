import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CopyableReference } from './copyable-reference';

const REQUEST_ID = '3f2b8c1e-9d4a-4e7b-8f60-2a1c5d9e7b34';

describe('CopyableReference', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		window.getSelection()?.removeAllRanges();
	});

	it('WHEN it is shown with its prefix THEN it reads "Reference:" and the id, with a Copy reference button', () => {
		const { container } = render(
			<CopyableReference value={REQUEST_ID} withPrefix />,
		);

		expect(container).toHaveTextContent(`Reference: ${REQUEST_ID}`);
		expect(
			screen.getByRole('button', { name: 'Copy reference' }),
		).toBeInTheDocument();
	});

	it('WHEN it is shown without its prefix THEN only the id shows', () => {
		const { container } = render(<CopyableReference value={REQUEST_ID} />);

		expect(container).toHaveTextContent(REQUEST_ID);
		expect(container).not.toHaveTextContent('Reference:');
	});

	it('WHEN the clipboard refuses THEN the id alone is selected to copy by hand', async () => {
		const user = userEvent.setup();
		render(<CopyableReference value={REQUEST_ID} withPrefix />);
		vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(
			new Error('denied'),
		);

		await user.click(screen.getByRole('button', { name: 'Copy reference' }));

		expect(window.getSelection()?.toString()).toBe(REQUEST_ID);
	});
});
