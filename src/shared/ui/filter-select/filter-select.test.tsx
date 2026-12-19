import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { FilterSelect } from './filter-select';

const COLORS = ['red', 'blue'] as const;

const COLOR_LABELS = { red: 'Red', blue: 'Blue' };

type Color = (typeof COLORS)[number];

function renderFilter(value: Color | undefined, disabled = false) {
	const onChange = vi.fn();
	render(
		<FilterSelect
			label="Color"
			anyLabel="Any color"
			values={COLORS}
			labels={COLOR_LABELS}
			value={value}
			onChange={onChange}
			disabled={disabled}
		/>,
	);
	return { onChange, filter: screen.getByRole('combobox', { name: 'Color' }) };
}

describe('FilterSelect', () => {
	it('WHEN no value is set THEN it reads the "Any" option, listed first before every value by its label', async () => {
		const user = userEvent.setup();
		const { filter } = renderFilter(undefined);
		expect(filter).toHaveTextContent('Any color');

		await user.click(filter);

		expect(
			within(await screen.findByRole('listbox'))
				.getAllByRole('option')
				.map((option) => option.textContent),
		).toStrictEqual(['Any color', 'Red', 'Blue']);
	});

	it('WHEN a value is picked THEN onChange gets it, and picking "Any" gives null', async () => {
		const user = userEvent.setup();
		const { filter, onChange } = renderFilter('red');
		expect(filter).toHaveTextContent('Red');

		await user.click(filter);
		await user.click(await screen.findByRole('option', { name: 'Blue' }));
		await user.click(filter);
		await user.click(await screen.findByRole('option', { name: 'Any color' }));

		expect(onChange.mock.calls).toStrictEqual([['blue'], [null]]);
	});

	it('WHEN disabled THEN it does not open', async () => {
		const user = userEvent.setup();
		const { filter } = renderFilter(undefined, true);

		await user.click(filter);

		expect(filter).toBeDisabled();
		expect(screen.queryByRole('listbox')).toBeNull();
	});

	it('WHEN the label sits inside THEN the trigger shows it before the value, the name stays the label alone, and a set value marks the edge', () => {
		const { rerender } = render(
			<FilterSelect
				label="Color"
				anyLabel="Any"
				values={COLORS}
				labels={COLOR_LABELS}
				value={undefined}
				onChange={vi.fn()}
				labelPosition="inside"
			/>,
		);
		const filter = screen.getByRole('combobox', { name: 'Color' });
		expect(filter).toHaveTextContent('ColorAny');
		expect(filter).not.toHaveClass('border-primary-text');

		rerender(
			<FilterSelect
				label="Color"
				anyLabel="Any"
				values={COLORS}
				labels={COLOR_LABELS}
				value="blue"
				onChange={vi.fn()}
				labelPosition="inside"
			/>,
		);
		expect(filter).toHaveTextContent('ColorBlue');
		expect(filter).toHaveClass('border-primary-text');
	});
});
