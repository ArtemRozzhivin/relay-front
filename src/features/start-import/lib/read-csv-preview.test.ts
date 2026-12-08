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
});
