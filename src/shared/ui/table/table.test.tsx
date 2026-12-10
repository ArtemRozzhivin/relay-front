import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Table, TableBody, TableCell, TableRow } from './table';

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
