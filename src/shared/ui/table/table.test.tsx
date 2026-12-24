import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { watchLiveRegions } from '@/__tests__/live-region';

import { Table, TableBody, TableCell, TableRow } from './table';
import { TableColumnsHeader, TableSkeleton } from './table-skeleton';

const GLOBALS_CSS = path.resolve(process.cwd(), 'src/app/styles/globals.css');

function renderTable(scrollRegionLabel?: string, className?: string) {
	return render(
		<Table
			aria-label="Sample bad rows"
			scrollRegionLabel={scrollRegionLabel}
			className={className}
		>
			<TableBody>
				<TableRow>
					<TableCell>Line 4</TableCell>
				</TableRow>
			</TableBody>
		</Table>,
	);
}

function cssBlock(css: string, opening: string): string {
	const start = css.indexOf(opening);
	if (start === -1) throw new Error(`${opening} is not in globals.css`);
	let depth = 0;
	for (let index = css.indexOf('{', start); index < css.length; index++) {
		if (css[index] === '{') depth++;
		if (css[index] === '}' && --depth === 0) {
			return css.slice(start, index + 1);
		}
	}
	throw new Error(`${opening} is never closed`);
}

describe('Table', () => {
	it('WHEN a table is wider than its panel THEN it scrolls sideways in a full-width box of its own, which shades the edges it can scroll past', () => {
		renderTable(undefined, 'min-w-max');

		const table = screen.getByRole('table', { name: 'Sample bad rows' });
		const box = table.parentElement;
		expect(box).toHaveAttribute('data-slot', 'table-container');
		expect(box).toHaveClass('w-full', 'overflow-x-auto', 'scroll-shadow-x');
		expect(table).toHaveClass('w-full', 'min-w-max');
		expect(box).not.toHaveClass('min-w-max');
	});

	it('WHEN a browser has no scroll-driven animations THEN the scroll shadows never animate, so no table is shaded', () => {
		const utility = cssBlock(
			readFileSync(GLOBALS_CSS, 'utf8'),
			'@utility scroll-shadow-x',
		);
		const guard = cssBlock(utility, '@supports (animation-timeline: scroll())');

		expect(utility.replace(guard, '')).not.toMatch(/animation/);
		expect(guard).toMatch(/animation: scroll-shadow-x linear both;/);
		expect(guard).toMatch(/animation-timeline: scroll\(self inline\);/);
	});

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
