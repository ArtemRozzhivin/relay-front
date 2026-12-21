import { MAX_PREVIEW_CELLS, PREVIEW_BYTES, PREVIEW_ROWS } from '../config';
import { estimateCsvRows } from './estimate-csv-rows';

export type CsvLineEnding = '\r\n' | '\n' | '\r' | '';

export type CsvHeader = {
	cells: string[];
	columns: number;
	bytes: number;
	lineEnding: CsvLineEnding;
};

export type CsvPreview = {
	header: CsvHeader | null;
	rows: string[][];
	estimatedRows: number | null;
	rowsAreExact: boolean;
};

type CsvRecord = {
	cells: string[];
	columns: number;
	end: number;
	lineEnding: CsvLineEnding;
	blank: boolean;
};

const QUOTE = 0x22;
const COMMA = 0x2c;
const CR = 0x0d;
const LF = 0x0a;
const SPACE = 0x20;
const TAB = 0x09;

export async function readCsvPreview(file: Blob): Promise<CsvPreview> {
	const bytes = new Uint8Array(
		await file.slice(0, PREVIEW_BYTES).arrayBuffer(),
	);

	const isWholeFile = file.size <= PREVIEW_BYTES;
	const { header, rows } = parseCsvPreview(bytes, isWholeFile);

	return {
		header,
		rows,
		estimatedRows: header
			? estimateCsvRows(bytes, header.bytes, isWholeFile, file.size)
			: null,
		rowsAreExact: isWholeFile,
	};
}

function parseCsvPreview(
	bytes: Uint8Array,
	isWholeFile: boolean,
): Pick<CsvPreview, 'header' | 'rows'> {
	const decoder = new TextDecoder();
	const records: CsvRecord[] = [];
	let offset = startsWithBom(bytes) ? 3 : 0;

	while (offset < bytes.length && records.length <= PREVIEW_ROWS) {
		const record = readRecord(bytes, offset, isWholeFile, decoder);
		if (record === null) break;

		offset = record.end;
		// The API skips blank lines too, so the header is the first line with content.
		if (!record.blank) records.push(record);
	}

	const [header, ...rows] = records;

	return {
		header: header
			? {
					cells: header.cells,
					columns: header.columns,
					bytes: header.end,
					lineEnding: header.lineEnding,
				}
			: null,
		rows: rows.map((row) => row.cells),
	};
}

// Works on bytes, not text, so a record's end is a byte offset even when the file isn't valid UTF-8.
function readRecord(
	bytes: Uint8Array,
	start: number,
	isWholeFile: boolean,
	decoder: TextDecoder,
): CsvRecord | null {
	const cells: string[] = [];
	let columns = 0;
	let quoted = false;
	let index = start;

	for (;;) {
		const opening = skipBlanks(bytes, index);

		if (bytes[opening] === QUOTE) {
			const closing = findClosingQuote(bytes, opening + 1);
			if (closing === -1) return null;

			const end = findFieldEnd(bytes, closing + 1);
			if (columns < MAX_PREVIEW_CELLS) {
				const inside = decoder
					.decode(bytes.subarray(opening + 1, closing))
					.replaceAll('""', '"');
				const after = decoder.decode(bytes.subarray(closing + 1, end)).trim();
				cells.push(inside + after);
			}
			quoted = true;
			index = end;
		} else {
			const end = findFieldEnd(bytes, index);
			if (columns < MAX_PREVIEW_CELLS) {
				cells.push(decoder.decode(bytes.subarray(index, end)).trim());
			}
			index = end;
		}
		columns += 1;

		const blank = !quoted && columns === 1 && cells[0] === '';

		if (index >= bytes.length) {
			return isWholeFile
				? { cells, columns, end: index, lineEnding: '', blank }
				: null;
		}
		if (bytes[index] === COMMA) {
			index += 1;
			continue;
		}

		const lineEnding: CsvLineEnding =
			bytes[index] === LF ? '\n' : bytes[index + 1] === LF ? '\r\n' : '\r';

		return {
			cells,
			columns,
			end: index + lineEnding.length,
			lineEnding,
			blank,
		};
	}
}

function startsWithBom(bytes: Uint8Array): boolean {
	return bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
}

function skipBlanks(bytes: Uint8Array, from: number): number {
	let index = from;
	while (bytes[index] === SPACE || bytes[index] === TAB) index += 1;
	return index;
}

function findFieldEnd(bytes: Uint8Array, from: number): number {
	let index = from;
	while (
		index < bytes.length &&
		bytes[index] !== COMMA &&
		bytes[index] !== CR &&
		bytes[index] !== LF
	) {
		index += 1;
	}
	return index;
}

function findClosingQuote(bytes: Uint8Array, from: number): number {
	for (let index = from; index < bytes.length; index += 1) {
		if (bytes[index] !== QUOTE) continue;
		if (bytes[index + 1] !== QUOTE) return index;
		index += 1;
	}
	return -1;
}
