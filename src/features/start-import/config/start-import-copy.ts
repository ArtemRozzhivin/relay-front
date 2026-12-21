import { type CountNoun, formatCount, nounFor } from '@/shared/lib';

import { MAX_FILE_MB } from './csv-file';
import { IMPORT_CHOICE_LABELS } from './import-choice-labels';
import { ANOTHER_OF_TODAYS_UPLOADS } from './upload-copy';

export const START_IMPORT_COPY = {
	dropTitle: 'Drop a CSV file here, or choose one',
	dropHint: `One .csv file with a header row, up to ${MAX_FILE_MB} MB.`,
	severalFiles: 'Drop one file at a time.',
	checking: 'Checking the file…',
	previewTitle: 'Preview',
	notImported: 'not imported',
	showFullText: 'Show full text',
	cutLongText: 'Cut long text',
	opensInNewTab: ' (opens in a new tab)',
	noRows: 'The file has a header row but no products under it.',
	importAndEnrich: IMPORT_CHOICE_LABELS.pipeline,
	importOnly: IMPORT_CHOICE_LABELS['import-only'],
	choices:
		'Import and enrich imports the products and stores their images, then AI categorises, tags and describes each one from its text and photo. Import only imports them.',
	pipelineRunning:
		'A pipeline is already running: Import and enrich waits until it finishes. Import only still works.',
	openRunningPipeline: 'Open the running pipeline',
	requestingSlip: 'Getting an upload link…',
	uploading: 'Uploading the file…',
	uploadProgress: 'Upload progress',
	cancelUpload: 'Cancel upload',
	submitting: 'Starting the import…',
	done: 'Import started. Opening it…',
	slipRenewed: `The upload link expired before the upload started, so a new one was used: that's ${ANOTHER_OF_TODAYS_UPLOADS}.`,
	tryAgain: 'Try again',
	lastStartUnsure: 'Your last start may have gone through. Check',
	jobs: 'Jobs',
	lastStartUnsureEnd: 'before you start again.',
} as const;

export function checkedStatus(
	fileName: string,
	isPipelineHeld: boolean,
): string {
	return isPipelineHeld
		? `File checked: ${fileName}. Choose Import only: Import and enrich waits until the running pipeline finishes.`
		: `File checked: ${fileName}. Choose Import and enrich or Import only.`;
}

export function chosenFileDescription(fileName: string): string {
	return `Chosen file: ${fileName}.`;
}

export function previewCaption(rows: number): string {
	if (rows === 0) return 'The header row of the file.';
	return rows === 1
		? 'The header and the first row of the file.'
		: `The header and the first ${rows} rows of the file.`;
}

export function rowsPastLimitNote(limit: number): string {
	return `Rows past your plan's ${formatCount(limit)} are skipped and listed in the error report.`;
}

const ROW_NOUN: CountNoun = { one: 'row', other: 'rows' };

const rowCount = (rows: number): string =>
	`${formatCount(rows)} ${nounFor(rows, ROW_NOUN)}`;

export function previewRowsNote(
	shown: number,
	total: number | null,
	isEstimate: boolean,
): string | null {
	if (shown === 0) return null;
	// The count can miss rows the preview reads, as with a stray quote, but never holds fewer.
	const fileRows = total === null ? null : Math.max(total, shown);
	if (fileRows === null || (isEstimate && fileRows === shown)) {
		return shown === 1 ? 'First row' : `First ${rowCount(shown)}`;
	}
	if (fileRows === shown) return rowCount(shown);
	const first = shown === 1 ? 'First row' : `First ${formatCount(shown)}`;
	return `${first} of ${isEstimate ? 'about ' : ''}${rowCount(fileRows)}`;
}

export function moreColumnsNote(hidden: number): string {
	return hidden === 1 ? '+ 1 more column' : `+ ${hidden} more columns`;
}
