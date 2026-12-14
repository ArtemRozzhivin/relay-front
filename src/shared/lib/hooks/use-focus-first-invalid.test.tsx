import type { JSX } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useFocusFirstInvalid } from './use-focus-first-invalid';

function Form({
	submitCount,
	invalid,
}: {
	submitCount: number;
	invalid: boolean;
}): JSX.Element {
	const ref = useFocusFirstInvalid<HTMLFormElement>(submitCount);
	return (
		<form ref={ref}>
			<input aria-label="Email" />
			<input aria-label="Name" aria-invalid={invalid} />
		</form>
	);
}

function focusEventsOn(element: HTMLElement): { count: () => number } {
	let count = 0;
	element.addEventListener('focus', () => {
		count += 1;
	});
	return { count: () => count };
}

describe('useFocusFirstInvalid', () => {
	it('WHEN the form has not been submitted THEN focus stays where it is', () => {
		render(<Form submitCount={0} invalid />);

		expect(document.body).toHaveFocus();
	});

	it('WHEN a submit leaves a field invalid THEN focus moves to it', () => {
		const { rerender } = render(<Form submitCount={0} invalid={false} />);
		screen.getByRole('textbox', { name: 'Email' }).focus();

		rerender(<Form submitCount={1} invalid />);

		expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus();
	});

	it('WHEN the invalid field already holds focus THEN it is focused again, so its message is read', () => {
		const { rerender } = render(<Form submitCount={0} invalid={false} />);
		const name = screen.getByRole('textbox', { name: 'Name' });
		name.focus();
		const focusEvents = focusEventsOn(name);

		rerender(<Form submitCount={1} invalid />);

		expect(name).toHaveFocus();
		expect(focusEvents.count()).toBe(1);
	});

	it('WHEN a submit leaves nothing invalid THEN focus stays where it is', () => {
		const { rerender } = render(<Form submitCount={0} invalid={false} />);
		const email = screen.getByRole('textbox', { name: 'Email' });
		email.focus();

		rerender(<Form submitCount={1} invalid={false} />);

		expect(email).toHaveFocus();
	});
});
