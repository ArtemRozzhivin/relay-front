import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { FactList, FactListSkeleton } from './fact-list';

describe('FactList', () => {
	it('WHEN facts are given THEN each label names its value in a description list', () => {
		render(
			<FactList
				facts={[
					{ key: 'rows', label: 'Rows read', value: '120' },
					{ key: 'invalid', label: 'Invalid rows', value: '2' },
				]}
			/>,
		);

		expect(
			screen.getAllByRole('term').map((term) => term.textContent),
		).toStrictEqual(['Rows read', 'Invalid rows']);
		expect(
			screen.getAllByRole('definition').map((value) => value.textContent),
		).toStrictEqual(['120', '2']);
	});

	it('WHEN a fact is wide THEN it spans the whole row', () => {
		render(
			<FactList
				facts={[
					{ key: 'key', label: 'File key', value: 'uploads/a.csv', wide: true },
				]}
			/>,
		);

		expect(screen.getByRole('term').parentElement).toHaveClass('col-span-full');
	});

	it('WHEN the layout is rows THEN each fact is a line with its label beside its value, and a wide one stacks them', () => {
		render(
			<FactList
				layout="rows"
				facts={[
					{ key: 'attempts', label: 'Attempts', value: '1 of 5' },
					{ key: 'reference', label: 'Reference', value: 'abc', wide: true },
				]}
			/>,
		);

		const [attempts, reference] = screen
			.getAllByRole('term')
			.map((term) => term.parentElement);
		expect(attempts?.parentElement).toHaveClass('flex', 'flex-col');
		expect(attempts?.parentElement).not.toHaveClass('grid');
		expect(attempts).toHaveClass('items-baseline');
		expect(attempts).not.toHaveClass('flex-col');
		expect(reference).toHaveClass('flex-col');
		expect(reference).not.toHaveClass('col-span-full');
	});

	it('WHEN the columns are wide-first THEN the first fact takes two of four columns and the rest one each', () => {
		render(
			<FactList
				columns="wide-first"
				facts={[
					{ key: 'email', label: 'Email', value: 'ada@example.com' },
					{ key: 'role', label: 'Role', value: 'Admin' },
					{ key: 'since', label: 'Member since', value: 'Dec 5, 2026' },
				]}
			/>,
		);

		const [email, role, since] = screen
			.getAllByRole('term')
			.map((term) => term.parentElement);
		expect(email?.parentElement).toHaveClass('grid-cols-1', 'sm:grid-cols-4');
		expect(email).toHaveClass('sm:col-span-2');
		expect(role).not.toHaveClass('sm:col-span-2');
		expect(since).not.toHaveClass('sm:col-span-2');
	});

	it('WHEN the layout is figures THEN the facts wrap in a row with each label over its value, given as it is', () => {
		render(
			<FactList
				layout="figures"
				facts={[
					{ key: 'rows', label: 'Rows read', value: <strong>1,200</strong> },
					{ key: 'invalid', label: 'Invalid rows', value: '12', wide: true },
				]}
			/>,
		);

		const [rows, invalid] = screen
			.getAllByRole('term')
			.map((term) => term.parentElement);
		expect(rows?.parentElement?.tagName).toBe('DL');
		expect(rows?.parentElement).toHaveClass('flex', 'flex-wrap', 'gap-x-10');
		expect(rows?.parentElement).not.toHaveClass('grid');
		expect(rows).toHaveClass('flex-col', 'gap-0.5');
		expect(invalid).not.toHaveClass('col-span-full');
		expect(screen.getAllByRole('definition')[0].firstElementChild).toBe(
			screen.getByText('1,200'),
		);
		expect(screen.getAllByRole('definition')[1].innerHTML).toBe('12');
	});

	it('WHEN there are no facts THEN nothing renders', () => {
		const { container } = render(<FactList facts={[]} />);

		expect(container).toBeEmptyDOMElement();
	});
});

describe('FactListSkeleton', () => {
	it('WHEN it stands in for facts THEN it shows one placeholder each, on the same grid', () => {
		const { container } = render(<FactListSkeleton count={4} />);
		const grid = container.firstElementChild;

		expect(grid?.children).toHaveLength(4);
		expect(grid).toHaveClass('grid', 'sm:grid-cols-3', 'lg:grid-cols-4');
	});
});
