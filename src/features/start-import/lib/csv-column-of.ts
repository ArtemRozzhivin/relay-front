import { CSV_COLUMN_NAMES, type CsvColumn } from '../config';

// Matched as relay-api's readHeader matches a header: trimmed, in any case.
const COLUMNS_BY_KEY: ReadonlyMap<string, CsvColumn> = new Map(
	CSV_COLUMN_NAMES.map((column) => [column.toLowerCase(), column]),
);

export function csvColumnOf(header: string): CsvColumn | null {
	return COLUMNS_BY_KEY.get(header.trim().toLowerCase()) ?? null;
}
