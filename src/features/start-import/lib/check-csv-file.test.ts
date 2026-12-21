import { beforeEach, describe, expect, it, vi } from 'vitest';

import { installNodeFormData } from '@/__tests__/test-utils';

import { MAX_FILE_BYTES, PREVIEW_BYTES, SAMPLE_CSV_HEADER } from '../config';
import {
	checkCsvFile,
	type CsvProblem,
	csvProblemMessage,
} from './check-csv-file';

const csvFile = (parts: BlobPart[], name = 'products.csv') =>
	new File(parts, name, { type: 'text/csv' });

beforeEach(async () => {
	// jsdom's Blob can't arrayBuffer(); Node's can.
	await installNodeFormData();
});

describe('checkCsvFile', () => {
	describe('WHEN the file is one Relay can import', () => {
		it('WHEN the header names sku, name, price and currency THEN it passes, with the header and rows', async () => {
			const check = await checkCsvFile(
				csvFile(['sku,name,price,currency\nA-1,Mug,9.50,EUR\n']),
			);

			expect(check).toStrictEqual({
				ok: true,
				csv: {
					header: {
						cells: ['sku', 'name', 'price', 'currency'],
						columns: 4,
						bytes: 24,
						lineEnding: '\n',
					},
					rows: [['A-1', 'Mug', '9.50', 'EUR']],
					estimatedRows: 1,
					rowsAreExact: true,
				},
			});
		});

		it('WHEN the whole file fits in the first 64 KiB THEN its rows are counted, past the 10 the preview keeps', async () => {
			const rows = Array.from(
				{ length: 2_500 },
				(_, index) => `A-${index},Mug,9.50,EUR\n`,
			);

			const check = await checkCsvFile(
				csvFile(['sku,name,price,currency\n', ...rows]),
			);

			expect(check.ok && check.csv.rows).toHaveLength(10);
			expect(check.ok && check.csv.estimatedRows).toBe(2_500);
			expect(check.ok && check.csv.rowsAreExact).toBe(true);
		});

		it('WHEN the file is larger than 64 KiB THEN its rows are estimated from that one read, and the rest is never read', async () => {
			const row = 'A-0001,Mug,9.50,EUR\n';
			const file = csvFile(['sku,name,price,currency\n', row.repeat(20_000)]);
			const slice = vi.spyOn(file, 'slice');

			const check = await checkCsvFile(file);

			expect(check.ok && check.csv.estimatedRows).toBe(20_000);
			expect(check.ok && check.csv.rowsAreExact).toBe(false);
			expect(slice).toHaveBeenCalledExactlyOnceWith(0, PREVIEW_BYTES);
		});

		it('WHEN the header is SKU,Name,Price,Currency THEN case is ignored and it passes', async () => {
			const check = await checkCsvFile(
				csvFile(['SKU,Name,Price,Currency\r\nA-1,Mug,9.50,EUR\r\n']),
			);

			expect(check.ok).toBe(true);
		});

		it('WHEN the file starts with a byte-order mark THEN the BOM is not part of the first column and it passes', async () => {
			const check = await checkCsvFile(
				csvFile(['﻿sku,name,price,currency\nA-1,Mug,9.50,EUR\n']),
			);

			expect(check.ok && check.csv.header.cells[0]).toBe('sku');
			expect(check.ok && check.csv.header.bytes).toBe(3 + 24);
		});

		it('WHEN the header carries extra columns, in any order THEN it passes', async () => {
			const check = await checkCsvFile(
				csvFile(['Currency,ID,imageUrl,Price,Name,SKU,Vendor\n']),
			);

			expect(check.ok).toBe(true);
		});

		it('WHEN header cells are quoted or padded with spaces THEN they still name the columns', async () => {
			const check = await checkCsvFile(
				csvFile(['"sku", "name" ,  price ,"Currency"\n']),
			);

			expect(check.ok && check.csv.header.cells).toStrictEqual([
				'sku',
				'name',
				'price',
				'Currency',
			]);
		});

		it('WHEN a quoted header cell holds spaces around the name THEN it still names the column, as the API trims it', async () => {
			const check = await checkCsvFile(
				csvFile(['" sku "," Name ",price,currency\n']),
			);

			expect(check.ok).toBe(true);
		});

		it('WHEN blank lines come before the header THEN the first line with content is the header, as the API reads it', async () => {
			const check = await checkCsvFile(
				csvFile(['\n  \r\nsku,name,price,currency\nA-1,Mug,9.50,EUR\n']),
			);

			expect(check.ok && check.csv.header.cells).toStrictEqual([
				'sku',
				'name',
				'price',
				'currency',
			]);
			expect(check.ok && check.csv.header.bytes).toBe(5 + 24);
		});

		it('WHEN the name ends in .CSV THEN the extension is matched without case', async () => {
			const check = await checkCsvFile(
				csvFile(['sku,name,price,currency\n'], 'EXPORT.CSV'),
			);

			expect(check.ok).toBe(true);
		});

		it('WHEN the file holds only the sample header THEN it passes', async () => {
			const check = await checkCsvFile(csvFile([SAMPLE_CSV_HEADER]));

			expect(check.ok && check.csv.header.cells).toStrictEqual([
				'sku',
				'name',
				'price',
				'currency',
				'description',
				'imageUrl',
			]);
			expect(check.ok && check.csv.header.lineEnding).toBe('');
		});

		it('WHEN the file is exactly 50 MB THEN it passes, and only its first 64 KiB is read', async () => {
			const header = 'sku,name,price,currency\n';
			const file = csvFile([
				header,
				new Uint8Array(MAX_FILE_BYTES - header.length),
			]);
			const slice = vi.spyOn(file, 'slice');

			const check = await checkCsvFile(file);

			expect(file.size).toBe(MAX_FILE_BYTES);
			expect(check.ok).toBe(true);
			expect(slice).toHaveBeenCalledExactlyOnceWith(0, PREVIEW_BYTES);
		});
		it('WHEN the required columns come first in a header of 65 000 empty columns THEN it still passes', async () => {
			const check = await checkCsvFile(
				csvFile([
					`sku,name,price,currency${','.repeat(65_000)}\n`,
					'A-1,Mug,9.50,EUR\n',
				]),
			);

			expect(check.ok && check.csv.header.columns).toBe(65_004);
		});
	});

	describe('WHEN the file is refused before it is read', () => {
		it.each([
			['products.xlsx', 'a spreadsheet'],
			['products.csv.txt', 'a .csv.txt'],
			['products', 'no extension'],
		])(
			'WHEN the name is %s (%s) THEN it is refused as not a CSV file, unread',
			async (name) => {
				const file = csvFile(['sku,name,price,currency\n'], name);
				const slice = vi.spyOn(file, 'slice');

				const check = await checkCsvFile(file);

				expect(check).toStrictEqual({
					ok: false,
					problem: { kind: 'not-csv' },
				});
				expect(slice).not.toHaveBeenCalled();
			},
		);

		it('WHEN the file is 0 bytes THEN it is refused as empty', async () => {
			const check = await checkCsvFile(csvFile([]));

			expect(check).toStrictEqual({ ok: false, problem: { kind: 'empty' } });
		});

		it('WHEN the file is 50 MB + 1 byte THEN it is refused as too large, unread', async () => {
			const file = csvFile([new Uint8Array(MAX_FILE_BYTES + 1)]);
			const slice = vi.spyOn(file, 'slice');

			const check = await checkCsvFile(file);

			expect(check).toStrictEqual({
				ok: false,
				problem: { kind: 'too-large' },
			});
			expect(slice).not.toHaveBeenCalled();
		});
	});

	describe('WHEN the header is wrong', () => {
		it('WHEN the file is separated by semicolons THEN it is refused with the semicolon explanation', async () => {
			const check = await checkCsvFile(
				csvFile(['sku;name;price;currency\nA-1;Mug;9,50;EUR\n']),
			);

			expect(check).toStrictEqual({
				ok: false,
				problem: { kind: 'semicolons' },
			});
		});

		it('WHEN a semicolon file quotes its header THEN it is still refused for its semicolons', async () => {
			const check = await checkCsvFile(
				csvFile(['"sku";"name";"price";"currency"\n']),
			);

			expect(check.ok === false && check.problem.kind).toBe('semicolons');
		});

		it('WHEN required columns are missing THEN it is refused, naming each missing column in order', async () => {
			const check = await checkCsvFile(
				csvFile(['SKU,Title,Cost,currency\nA-1,Mug,9.50,EUR\n']),
			);

			expect(check).toStrictEqual({
				ok: false,
				problem: { kind: 'missing-columns', missing: ['name', 'price'] },
			});
		});

		it('WHEN the header row runs past the first 64 KiB THEN it is refused as having no header', async () => {
			const longHeader = `sku,name,price,currency,${'x'.repeat(PREVIEW_BYTES)}\nA-1,Mug,9.50,EUR\n`;

			const check = await checkCsvFile(csvFile([longHeader]));

			expect(check).toStrictEqual({
				ok: false,
				problem: { kind: 'no-header' },
			});
		});

		it("WHEN the header's quote never closes THEN it is refused as having no header", async () => {
			const check = await checkCsvFile(
				csvFile(['sku,"name,price,currency\nA-1,Mug,9.50,EUR\n']),
			);

			expect(check).toStrictEqual({
				ok: false,
				problem: { kind: 'no-header' },
			});
		});

		it('WHEN the file holds only blank lines THEN it is refused as having no header', async () => {
			const check = await checkCsvFile(csvFile(['\r\n\n   \n']));

			expect(check).toStrictEqual({
				ok: false,
				problem: { kind: 'no-header' },
			});
		});
	});

	describe('WHEN a quote sits where the API refuses it', () => {
		const problemOf = async (text: string) => {
			const check = await checkCsvFile(csvFile([text]));
			return check.ok ? null : check.problem;
		};

		it('WHEN a cell Relay reads holds a quote it doesn’t open with THEN it is refused, naming the line and the column', async () => {
			expect(
				await problemOf(
					'SKU,Name,price,currency\nA-1,12" Pizza pan,9.50,EUR\n',
				),
			).toStrictEqual({ kind: 'stray-quote', line: 2, column: 'name' });
		});

		it('WHEN text follows a closing quote THEN it is refused the same way', async () => {
			expect(
				await problemOf(
					'sku,name,price,currency\nA-1,Mug,9.50,EUR\nA-2,"12" Pizza pan,9.50,EUR\n',
				),
			).toStrictEqual({ kind: 'stray-quote', line: 3, column: 'name' });
		});

		it.each([
			[
				'a column Relay ignores',
				'sku,name,price,currency,Size\nA-1,Pan,9.50,EUR,12"\n',
			],
			[
				'no column: past the header’s last',
				'sku,name,price,currency\nA-1,Pan,9.50,EUR,12"\n',
			],
		])(
			'WHEN the quote is in %s THEN the column is given by its number',
			async (_case, text) => {
				expect(await problemOf(text)).toStrictEqual({
					kind: 'stray-quote',
					line: 2,
					column: 5,
				});
			},
		);

		it('WHEN a quote in the header hides a required column THEN the quote is what is refused', async () => {
			expect(
				await problemOf('sku,"na"me,price,currency\nA-1,Mug,9.50,EUR\n'),
			).toStrictEqual({ kind: 'stray-quote', line: 1, column: 2 });
		});

		it('WHEN the header has every column and a quote in another THEN it is refused', async () => {
			expect(
				await problemOf('sku,name,price,currency,Size 12"\n'),
			).toStrictEqual({ kind: 'stray-quote', line: 1, column: 5 });
		});

		it('WHEN the header misses a column and a row holds a stray quote THEN the missing column comes first, as the API reads the header first', async () => {
			expect(
				await problemOf('sku,name,price\nA-1,12" Pizza pan,9.50\n'),
			).toStrictEqual({ kind: 'missing-columns', missing: ['currency'] });
		});

		it('WHEN every quote is escaped as CSV wants THEN it passes', async () => {
			const check = await checkCsvFile(
				csvFile(['sku,name,price,currency\r\nA-1,"12"" Pizza pan",9.50,EUR']),
			);

			expect(check.ok && check.csv.rows).toStrictEqual([
				['A-1', '12" Pizza pan', '9.50', 'EUR'],
			]);
		});
	});

	it("WHEN the browser can't read the file THEN it is refused as unreadable", async () => {
		const file = csvFile(['sku,name,price,currency\n']);
		const unreadable = {
			arrayBuffer: () =>
				Promise.reject(new DOMException('gone', 'NotReadableError')),
		};
		vi.spyOn(file, 'slice').mockReturnValue(unreadable as unknown as Blob);

		const check = await checkCsvFile(file);

		expect(check).toStrictEqual({
			ok: false,
			problem: { kind: 'unreadable' },
		});
	});
});

