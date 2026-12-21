export type CsvRowCount = { rows: number; bytes: number };

export function estimateCsvRows(
	counted: CsvRowCount,
	isWholeFile: boolean,
	bytesAfterHeader: number,
): number | null {
	if (isWholeFile) return counted.rows;
	if (counted.rows === 0) return null;

	// The rest of the file is never read in the browser: its rows are taken to be as long as these.
	return Math.round((counted.rows * bytesAfterHeader) / counted.bytes);
}
