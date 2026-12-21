import {
	CSV_CHECK_COPY,
	MAX_FILE_BYTES,
	missingColumnsMessage,
	REQUIRED_CSV_COLUMNS,
	type RequiredCsvColumn,
} from '../config';
import { csvColumnOf } from './csv-column-of';
import {
	type CsvHeader,
	type CsvPreview,
	readCsvPreview,
} from './read-csv-preview';

export type CsvProblem =
	| { kind: 'not-csv' }
	| { kind: 'empty' }
	| { kind: 'too-large' }
	| { kind: 'unreadable' }
	| { kind: 'no-header' }
	| { kind: 'semicolons' }
	| { kind: 'missing-columns'; missing: RequiredCsvColumn[] };

export type CheckedCsv = {
	header: CsvHeader;
	rows: string[][];
	estimatedRows: number | null;
	rowsAreExact: boolean;
};

export type CsvFileCheck =
	{ ok: true; csv: CheckedCsv } | { ok: false; problem: CsvProblem };

export async function checkCsvFile(file: File): Promise<CsvFileCheck> {
	if (!file.name.toLowerCase().endsWith('.csv')) {
		return refuse({ kind: 'not-csv' });
	}
	if (file.size === 0) return refuse({ kind: 'empty' });
	if (file.size > MAX_FILE_BYTES) return refuse({ kind: 'too-large' });

	let preview: CsvPreview;
	try {
		preview = await readCsvPreview(file);
	} catch {
		return refuse({ kind: 'unreadable' });
	}

	const { header, rows, estimatedRows, rowsAreExact } = preview;
	if (header === null) return refuse({ kind: 'no-header' });

	const columns = new Set(header.cells.map(csvColumnOf));
	const missing = REQUIRED_CSV_COLUMNS.filter((column) => !columns.has(column));

	if (missing.length === 0) {
		return { ok: true, csv: { header, rows, estimatedRows, rowsAreExact } };
	}
	if (header.cells.some((cell) => cell.includes(';'))) {
		return refuse({ kind: 'semicolons' });
	}
	return refuse({ kind: 'missing-columns', missing });
}

export function csvProblemMessage(problem: CsvProblem): string {
	switch (problem.kind) {
		case 'not-csv':
			return CSV_CHECK_COPY.notCsv;
		case 'empty':
			return CSV_CHECK_COPY.empty;
		case 'too-large':
			return CSV_CHECK_COPY.tooLarge;
		case 'unreadable':
			return CSV_CHECK_COPY.unreadable;
		case 'no-header':
			return CSV_CHECK_COPY.noHeader;
		case 'semicolons':
			return CSV_CHECK_COPY.semicolons;
		case 'missing-columns':
			return missingColumnsMessage(problem.missing);
	}
}

function refuse(problem: CsvProblem): CsvFileCheck {
	return { ok: false, problem };
}
