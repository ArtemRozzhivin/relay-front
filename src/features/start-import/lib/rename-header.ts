import type { CsvHeader } from './read-csv-preview';

export function renameHeader(
	file: Blob,
	header: CsvHeader,
	cells: readonly string[],
): Blob {
	const line = cells.map(quoteCell).join(',') + header.lineEnding;

	// Blob.slice counts bytes, so header.bytes must too: the BOM and the line ending go with the old header.
	return new Blob([line, file.slice(header.bytes)], { type: file.type });
}

function quoteCell(cell: string): string {
	return /[",\r\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
}
