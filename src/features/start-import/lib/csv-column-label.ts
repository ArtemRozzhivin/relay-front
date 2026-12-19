import { CSV_COLUMN_LABELS } from '../config';

export function csvColumnLabel(header: string): string {
	return CSV_COLUMN_LABELS.get(header.trim().toLowerCase()) ?? header;
}
