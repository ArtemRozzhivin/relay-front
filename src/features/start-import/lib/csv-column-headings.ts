import { CSV_COLUMN_LABELS } from '../config';

export type CsvColumnHeading = {
	label: string;
	isImported: boolean;
};

export function csvColumnHeadings(
	cells: readonly string[],
): CsvColumnHeading[] {
	const keys = cells.map((cell) => cell.trim().toLowerCase());

	return cells.map((cell, column) => {
		const label = CSV_COLUMN_LABELS.get(keys[column]);

		return {
			label: label ?? cell,
			// The API fills each row's fields column by column, so of two columns with one name the last wins.
			isImported:
				label !== undefined && keys.lastIndexOf(keys[column]) === column,
		};
	});
}
