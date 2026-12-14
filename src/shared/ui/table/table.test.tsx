import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { watchLiveRegions } from '@/__tests__/live-region';

import { Table, TableBody, TableCell, TableRow } from './table';
import { TableSkeleton } from './table-skeleton';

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
});
