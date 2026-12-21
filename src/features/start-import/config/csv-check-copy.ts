import {
	MAX_FILE_MB,
	OPTIONAL_CSV_COLUMNS,
	REQUIRED_CSV_COLUMNS,
} from './csv-file';

// "a, b and c": an en-US Intl.ListFormat would add a comma before "and".
const columnsText = (columns: readonly string[]): string =>
	`${columns.slice(0, -1).join(', ')} and ${columns.at(-1)}`;

export const REQUIRED_CSV_COLUMNS_TEXT = columnsText(REQUIRED_CSV_COLUMNS);

export const OPTIONAL_CSV_COLUMNS_TEXT = columnsText(OPTIONAL_CSV_COLUMNS);

export const CSV_CHECK_COPY = {
	notCsv: 'Choose a CSV file: its name must end in .csv.',
	empty: 'This file is empty.',
	tooLarge: `This file is larger than ${MAX_FILE_MB} MB, the most Relay accepts.`,
	unreadable: "This file couldn't be read. Choose it again.",
	noHeader: `This file has no header row Relay can read. Its first row must name the columns ${REQUIRED_CSV_COLUMNS_TEXT}.`,
	semicolons:
		'This file separates its columns with semicolons. Relay reads commas only: save it again with commas between the columns.',
} as const;

export function missingColumnsMessage(missing: readonly string[]): string {
	return `The first row must name the columns ${REQUIRED_CSV_COLUMNS_TEXT}. Missing: ${missing.join(', ')}.`;
}

export function strayQuoteMessage(
	line: number,
	column: string | number,
): string {
	const where =
		typeof column === 'number'
			? `in column ${column}`
			: `in the ${column} column`;
	return `Line ${line} has a " that Relay can't read, ${where}. Put the whole cell in double quotes and write each " inside it twice, as in "12"" Pizza pan".`;
}
