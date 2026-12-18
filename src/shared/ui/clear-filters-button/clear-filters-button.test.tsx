import { type JSX, useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ClearFiltersButton } from './clear-filters-button';

function Filters(): JSX.Element {
	const [isFiltered, setIsFiltered] = useState(true);

	return (
		<div>
			<label>
				Type
				<select defaultValue="import">
					<option value="import">Import</option>
				</select>
			</label>
			{isFiltered ? (
				<ClearFiltersButton onClick={() => setIsFiltered(false)} />
			) : null}
		</div>
	);
}

describe('ClearFiltersButton', () => {
	it('WHEN pressed THEN it calls onClick', async () => {
		const onClick = vi.fn();
		const user = userEvent.setup();
		render(<ClearFiltersButton onClick={onClick} />);

		await user.click(screen.getByRole('button', { name: 'Clear filters' }));

		expect(onClick).toHaveBeenCalledOnce();
	});

	it('WHEN pressed from the keyboard and the filters it cleared remove it THEN focus lands on the nearest control, not the body', async () => {
		const user = userEvent.setup();
		render(<Filters />);
		screen.getByRole('button', { name: 'Clear filters' }).focus();

		await user.keyboard('{Enter}');

		expect(
			screen.queryByRole('button', { name: 'Clear filters' }),
		).not.toBeInTheDocument();
		await waitFor(() =>
			expect(screen.getByRole('combobox', { name: 'Type' })).toHaveFocus(),
		);
	});

	it('WHEN given a label THEN it reads that instead', () => {
		render(<ClearFiltersButton onClick={() => {}} label="Clear search" />);

		expect(
			screen.getByRole('button', { name: 'Clear search' }),
		).toBeInTheDocument();
	});

	it('WHEN disabled THEN it can’t be pressed', () => {
		render(<ClearFiltersButton onClick={() => {}} disabled />);

		expect(
			screen.getByRole('button', { name: 'Clear filters' }),
		).toBeDisabled();
	});
});
