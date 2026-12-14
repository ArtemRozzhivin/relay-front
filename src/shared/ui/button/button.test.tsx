import type { FormEvent } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Button } from './button';

const submitted = vi.fn((event: FormEvent) => event.preventDefault());

afterEach(() => {
	submitted.mockClear();
});

describe('Button', () => {
	it('WHEN a button is aria-disabled THEN it looks disabled and stays focusable, with no class of its own', () => {
		render(<Button aria-disabled>Retry</Button>);

		const button = screen.getByRole('button', { name: 'Retry' });
		expect(button).toHaveClass(
			'aria-disabled:cursor-not-allowed',
			'aria-disabled:opacity-50',
		);
		expect(button).toBeEnabled();
	});

	it.each([
		['true', true],
		['"true"', 'true'],
	] as const)(
		'WHEN a button with aria-disabled %s is clicked, or pressed with Enter or Space THEN its onClick never runs and it keeps focus',
		async (_label, ariaDisabled) => {
			const user = userEvent.setup();
			const onClick = vi.fn();
			render(
				<Button aria-disabled={ariaDisabled} onClick={onClick}>
					Retry
				</Button>,
			);
			const button = screen.getByRole('button', { name: 'Retry' });

			await user.click(button);
			await user.keyboard('{Enter}');
			await user.keyboard(' ');

			expect(onClick).not.toHaveBeenCalled();
			expect(button).toHaveFocus();
		},
	);

	it('WHEN a button is aria-disabled="false" THEN a click, Enter and Space each run its onClick', async () => {
		const user = userEvent.setup();
		const onClick = vi.fn();
		render(
			<Button aria-disabled={false} onClick={onClick}>
				Retry
			</Button>,
		);

		await user.click(screen.getByRole('button', { name: 'Retry' }));
		await user.keyboard('{Enter}');
		await user.keyboard(' ');

		expect(onClick).toHaveBeenCalledTimes(3);
	});

	it('WHEN an aria-disabled submit button is clicked, or pressed with Enter or Space THEN its form is not submitted', async () => {
		const user = userEvent.setup();
		render(
			<form onSubmit={submitted}>
				<Button type="submit" aria-disabled>
					Save
				</Button>
			</form>,
		);

		await user.click(screen.getByRole('button', { name: 'Save' }));
		await user.keyboard('{Enter}');
		await user.keyboard(' ');

		expect(submitted).not.toHaveBeenCalled();
	});

	it('WHEN Enter is pressed in a field of a form whose submit button is aria-disabled THEN the form is not submitted', async () => {
		const user = userEvent.setup();
		render(
			<form onSubmit={submitted}>
				<input aria-label="Name" />
				<Button type="submit" aria-disabled>
					Save
				</Button>
			</form>,
		);

		await user.type(screen.getByLabelText('Name'), 'Shop{Enter}');

		expect(submitted).not.toHaveBeenCalled();
	});

	it('WHEN a submit button is no longer aria-disabled THEN a click and Enter in a field each submit its form', async () => {
		const user = userEvent.setup();
		const form = (ariaDisabled: boolean) => (
			<form onSubmit={submitted}>
				<input aria-label="Name" />
				<Button type="submit" aria-disabled={ariaDisabled}>
					Save
				</Button>
			</form>
		);
		const { rerender } = render(form(true));
		rerender(form(false));

		await user.click(screen.getByRole('button', { name: 'Save' }));
		await user.type(screen.getByLabelText('Name'), 'Shop{Enter}');

		expect(submitted).toHaveBeenCalledTimes(2);
	});

	it('WHEN an aria-disabled button renders as its child link THEN a click does not follow it', async () => {
		const user = userEvent.setup();
		render(
			<Button asChild aria-disabled>
				<a href="#next">Next</a>
			</Button>,
		);
		const link = screen.getByRole('link', { name: 'Next' });
		let followed: boolean | null = null;
		link.addEventListener('click', (event) => {
			queueMicrotask(() => {
				followed = !event.defaultPrevented;
			});
		});

		await user.click(link);

		expect(followed).toBe(false);
	});
});
