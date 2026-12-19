import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import type { CheckedCsv } from '../lib';
import { CsvPreview } from './csv-preview';

const IMAGE = 'https://cdn.test/mug.jpg';

function checkedCsv(header: string[], rows: string[][]): CheckedCsv {
	return {
		header: {
			cells: header,
			columns: header.length,
			bytes: header.join(',').length + 1,
			lineEnding: '\n',
		},
		rows,
		estimatedRows: rows.length,
	};
}

function renderPreview(header: string[], rows: string[][]) {
	return render(
		<CsvPreview fileName="products.csv" csv={checkedCsv(header, rows)} />,
	);
}

const imageLink = () =>
	screen.getByRole('link', { name: `${IMAGE} (opens in a new tab)` });

const headings = () =>
	screen.getAllByRole('columnheader').map((heading) => heading.textContent);

describe('CsvPreview headings', () => {
	it('WHEN the header names the columns Relay reads THEN each heading reads its label, in the order of the file', () => {
		renderPreview(
			['price', 'imageUrl', 'sku', 'description', 'name', 'currency'],
			[['9.50', IMAGE, 'A-1', 'Glazed', 'Mug', 'EUR']],
		);

		expect(headings()).toStrictEqual([
			'Price',
			'Image',
			'SKU',
			'Description',
			'Name',
			'Currency',
		]);
	});

	it("WHEN a column isn't one Relay reads THEN its heading keeps the file's own name", () => {
		renderPreview(
			['sku', 'name', 'price', 'currency', 'Brand', 'image url', 'constructor'],
			[['A-1', 'Mug', '9.50', 'EUR', 'Acme', IMAGE, 'x']],
		);

		expect(headings()).toStrictEqual([
			'SKU',
			'Name',
			'Price',
			'Currency',
			'Brand',
			'image url',
			'constructor',
		]);
	});

	it('WHEN the header writes a column in another case or with spaces around it THEN it reads the label all the same, as Relay matches it', () => {
		renderPreview(
			['SKU', ' Name ', 'PRICE', 'Currency', 'DeScRiPtIoN', ' ImageURL '],
			[['A-1', 'Mug', '9.50', 'EUR', 'Glazed', IMAGE]],
		);

		expect(headings()).toStrictEqual([
			'SKU',
			'Name',
			'Price',
			'Currency',
			'Description',
			'Image',
		]);
	});
});

describe('CsvPreview images', () => {
	it('WHEN a row has an image link THEN its cell shows the picture, which opens the link in a new tab without the page address, instead of the link text', () => {
		renderPreview(
			['sku', 'name', 'price', 'currency', 'imageUrl'],
			[['A-1', 'Mug', '9.50', 'EUR', IMAGE]],
		);

		const link = imageLink();
		expect(link).toHaveAttribute('href', IMAGE);
		expect(link).toHaveAttribute('target', '_blank');
		expect(link).toHaveAttribute('rel', 'noreferrer');
		const image = link.querySelector('img');
		expect(image).toHaveAttribute('src', IMAGE);
		expect(image).toHaveAttribute('referrerpolicy', 'no-referrer');
		expect(within(link).getByText(IMAGE)).toHaveClass('sr-only');
	});

	it('WHEN the picture fails to load THEN the cell shows the link text beside a broken-image mark, still opening the link', () => {
		renderPreview(
			['sku', 'name', 'price', 'currency', 'imageUrl'],
			[['A-1', 'Mug', '9.50', 'EUR', IMAGE]],
		);

		fireEvent.error(imageLink().querySelector('img') as HTMLImageElement);

		const link = imageLink();
		expect(link.querySelector('img')).toBeNull();
		expect(within(link).getByText(IMAGE)).not.toHaveClass('sr-only');
		expect(link).toHaveAttribute('href', IMAGE);
	});

	it('WHEN the header names the column in another case THEN its links show as pictures too', () => {
		renderPreview(
			['SKU', 'Name', 'Price', 'Currency', ' ImageURL '],
			[['A-1', 'Mug', '9.50', 'EUR', IMAGE]],
		);

		expect(imageLink().querySelector('img')).toHaveAttribute('src', IMAGE);
	});

	it('WHEN an image cell is not an http or https link THEN it shows as text, with no picture and no link', () => {
		renderPreview(
			['sku', 'name', 'price', 'currency', 'imageUrl'],
			[
				['A-1', 'Mug', '9.50', 'EUR', 'javascript:alert(1)'],
				['A-2', 'Cup', '4.00', 'EUR', 'mug.jpg'],
				['A-3', 'Jug', '12.00', 'EUR', ''],
			],
		);

		expect(screen.queryByRole('link')).not.toBeInTheDocument();
		expect(document.querySelector('img')).toBeNull();
		expect(
			screen.getByRole('cell', { name: 'javascript:alert(1)' }),
		).toBeVisible();
		expect(screen.getByRole('cell', { name: 'mug.jpg' })).toBeVisible();
	});

	it('WHEN a link sits in another column THEN it stays text', () => {
		renderPreview(
			['sku', 'name', 'price', 'currency', 'description'],
			[['A-1', 'Mug', '9.50', 'EUR', IMAGE]],
		);

		expect(screen.queryByRole('link')).not.toBeInTheDocument();
		expect(screen.getByRole('cell', { name: IMAGE })).toBeVisible();
	});
});

describe('CsvPreview header', () => {
	const LONG =
		'A glazed stoneware mug with a wide handle, a matte outside and room for a large coffee.';

	it('WHEN the whole file was read THEN it says how many rows the file holds, and how many of them show', () => {
		render(
			<CsvPreview
				fileName="products.csv"
				csv={{
					...checkedCsv(['sku'], [['A-1'], ['A-2']]),
					estimatedRows: 87,
				}}
			/>,
		);

		expect(screen.getByText('First 2 of 87 rows')).toBeVisible();
	});

	it('WHEN the rows past the first 64 KB were estimated THEN the count says about', () => {
		render(
			<CsvPreview
				fileName="products.csv"
				csv={{ ...checkedCsv(['sku'], [['A-1']]), estimatedRows: 1_200 }}
				rowsAreEstimated
			/>,
		);

		expect(screen.getByText('First row of about 1,200 rows')).toBeVisible();
	});

	it('WHEN every row of the file shows THEN it gives the count alone', () => {
		renderPreview(['sku'], [['A-1'], ['A-2'], ['A-3']]);

		expect(screen.getByText('3 rows')).toBeVisible();
	});

	it('WHEN a cell holds more than two lines of text THEN it is cut to two lines until Show full text is pressed, and its whole text stays in the cell', async () => {
		const user = userEvent.setup();
		renderPreview(['sku', 'description'], [['A-1', LONG]]);

		const cell = screen.getByRole('cell', { name: LONG });
		const toggle = screen.getByRole('button', { name: 'Show full text' });
		expect(toggle).toHaveAttribute('aria-pressed', 'false');
		expect(cell.firstElementChild).toHaveClass('line-clamp-2');

		await user.click(toggle);

		expect(toggle).toHaveAttribute('aria-pressed', 'true');
		expect(cell.firstElementChild).not.toHaveClass('line-clamp-2');
	});

	it('WHEN no cell is long enough to be cut THEN there is no Show full text', () => {
		renderPreview(['sku', 'description'], [['A-1', 'Blue mug']]);

		expect(
			screen.queryByRole('button', { name: 'Show full text' }),
		).not.toBeInTheDocument();
	});
});
