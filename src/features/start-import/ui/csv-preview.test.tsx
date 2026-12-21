import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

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
		rowsAreExact: true,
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

const cellText = (text: string) =>
	within(screen.getByRole('cell', { name: text })).getByText(text);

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

	it("WHEN a column isn't one Relay reads THEN its heading keeps the file's own name, marked not imported", () => {
		renderPreview(
			['sku', 'name', 'price', 'currency', 'Brand', 'image url', 'constructor'],
			[['A-1', 'Mug', '9.50', 'EUR', 'Acme', IMAGE, 'x']],
		);

		expect(headings()).toStrictEqual([
			'SKU',
			'Name',
			'Price',
			'Currency',
			'Brand not imported',
			'image url not imported',
			'constructor not imported',
		]);
	});

	it("WHEN the file's own column is called Image THEN it is marked not imported, unlike the imageUrl column Relay reads", () => {
		renderPreview(
			['sku', 'name', 'price', 'currency', 'Image', 'imageUrl'],
			[['A-1', 'Mug', '9.50', 'EUR', IMAGE, IMAGE]],
		);

		expect(
			screen.getByRole('columnheader', { name: 'Image not imported' }),
		).toBeInTheDocument();
		expect(
			screen.getByRole('columnheader', { name: 'Image' }),
		).toBeInTheDocument();
		expect(screen.getAllByRole('link')).toHaveLength(1);
		expect(cellText(IMAGE)).toHaveClass('text-muted-foreground');
	});

	it('WHEN the header names a column twice THEN the earlier one is marked not imported, as Relay keeps the last', () => {
		renderPreview(
			['sku', 'name', 'price', 'currency', 'Name', 'imageUrl', 'IMAGEURL'],
			[['A-1', 'Mug', '9.50', 'EUR', 'Big mug', IMAGE, IMAGE]],
		);

		expect(headings()).toStrictEqual([
			'SKU',
			'Name not imported',
			'Price',
			'Currency',
			'Name',
			'Image not imported',
			'Image',
		]);
		expect(cellText('Mug')).toHaveClass('text-muted-foreground');
		expect(cellText('Big mug')).not.toHaveClass('text-muted-foreground');
		expect(screen.getAllByRole('link')).toHaveLength(1);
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

	it("WHEN an image cell's text isn't a link THEN it is held to the width of any other text column, and cut like it", () => {
		renderPreview(
			['sku', 'name', 'price', 'currency', 'imageUrl', 'Brand'],
			[['A-1', 'Mug', '9.50', 'EUR', 'mug.jpg', 'Acme']],
		);

		expect(cellText('mug.jpg')).toHaveClass('max-w-60', 'line-clamp-2');
		expect(cellText('Acme')).toHaveClass('max-w-60', 'line-clamp-2');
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
				csv={{
					...checkedCsv(['sku'], [['A-1']]),
					estimatedRows: 1_200,
					rowsAreExact: false,
				}}
			/>,
		);

		expect(screen.getByText('First row of about 1,200 rows')).toBeVisible();
	});

	it('WHEN every row of the file shows THEN it gives the count alone', () => {
		renderPreview(['sku'], [['A-1'], ['A-2'], ['A-3']]);

		expect(screen.getByText('3 rows')).toBeVisible();
	});

	it('WHEN the row count is lower than the rows the preview shows THEN it gives the rows shown', () => {
		render(
			<CsvPreview
				fileName="products.csv"
				csv={{
					...checkedCsv(['sku'], [['A-1'], ['A-2'], ['A-3']]),
					estimatedRows: 1,
				}}
			/>,
		);

		expect(screen.getByText('3 rows')).toBeVisible();
	});

	it('WHEN an estimated count is lower than the rows the preview shows THEN it says only which rows show', () => {
		render(
			<CsvPreview
				fileName="products.csv"
				csv={{
					...checkedCsv(['sku'], [['A-1'], ['A-2']]),
					estimatedRows: 1,
					rowsAreExact: false,
				}}
			/>,
		);

		expect(screen.getByText('First 2 rows')).toBeVisible();
	});
});

