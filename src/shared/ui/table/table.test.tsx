import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { watchLiveRegions } from '@/__tests__/live-region';

import { Table, TableBody, TableCell, TableRow } from './table';
import { TableColumnsHeader, TableSkeleton } from './table-skeleton';

function renderTable(scrollRegionLabel?: string) {
	return render(
		<Table aria-label="Sample bad rows" scrollRegionLabel={scrollRegionLabel}>
			<TableBody>
				<TableRow>
					<TableCell>Line 4</TableCell>
				</TableRow>
			</TableBody>
		</Table>,
	);
}

describe('Table', () => {
	it('WHEN it is given a scroll-region label THEN its scroll box is a named region the keyboard can reach', () => {
		renderTable('Sample bad rows');

		const region = screen.getByRole('region', { name: 'Sample bad rows' });
		expect(region).toHaveAttribute('tabindex', '0');
		expect(region).toContainElement(screen.getByRole('table'));
	});

	it('WHEN it has no scroll-region label THEN its scroll box is neither a region nor a tab stop', () => {
		renderTable();

		expect(screen.queryByRole('region')).not.toBeInTheDocument();
		expect(
			document.querySelector('[data-slot="table-container"]'),
		).not.toHaveAttribute('tabindex');
	});
});

describe('TableSkeleton', () => {
	it('WHEN rows are loading THEN placeholder rows show under the columns, out of the accessibility tree, and the loading label is announced', () => {
		const regions = watchLiveRegions();
		const { container } = render(
			<TableSkeleton
				columns={['Type', 'Status']}
				loadingLabel="Loading jobs…"
				rows={3}
			/>,
		);

		regions.expectReadOut(screen.getByRole('status'), 'Loading jobs…');
		expect(screen.queryByRole('table')).toBeNull();
		const table = container.querySelector('table');
		expect(table).toHaveAttribute('aria-hidden', 'true');
		expect(
			[...(table?.querySelectorAll('th') ?? [])].map((th) => th.textContent),
		).toStrictEqual(['Type', 'Status']);
		expect(table?.querySelectorAll('tbody tr')).toHaveLength(3);
		expect(table?.querySelectorAll('tbody td')).toHaveLength(6);
	});

	it('WHEN the table has a leading column THEN the placeholder rows have it too, before the named columns', () => {
		const { container } = render(
			<TableSkeleton
				columns={['Type', 'Status']}
				loadingLabel="Loading jobs…"
				rows={2}
				hasLeadingColumn
			/>,
		);

		const table = container.querySelector('table');
		expect(
			[...(table?.querySelectorAll('th') ?? [])].map((th) => th.textContent),
		).toStrictEqual(['', 'Type', 'Status']);
		expect(table?.querySelectorAll('tbody tr:first-child td')).toHaveLength(3);
	});
});

describe('TableColumnsHeader', () => {
	it('WHEN given a leading cell THEN it comes first, before the named columns', () => {
		render(
			<Table aria-label="Products">
				<TableColumnsHeader
					columns={['SKU', 'Name']}
					leading={<input type="checkbox" aria-label="Select all" />}
				/>
			</Table>,
		);

		const headers = screen.getAllByRole('columnheader');
		expect(headers).toHaveLength(3);
		expect(headers[0]).toContainElement(screen.getByLabelText('Select all'));
		expect(headers.slice(1).map((th) => th.textContent)).toStrictEqual([
			'SKU',
			'Name',
		]);
	});

	it('WHEN a column is aligned right THEN its header is too, and the others keep the start', () => {
		render(
			<Table aria-label="Products">
				<TableColumnsHeader
					columns={['Product', { label: 'Price', align: 'right' }]}
				/>
			</Table>,
		);

		expect(screen.getByRole('columnheader', { name: 'Price' })).toHaveClass(
			'text-right',
		);
		expect(
			screen.getByRole('columnheader', { name: 'Product' }),
		).not.toHaveClass('text-right');
	});
});
