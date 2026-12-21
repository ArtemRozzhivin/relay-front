import { MAX_PREVIEW_CELLS, PREVIEW_BYTES, PREVIEW_ROWS } from '../config';
import { estimateCsvRows } from './estimate-csv-rows';

export type CsvLineEnding = '\r\n' | '\n' | '\r' | '';

export type CsvHeader = {
	cells: string[];
	columns: number;
	bytes: number;
	lineEnding: CsvLineEnding;
};

export type CsvStrayQuote = {
	line: number;
	cell: number;
	inHeader: boolean;
};

export type CsvPreview = {
	header: CsvHeader | null;
	rows: string[][];
	estimatedRows: number | null;
	rowsAreExact: boolean;
	strayQuote: CsvStrayQuote | null;
};

type CsvRecord = {
	cells: string[];
	columns: number;
	end: number;
	lineEnding: CsvLineEnding;
	blank: boolean;
	strayQuote: { offset: number; cell: number } | null;
};

type CsvRead = Pick<CsvPreview, 'header' | 'rows' | 'strayQuote'> & {
	counted: { rows: number; bytes: number };
};

const QUOTE = 0x22;
const COMMA = 0x2c;
const CR = 0x0d;
const LF = 0x0a;

// The whitespace the API's parser trims around a cell (trim()'s), less CR and LF: they end a row here.
const BLANKS = [
	0x09,
	0x0b,
	0x0c,
	0x20,
	0xa0,
	0x1680,
	...Array.from({ length: 11 }, (_, index) => 0x2000 + index),
	0x2028,
	0x2029,
	0x202f,
	0x205f,
	0x3000,
	0xfeff,
].map((code) => new TextEncoder().encode(String.fromCharCode(code)));

const BLANK_LEADS = new Set(BLANKS.map((blank) => blank[0]));

export async function readCsvPreview(file: Blob): Promise<CsvPreview> {
	const bytes = new Uint8Array(
		await file.slice(0, PREVIEW_BYTES).arrayBuffer(),
	);

	const isWholeFile = file.size <= PREVIEW_BYTES;
	const { header, rows, strayQuote, counted } = readCsv(bytes, isWholeFile);

	return {
		header,
		rows,
		estimatedRows: header
			? estimateCsvRows(counted, isWholeFile, file.size - header.bytes)
			: null,
		rowsAreExact: isWholeFile,
		strayQuote,
	};
}

function readCsv(bytes: Uint8Array, isWholeFile: boolean): CsvRead {
	const decoder = new TextDecoder();
	const kept: CsvRecord[] = [];
	const counted = { rows: 0, bytes: 0 };
	let strayQuote: CsvStrayQuote | null = null;
	let offset = startsWithBom(bytes) ? 3 : 0;

	while (offset < bytes.length) {
		const keepCells = kept.length <= PREVIEW_ROWS ? MAX_PREVIEW_CELLS : 0;
		const record = readRecord(bytes, offset, isWholeFile, keepCells, decoder);
		if (record === null) break;

		const inHeader = kept.length === 0;
		if (!inHeader) counted.bytes += record.end - offset;
		offset = record.end;
		// The API skips blank lines too, so the header is the first line with content.
		if (record.blank) continue;

		if (kept.length <= PREVIEW_ROWS) kept.push(record);
		if (!inHeader) counted.rows += 1;
		if (strayQuote === null && record.strayQuote !== null) {
			strayQuote = {
				line: lineAt(bytes, record.strayQuote.offset),
				cell: record.strayQuote.cell,
				inHeader,
			};
		}
	}

	const [header, ...rows] = kept;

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
		strayQuote,
		counted,
	};
}

// Works on bytes, not text, so a record's end is a byte offset even when the file isn't valid UTF-8.
function readRecord(
	bytes: Uint8Array,
	start: number,
	isWholeFile: boolean,
	keepCells: number,
	decoder: TextDecoder,
): CsvRecord | null {
	const cells: string[] = [];
	let columns = 0;
	let quoted = false;
	let strayQuote: CsvRecord['strayQuote'] = null;
	let index = start;

	for (;;) {
		const opening = skipBlanks(bytes, index);

		if (bytes[opening] === QUOTE) {
			const closing = findClosingQuote(bytes, opening + 1);
			if (closing === -1) return null;

			const end = findFieldEnd(bytes, closing + 1);
			// The API's parser allows only blanks between a closing quote and the cell's end.
			const textAfter = skipBlanks(bytes, closing + 1);
			if (textAfter < end) strayQuote ??= { offset: textAfter, cell: columns };
			if (columns < keepCells) {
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
			// Only a cell's first character can open a quote: the API's parser refuses one anywhere else.
			const quote = findQuote(bytes, opening, end);
			if (quote !== -1) strayQuote ??= { offset: quote, cell: columns };
			if (columns < keepCells) {
				cells.push(decoder.decode(bytes.subarray(index, end)).trim());
			}
			index = end;
		}
		columns += 1;

		const blank = !quoted && columns === 1 && skipBlanks(bytes, start) >= index;

		if (index >= bytes.length) {
			return isWholeFile
				? { cells, columns, end: index, lineEnding: '', blank, strayQuote }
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
			strayQuote,
		};
	}
}

function startsWithBom(bytes: Uint8Array): boolean {
	return bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
}

function skipBlanks(bytes: Uint8Array, from: number): number {
	let index = from;
	while (BLANK_LEADS.has(bytes[index])) {
		const blank = BLANKS.find((sequence) =>
			sequence.every((byte, at) => bytes[index + at] === byte),
		);
		if (blank === undefined) break;
		index += blank.length;
	}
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

function findQuote(bytes: Uint8Array, from: number, to: number): number {
	for (let index = from; index < to; index += 1) {
		if (bytes[index] === QUOTE) return index;
	}
	return -1;
}

function findClosingQuote(bytes: Uint8Array, from: number): number {
	for (let index = from; index < bytes.length; index += 1) {
		if (bytes[index] !== QUOTE) continue;
		if (bytes[index + 1] !== QUOTE) return index;
		index += 1;
	}
	return -1;
}

// Numbered as a text editor numbers them: CRLF is one line break, and so is a lone CR.
function lineAt(bytes: Uint8Array, offset: number): number {
	let line = 1;
	for (let index = 0; index < offset; index += 1) {
		if (bytes[index] === LF) line += 1;
		else if (bytes[index] === CR && bytes[index + 1] !== LF) line += 1;
	}
	return line;
}
