import { UPLOADS_PER_DAY } from '@/shared/config';

export const CSV_CHECK_COPY = {
	notCsv: 'Choose a CSV file: its name must end in .csv.',
	empty: 'This file is empty.',
	tooLarge: 'This file is larger than 50 MB, the most Relay accepts.',
	unreadable: "This file couldn't be read. Choose it again.",
	noHeader:
		'This file has no header row Relay can read. Its first row must name the columns sku, name, price and currency.',
	semicolons:
		'This file separates its columns with semicolons. Relay reads commas only: save it again with commas between the columns.',
} as const;

export function missingColumnsMessage(missing: readonly string[]): string {
	return `The first row must name the columns sku, name, price and currency. Missing: ${missing.join(', ')}.`;
}

const ANOTHER_UPLOAD = `it uses another of today's ${UPLOADS_PER_DAY} uploads`;

export const UPLOAD_COPY = {
	expired: `The upload link expired before the upload started. Try again: ${ANOTHER_UPLOAD}.`,
	tooLarge: CSV_CHECK_COPY.tooLarge,
	network: `The upload didn't go through, so the import wasn't started. Check your connection and try again: ${ANOTHER_UPLOAD}. If it keeps failing, the file storage may not accept uploads from this site yet.`,
	cancelled: `Upload cancelled: the import wasn't started. Start it again when you're ready: ${ANOTHER_UPLOAD}.`,
} as const;

export function uploadRefusedMessage(
	code: string | null,
	status: number,
): string {
	return `The file storage refused the upload (${code ?? `status ${status}`}). Try again: ${ANOTHER_UPLOAD}.`;
}
