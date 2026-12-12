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
