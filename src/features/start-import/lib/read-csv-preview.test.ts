import { beforeEach, describe, expect, it, vi } from 'vitest';

import { installNodeFormData } from '@/__tests__/test-utils';

import { MAX_PREVIEW_CELLS, PREVIEW_BYTES } from '../config';
import { readCsvPreview } from './read-csv-preview';

const HEADER = 'sku,name,price,currency\n';

const csvFile = (parts: BlobPart[]) =>
	new File(parts, 'products.csv', { type: 'text/csv' });

const utf8Length = (text: string) => new TextEncoder().encode(text).length;

beforeEach(async () => {
	// jsdom's Blob can't arrayBuffer(); Node's can.
	await installNodeFormData();
});

describe('readCsvPreview', () => {
	describe('WHEN cells use standard CSV quoting', () => {
		it('WHEN a quoted cell holds a comma THEN it stays one cell', async () => {
			const { rows } = await readCsvPreview(
				csvFile([HEADER, 'A-1,"Mug, large",9.50,EUR\n']),
			);

			expect(rows).toStrictEqual([['A-1', 'Mug, large', '9.50', 'EUR']]);
		});

		it('WHEN a quoted cell holds an escaped quote THEN "" reads as one quote', async () => {
			const { rows } = await readCsvPreview(
				csvFile([HEADER, 'A-1,"The ""Classic"" mug",9.50,EUR\n']),
			);

			expect(rows[0]?.[1]).toBe('The "Classic" mug');
		});

		it('WHEN a cell is only an escaped quote THEN it reads as one quote', async () => {
			const { rows } = await readCsvPreview(csvFile([HEADER, '"""",x\n']));

			expect(rows).toStrictEqual([['"', 'x']]);
		});

		it('WHEN rows end in CRLF THEN no cell keeps the carriage return', async () => {
			const { header, rows } = await readCsvPreview(
				csvFile([
					'sku,name,price,currency\r\nA-1,Mug,9.50,EUR\r\nB-2,Cup,4,USD\r\n',
				]),
			);

			expect(header?.cells).toStrictEqual(['sku', 'name', 'price', 'currency']);
			expect(header?.lineEnding).toBe('\r\n');
			expect(rows).toStrictEqual([
				['A-1', 'Mug', '9.50', 'EUR'],
				['B-2', 'Cup', '4', 'USD'],
			]);
		});

		it('WHEN a quoted cell spans lines THEN its line break belongs to the cell', async () => {
			const { rows } = await readCsvPreview(
				csvFile([HEADER, 'A-1,"Mug\r\nwith handle",9.50,EUR\nB-2,Cup,4,USD\n']),
			);

			expect(rows).toStrictEqual([
				['A-1', 'Mug\r\nwith handle', '9.50', 'EUR'],
				['B-2', 'Cup', '4', 'USD'],
			]);
		});

		it('WHEN cells have spaces around them THEN they are trimmed, and a quoted cell keeps its inside', async () => {
			const { rows } = await readCsvPreview(
				csvFile([HEADER, '  A-1 ,  " Mug "  ,9.50 , EUR\n']),
			);

			expect(rows).toStrictEqual([['A-1', ' Mug ', '9.50', 'EUR']]);
		});

		it('WHEN a row ends in an empty cell THEN the empty cell is kept', async () => {
			const { rows } = await readCsvPreview(
				csvFile([HEADER, 'A-1,Mug,9.50,EUR,\n']),
			);

			expect(rows).toStrictEqual([['A-1', 'Mug', '9.50', 'EUR', '']]);
		});

		it('WHEN rows end with a lone CR THEN each CR ends a row', async () => {
			const { header, rows } = await readCsvPreview(
				csvFile(['sku,name\rA-1,Mug\rB-2,Cup']),
			);

			expect(header?.lineEnding).toBe('\r');
			expect(rows).toStrictEqual([
				['A-1', 'Mug'],
				['B-2', 'Cup'],
			]);
		});
	});

	describe('WHEN the file has many rows or blank lines', () => {
		it('WHEN the file has more than 10 rows THEN the preview holds the first 10', async () => {
			const lines = Array.from(
				{ length: 25 },
				(_, row) => `S-${row},Item ${row},1.00,EUR\n`,
			);

			const { rows } = await readCsvPreview(csvFile([HEADER, ...lines]));

			expect(rows).toHaveLength(10);
			expect(rows[0]?.[0]).toBe('S-0');
			expect(rows[9]?.[0]).toBe('S-9');
		});

		it('WHEN blank lines sit between rows THEN they are skipped, as the API skips them', async () => {
			const { rows } = await readCsvPreview(
				csvFile([HEADER, '\nA-1,Mug,9.50,EUR\n\r\n   \nB-2,Cup,4,USD\n\n']),
			);

			expect(rows.map((row) => row[0])).toStrictEqual(['A-1', 'B-2']);
		});

		it('WHEN a quoted empty line sits between rows THEN it is a row, not a blank line', async () => {
			const { rows } = await readCsvPreview(csvFile([HEADER, '""\n']));

			expect(rows).toStrictEqual([['']]);
		});

		it('WHEN the last row has no line ending THEN it is still a row', async () => {
			const { rows } = await readCsvPreview(
				csvFile([HEADER, 'A-1,Mug,9.50,EUR']),
			);

			expect(rows).toStrictEqual([['A-1', 'Mug', '9.50', 'EUR']]);
		});
	});

	describe('WHEN the file is larger than the preview reads', () => {
		it('WHEN the file is over 64 KiB THEN only its first 64 KiB is read, and the row cut in two is left out', async () => {
			const row = 'A-1,Mug,9.50,EUR\n';
			const filler = `F,${'x'.repeat(PREVIEW_BYTES)},1.00,EUR\n`;
			const file = csvFile([HEADER, row, filler, row]);
			const slice = vi.spyOn(file, 'slice');

			const { header, rows } = await readCsvPreview(file);

			expect(slice).toHaveBeenCalledExactlyOnceWith(0, PREVIEW_BYTES);
			expect(header?.cells).toStrictEqual(['sku', 'name', 'price', 'currency']);
			expect(rows).toStrictEqual([['A-1', 'Mug', '9.50', 'EUR']]);
		});

		it('WHEN the read ends inside a quoted cell THEN that row is left out', async () => {
			const padding = 'x'.repeat(
				PREVIEW_BYTES - HEADER.length - 'A-1,"'.length - 1,
			);
			const { rows } = await readCsvPreview(
				csvFile([
					HEADER,
					`A-1,"${padding}""`,
					'more"",9.50,EUR\nB-2,Cup,4,USD\n',
				]),
			);

			expect(rows).toStrictEqual([]);
		});

		it('WHEN the read ends just after the last full row THEN the rows before it are all kept', async () => {
			const row = 'A-1,Mug,9.50,EUR\n';
			const padding = `P,${'x'.repeat(PREVIEW_BYTES - HEADER.length - row.length - 3)}\n`;
			const { rows } = await readCsvPreview(
				csvFile([HEADER, row, padding, 'B-2,Cup,4,USD\n']),
			);

			expect(utf8Length(HEADER + row + padding)).toBe(PREVIEW_BYTES);
			expect(rows.map((cells) => cells[0])).toStrictEqual(['A-1', 'P']);
		});
	});

	describe('WHEN a record has very many cells', () => {
		it('WHEN the header is 65 000 empty columns after the four required ones THEN it keeps 256 cells and counts them all', async () => {
			const wide = `sku,name,price,currency${','.repeat(65_000)}\n`;
			const row = `A-1,Mug,9.50,EUR${','.repeat(300)}\n`;

			const { header, rows } = await readCsvPreview(csvFile([wide, row]));

			expect(header?.cells).toHaveLength(MAX_PREVIEW_CELLS);
			expect(header?.cells.slice(0, 5)).toStrictEqual([
				'sku',
				'name',
				'price',
				'currency',
				'',
			]);
			expect(header?.columns).toBe(65_004);
			expect(header?.bytes).toBe(utf8Length(wide));
			expect(rows[0]).toHaveLength(MAX_PREVIEW_CELLS);
		});
	});

	describe('WHEN the header is measured in bytes', () => {
		it('WHEN the header holds multi-byte characters and a BOM THEN its bytes count the BOM, the UTF-8 bytes and the line ending', async () => {
			const header = 'sku,name,prix €,währung\r\n';

			const preview = await readCsvPreview(
				csvFile(['﻿', header, 'A-1,Tasse,9.50,EUR\r\n']),
			);

			expect(utf8Length(header)).toBe(28);
			expect(preview.header).toStrictEqual({
				cells: ['sku', 'name', 'prix €', 'währung'],
				columns: 4,
				bytes: 3 + 28,
				lineEnding: '\r\n',
			});
		});

		it('WHEN the header is not valid UTF-8 THEN its bytes are still the bytes in the file', async () => {
			const latin1Header = new Uint8Array([
				...new TextEncoder().encode('sku,Pr'),
				0xe9,
				...new TextEncoder().encode('is\n'),
			]);

			const { header } = await readCsvPreview(
				csvFile([latin1Header, 'A-1,9.50\n']),
			);

			expect(header?.bytes).toBe(latin1Header.length);
			expect(header?.cells).toStrictEqual(['sku', 'Pr�is']);
		});

		it('WHEN the file is only a header with no line ending THEN its bytes are the whole file', async () => {
			const { header, rows } = await readCsvPreview(
				csvFile(['﻿sku,name,price,currency']),
			);

			expect(header).toStrictEqual({
				cells: ['sku', 'name', 'price', 'currency'],
				columns: 4,
				bytes: 3 + 23,
				lineEnding: '',
			});
			expect(rows).toStrictEqual([]);
		});
	});

	describe('WHEN the rows are counted', () => {
		const ROW = 'A-0001,Mug,9.50,EUR\n';

		const countOf = async (rows: string) =>
			(await readCsvPreview(csvFile([HEADER, rows]))).estimatedRows;

		it.each([
			['\n', 'A-1,Mug,9.50,EUR\nA-2,Cup,4.00,EUR\n'],
			['\r\n', 'A-1,Mug,9.50,EUR\r\nA-2,Cup,4.00,EUR\r\n'],
			['\r', 'A-1,Mug,9.50,EUR\rA-2,Cup,4.00,EUR\r'],
		])('WHEN two rows end with %j THEN 2', async (_lineEnding, rows) => {
			expect(await countOf(rows)).toBe(2);
		});

		it('WHEN the last row has no line break THEN it still counts', async () => {
			expect(await countOf('A-1,Mug,9.50,EUR\nA-2,Cup,4.00,EUR')).toBe(2);
		});

		it('WHEN nothing follows the header THEN 0', async () => {
			expect(await countOf('')).toBe(0);
		});

		it('WHEN blank lines and lines of spaces or tabs come between rows THEN they are not rows, as the API skips them', async () => {
			expect(
				await countOf('\nA-1,Mug,9.50,EUR\n\n   \n\t\r\nA-2,Cup,4.00,EUR\n\n'),
			).toBe(2);
		});

		it('WHEN a line holds only commas or an empty quoted cell THEN it is a row (an invalid one, for the API)', async () => {
			expect(await countOf(',,,\n""\n')).toBe(2);
		});

		it('WHEN a quoted cell holds line breaks and escaped quotes THEN they end no row', async () => {
			expect(
				await countOf(
					'A-1,"Mug\nwith a ""handle""\r\nand a lid",9.50,EUR\nA-2,Cup,4.00,EUR\n',
				),
			).toBe(2);
		});

		it('WHEN a cell holds a stray quote THEN the line breaks after it still end rows', async () => {
			expect(
				await countOf(
					'A-1,12" Pizza pan,9.50,EUR\nA-2,Cup,4.00,EUR\nA-3,Bowl,2.00,EUR\n',
				),
			).toBe(3);
		});

		it('WHEN the file is over 64 KiB and its rows are all as long THEN the estimate is its exact row count, the row the read cuts left out', async () => {
			const { estimatedRows, rowsAreExact } = await readCsvPreview(
				csvFile([HEADER, ROW.repeat(5_000)]),
			);

			expect((PREVIEW_BYTES - HEADER.length) % ROW.length).not.toBe(0);
			expect(estimatedRows).toBe(5_000);
			expect(rowsAreExact).toBe(false);
		});

		it('WHEN the read ends inside a quoted cell THEN its line breaks end no row', async () => {
			const file = csvFile([
				HEADER,
				ROW.repeat(3_000),
				`A-3001,"Mug${'\n'.repeat(10_000)}",9.50,EUR\n`,
				ROW.repeat(1_000),
			]);

			const { estimatedRows } = await readCsvPreview(file);

			expect(estimatedRows).toBe(
				Math.round((file.size - HEADER.length) / ROW.length),
			);
		});

		it('WHEN no row ends within the read THEN there is no estimate', async () => {
			const { estimatedRows } = await readCsvPreview(
				csvFile([HEADER, `A-1,"${'x'.repeat(PREVIEW_BYTES)}"\n`]),
			);

			expect(estimatedRows).toBe(null);
		});
	});

	describe('WHEN a quote sits where the API refuses it', () => {
		const strayQuoteOf = async (parts: BlobPart[]) =>
			(await readCsvPreview(csvFile(parts))).strayQuote;

		it('WHEN an unquoted cell holds a quote THEN its line and cell are given, and the preview shows it as written', async () => {
			const { rows, strayQuote } = await readCsvPreview(
				csvFile([HEADER, 'A-1,12" Pizza pan,9.50,EUR\n']),
			);

			expect(strayQuote).toStrictEqual({ line: 2, cell: 1, inHeader: false });
			expect(rows).toStrictEqual([['A-1', '12" Pizza pan', '9.50', 'EUR']]);
		});

		it.each([
			['text right after it', 'A-1,"Mug"s,9.50,EUR\n'],
			['text after a space', 'A-1,"12" Pizza pan,9.50,EUR\n'],
			['a second quoted part', 'A-1,"Mug" "large",9.50,EUR\n'],
		])(
			'WHEN a closing quote is followed by %s THEN the cell is given',
			async (_case, row) => {
				expect(await strayQuoteOf([HEADER, row])).toStrictEqual({
					line: 2,
					cell: 1,
					inHeader: false,
				});
			},
		);

		it.each([
			['text and a space', 'A-1,Mug "large",9.50,EUR\n'],
			[
				'a zero-width space, which trim() keeps',
				`A-1,${String.fromCharCode(0x200b)}"Mug",9.50,EUR\n`,
			],
		])(
			'WHEN a quote follows %s THEN it opens no cell and is given',
			async (_case, row) => {
				expect(await strayQuoteOf([HEADER, row])).toStrictEqual({
					line: 2,
					cell: 1,
					inHeader: false,
				});
			},
		);

		it.each([
			['an escaped quote', 'A-1,"12"" Pizza pan",9.50,EUR\n'],
			['only an escaped quote', 'A-1,"""",9.50,EUR\n'],
			['spaces around its quotes', 'A-1,  "Mug"  ,9.50,EUR\n'],
			['quotes and no line break after it', 'A-1,Mug,9.50,"EUR"'],
		])('WHEN a cell holds %s THEN no quote is given', async (_case, row) => {
			expect(await strayQuoteOf([HEADER, row])).toBe(null);
		});

		it('WHEN any blank trim() removes comes before an opening quote or after a closing one THEN the quotes are read as the API reads them', async () => {
			const blanks = Array.from({ length: 0x10000 }, (_, code) =>
				String.fromCharCode(code),
			).filter((char) => char.trim() === '' && char !== '\r' && char !== '\n');
			const lines = blanks.map(
				(blank) => `A-1,${blank}"Mug, large"${blank},9.50,EUR\n`,
			);

			const { rows, strayQuote, estimatedRows } = await readCsvPreview(
				csvFile([HEADER, ...lines]),
			);

			expect(blanks).toHaveLength(23);
			expect(strayQuote).toBe(null);
			expect(estimatedRows).toBe(23);
			expect(rows[0]).toStrictEqual(['A-1', 'Mug, large', '9.50', 'EUR']);
		});

		it('WHEN the header holds a quote THEN it is given on the header line', async () => {
			expect(
				await strayQuoteOf(['sku,na"me,price,currency\nA-1,Mug,9.50,EUR\n']),
			).toStrictEqual({ line: 1, cell: 1, inHeader: true });
		});

		it('WHEN blank lines come before the header THEN they count in the line number', async () => {
			expect(
				await strayQuoteOf([
					'\n\r\nsku,name,price,currency\nA-1,12" pan,9,EUR\n',
				]),
			).toStrictEqual({ line: 4, cell: 1, inHeader: false });
		});

		it('WHEN the file ends its lines in CRLF THEN each CRLF is one line, in a quoted cell too', async () => {
			expect(
				await strayQuoteOf([
					'sku,name,price,currency\r\nA-1,"Mug\r\nlarge",9.50,EUR\r\nB-2,12" pan,4,USD\r\n',
				]),
			).toStrictEqual({ line: 4, cell: 1, inHeader: false });
		});

		it('WHEN the last cell of the last line holds a quote and no line break follows THEN it is given', async () => {
			expect(await strayQuoteOf([HEADER, 'A-1,Mug,9.50,EU"R'])).toStrictEqual({
				line: 2,
				cell: 3,
				inHeader: false,
			});
		});

		it('WHEN several cells hold a stray quote THEN the first is given', async () => {
			expect(
				await strayQuoteOf([
					HEADER,
					'A-1,Mug,9.50,EUR\nB-2,Cup",4,US"D\nC-3,Bowl",1,EUR\n',
				]),
			).toStrictEqual({ line: 3, cell: 1, inHeader: false });
		});

		it('WHEN the quote is in a row past the 10 the preview keeps THEN it is still given', async () => {
			const lines = Array.from({ length: 25 }, (_, row) =>
				row === 19 ? `S-${row},12" pan,1.00,EUR\n` : `S-${row},Pan,1.00,EUR\n`,
			);

			const { rows, strayQuote } = await readCsvPreview(
				csvFile([HEADER, ...lines]),
			);

			expect(rows).toHaveLength(10);
			expect(strayQuote).toStrictEqual({ line: 21, cell: 1, inHeader: false });
		});

		it('WHEN the quote is in the row the 64 KiB read cuts THEN it is left to the API', async () => {
			expect(
				await strayQuoteOf([
					HEADER,
					`A-1,12" pan,${'x'.repeat(PREVIEW_BYTES)},EUR\n`,
				]),
			).toBe(null);
		});
	});
});