describe('csvProblemMessage', () => {
	it.each<[CsvProblem, string]>([
		[{ kind: 'not-csv' }, 'Choose a CSV file: its name must end in .csv.'],
		[{ kind: 'empty' }, 'This file is empty.'],
		[
			{ kind: 'too-large' },
			'This file is larger than 50 MB, the most Relay accepts.',
		],
		[{ kind: 'unreadable' }, "This file couldn't be read. Choose it again."],
		[
			{ kind: 'no-header' },
			'This file has no header row Relay can read. Its first row must name the columns sku, name, price and currency.',
		],
		[
			{ kind: 'semicolons' },
			'This file separates its columns with semicolons. Relay reads commas only: save it again with commas between the columns.',
		],
		[
			{ kind: 'missing-columns', missing: ['name', 'price'] },
			'The first row must name the columns sku, name, price and currency. Missing: name, price.',
		],
		[
			{ kind: 'stray-quote', line: 3, column: 'name' },
			'Line 3 has a " that Relay can\'t read, in the name column. Put the whole cell in double quotes and write each " inside it twice, as in "12"" Pizza pan".',
		],
		[
			{ kind: 'stray-quote', line: 1, column: 5 },
			'Line 1 has a " that Relay can\'t read, in column 5. Put the whole cell in double quotes and write each " inside it twice, as in "12"" Pizza pan".',
		],
	])('WHEN the problem is %o THEN the copy is the spec’s', (problem, copy) => {
		expect(csvProblemMessage(problem)).toBe(copy);
	});
});