describe('CsvPreview cut text', () => {
	const NAME = 'Organic cotton crew-neck t-shirt, washed navy';
	const SKU = `SKU-${'7'.repeat(76)}`;
	const overflowing = new Set<string>();
	let resize: () => void = () => {};

	// jsdom lays nothing out: a block's text overflows when a test says so, and a resize is a call.
	function stubLayout(): void {
		vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(32);
		vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(
			function (this: HTMLElement) {
				const text = this.textContent ?? '';
				return [...overflowing].some((cut) => text.includes(cut)) ? 48 : 32;
			},
		);
		vi.stubGlobal(
			'ResizeObserver',
			class {
				constructor(callback: () => void) {
					resize = callback;
				}
				observe(): void {}
				unobserve(): void {}
				disconnect(): void {}
			},
		);
	}

	afterEach(() => {
		overflowing.clear();
		resize = () => {};
		vi.restoreAllMocks();
	});

	const toggle = (name: string) => screen.queryByRole('button', { name });

	it("WHEN a cell's text runs past its two lines THEN Show full text shows it whole and turns into Cut long text, which cuts it again", async () => {
		const user = userEvent.setup();
		stubLayout();
		overflowing.add(NAME);
		renderPreview(['sku', 'name'], [['A-1', NAME]]);

		const name = cellText(NAME);
		expect(name).toHaveClass('line-clamp-2');

		await user.click(toggle('Show full text') as HTMLElement);

		expect(name).not.toHaveClass('line-clamp-2');
		expect(toggle('Show full text')).not.toBeInTheDocument();
		const cutAgain = toggle('Cut long text') as HTMLElement;
		expect(cutAgain).not.toHaveAttribute('aria-pressed');

		await user.click(cutAgain);

		expect(name).toHaveClass('line-clamp-2');
		expect(toggle('Show full text')).toBeInTheDocument();
	});

	it('WHEN Cut long text is pressed and nothing runs past two lines any more THEN the toggle keeps focus until focus moves on, and only then goes', async () => {
		const user = userEvent.setup();
		stubLayout();
		overflowing.add(NAME);
		renderPreview(['sku', 'name'], [['A-1', NAME]]);
		await user.click(toggle('Show full text') as HTMLElement);
		overflowing.clear();

		await user.click(toggle('Cut long text') as HTMLElement);

		expect(toggle('Show full text')).toHaveFocus();

		await user.tab();

		expect(toggle('Show full text')).not.toBeInTheDocument();
	});

	it('WHEN no cut text runs past its two lines THEN there is no Show full text, however long a SKU is, as a SKU is never cut', () => {
		stubLayout();
		overflowing.add(SKU);
		renderPreview(['sku', 'name'], [[SKU, NAME]]);

		expect(cellText(SKU)).not.toHaveClass('line-clamp-2');
		expect(toggle('Show full text')).not.toBeInTheDocument();
	});

	it('WHEN the table is resized THEN Show full text comes and goes with the text it cuts', () => {
		stubLayout();
		renderPreview(['sku', 'description'], [['A-1', NAME]]);
		expect(toggle('Show full text')).not.toBeInTheDocument();

		overflowing.add(NAME);
		act(() => resize());

		expect(toggle('Show full text')).toBeInTheDocument();

		overflowing.clear();
		act(() => resize());

		expect(toggle('Show full text')).not.toBeInTheDocument();
	});

	it("WHEN a picture fails to load and its link's text runs past two lines THEN Show full text shows, and the text keeps a readable width", async () => {
		const user = userEvent.setup();
		stubLayout();
		overflowing.add(IMAGE);
		renderPreview(
			['sku', 'name', 'price', 'currency', 'imageUrl'],
			[['A-1', 'Mug', '9.50', 'EUR', IMAGE]],
		);
		expect(toggle('Show full text')).not.toBeInTheDocument();

		fireEvent.error(imageLink().querySelector('img') as HTMLImageElement);
		act(() => resize());

		const text = within(imageLink()).getByText(IMAGE);
		expect(text).toHaveClass('min-w-40', 'wrap-anywhere', 'line-clamp-2');
		expect(text).not.toHaveClass('break-all');

		await user.click(toggle('Show full text') as HTMLElement);

		expect(text).not.toHaveClass('line-clamp-2');
	});
});
