import { IMPORT_CHOICE_LABELS } from '@/features/start-import';

import { JOB_RESULT_LABELS } from '@/entities/job';

// Every import of a page may have a pipeline to look up: up to 21 of the 300 GETs a minute.
export const IMPORTS_PAGE_SIZE = 20;

export const IMPORT_HISTORY_COLUMNS = [
	'Created',
	'Kind',
	'Status',
	JOB_RESULT_LABELS.imported,
	JOB_RESULT_LABELS.invalid,
	'File',
	'Details',
] as const;

export const IMPORT_HISTORY_COPY = {
	title: 'Imports',
	intro: 'Every CSV you’ve imported, newest first, with how each run went.',
	newImport: 'New import',
	tableLabel: 'Imports',
	loading: 'Loading imports…',
	importAndEnrich: IMPORT_CHOICE_LABELS.pipeline,
	importOnly: IMPORT_CHOICE_LABELS['import-only'],
	viewPipeline: 'View pipeline',
	viewJob: 'View job',
	rowName: (fileName: string | null, startedAgo: string) =>
		fileName === null
			? ` for the import started ${startedAgo}`
			: ` for ${fileName}, started ${startedAgo}`,
	loadingPipeline: 'Loading its pipeline…',
	pipelineError: 'Couldn’t load its pipeline.',
	noImports: 'No imports yet',
	noImportsDescription:
		'Imports you start show up here, newest first, with how many rows each one imported.',
	startImport: 'Start an import',
} as const;
