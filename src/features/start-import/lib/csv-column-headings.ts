import { CSV_COLUMNS, type PreviewColumnKind } from '../config';
import { csvColumnOf } from './csv-column-of';

export type CsvColumnHeading = {
	label: string;
	kind: PreviewColumnKind;
	isImported: boolean;
};

export function csvColumnHeadings(
	cells: readonly string[],
): CsvColumnHeading[] {
	const columns = cells.map(csvColumnOf);

	return cells.map((cell, index) => {
		const column = columns[index];
		if (column === null)
			return { label: cell, kind: 'other', isImported: false };

		// The API fills each row's fields column by column, so of two columns with one name the last wins.
		const isImported = columns.lastIndexOf(column) === index;
		const { label, kind } = CSV_COLUMNS[column];

		return { label, kind: isImported ? kind : 'other', isImported };
	});
}
