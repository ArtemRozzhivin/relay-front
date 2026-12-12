import { UPLOADS_PER_DAY } from '@/shared/config';

import { CSV_CHECK_COPY } from './csv-check-copy';

export const ANOTHER_OF_TODAYS_UPLOADS = `another of today's ${UPLOADS_PER_DAY} uploads`;

const ANOTHER_UPLOAD = `it uses ${ANOTHER_OF_TODAYS_UPLOADS}`;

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
