import { JOB_RESULT_LABELS, JOB_TYPE_LABELS } from '@/entities/job';

import { PAGE_TITLES } from '@/shared/config';

export const PIPELINES_COLUMNS = [
	'Created',
	'Status',
	JOB_TYPE_LABELS['ai.enrich'],
	JOB_TYPE_LABELS['image.process'],
	JOB_RESULT_LABELS.imported,
	JOB_RESULT_LABELS.invalid,
	'Details',
] as const;

export const PIPELINES_COPY = {
	title: PAGE_TITLES.PIPELINES,
	description:
		'Every Import and enrich run, newest first, with how far each one got.',
	newImport: PAGE_TITLES.IMPORTS.NEW,
	filters: 'Filters',
	status: 'Status',
	anyStatus: 'Any status',
	tableLabel: 'Pipelines',
	loading: 'Loading pipelines…',
	noun: { one: 'pipeline', other: 'pipelines' },
	summaryStepFailed: 'Summary step failed',
	viewPipeline: 'View pipeline',
	rowName: (startedAgo: string) => ` for the pipeline started ${startedAgo}`,
	noPipelines: 'No pipelines yet',
	noPipelinesDescription:
		'Start an Import and enrich, and each run shows up here as it goes.',
	startImport: 'Start an import',
	noMatchingPipelines: 'No pipelines match this filter',
	noMatchingPipelinesDescription: 'Try another status, or clear the filters.',
} as const;
