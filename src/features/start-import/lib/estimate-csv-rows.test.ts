import { describe, expect, it } from 'vitest';

import { estimateCsvRows } from './estimate-csv-rows';

const HEADER = 'sku,name,price,currency\n';

const bytesOf = (text: string) => new TextEncoder().encode(text);

function wholeFile(rows: string): number | null {
	const bytes = bytesOf(HEADER + rows);
	return estimateCsvRows(bytes, HEADER.length, true, bytes.length);
}

describe('estimateCsvRows', () => {
	describe('WHEN the read holds the whole file', () => {
		it.each([
			['\n', 'A-1,Mug,9.50,EUR\nA-2,Cup,4.00,EUR\n'],
			['\r\n', 'A-1,Mug,9.50,EUR\r\nA-2,Cup,4.00,EUR\r\n'],
			['\r', 'A-1,Mug,9.50,EUR\rA-2,Cup,4.00,EUR\r'],
		])('WHEN two rows end with %j THEN 2', (_lineEnding, rows) => {
			expect(wholeFile(rows)).toBe(2);
		});

		it('WHEN the last row has no line break THEN it still counts', () => {
			expect(wholeFile('A-1,Mug,9.50,EUR\nA-2,Cup,4.00,EUR')).toBe(2);
		});

		it('WHEN nothing follows the header THEN 0', () => {
			expect(wholeFile('')).toBe(0);
		});

		it('WHEN blank lines and lines of spaces or tabs come between rows THEN they are not rows, as the API skips them', () => {
			expect(
				wholeFile('\nA-1,Mug,9.50,EUR\n\n   \n\t\r\nA-2,Cup,4.00,EUR\n\n'),
			).toBe(2);
		});

		it('WHEN a line holds only commas or an empty quoted cell THEN it is a row (an invalid one, for the API)', () => {
			expect(wholeFile(',,,\n""\n')).toBe(2);
		});

		it('WHEN a quoted cell holds line breaks and escaped quotes THEN they end no row', () => {
			expect(
				wholeFile(
					'A-1,"Mug\nwith a ""handle""\r\nand a lid",9.50,EUR\nA-2,Cup,4.00,EUR\n',
				),
			).toBe(2);
		});

		it('WHEN counting starts at 0 THEN the header counts too: the caller starts after it', () => {
			const bytes = bytesOf(`${HEADER}A-1,Mug,9.50,EUR\n`);

			expect(estimateCsvRows(bytes, 0, true, bytes.length)).toBe(2);
		});
	});

	describe('WHEN the read is only the start of a larger file', () => {
		const ROW = 'A-0001,Mug,9.50,EUR\n';

		it('WHEN every row has the same length THEN the estimate is the file’s exact row count', () => {
			const read = bytesOf(HEADER + ROW.repeat(100));
			const fileSize = HEADER.length + ROW.length * 3_000;

			expect(estimateCsvRows(read, HEADER.length, false, fileSize)).toBe(3_000);
		});

		it('WHEN the read ends inside a row THEN that row counts neither as a row nor in the bytes per row', () => {
			const read = bytesOf(HEADER + ROW.repeat(100) + 'A-0101,Mu');
			const fileSize = HEADER.length + ROW.length * 3_000;

			expect(estimateCsvRows(read, HEADER.length, false, fileSize)).toBe(3_000);
		});

		it('WHEN the read ends inside a quoted cell THEN its line breaks end no row', () => {
			const read = bytesOf(`${HEADER}${ROW.repeat(10)}A-0011,"Mug\n\n\nwith`);
			const fileSize = HEADER.length + ROW.length * 50;

			expect(estimateCsvRows(read, HEADER.length, false, fileSize)).toBe(50);
		});

		it('WHEN no row ends within the read THEN null: there is nothing to estimate from', () => {
			const read = bytesOf(`${HEADER}A-1,"${'x'.repeat(200)}`);

			expect(estimateCsvRows(read, HEADER.length, false, 1_000_000)).toBe(null);
		});
	});
});
