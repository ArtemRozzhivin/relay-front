import { formatCount } from '@/entities/job';

import type { FailedBatchType } from './scan-limits';

type BatchType = Exclude<FailedBatchType, 'pipeline.finalize'>;

export const PIPELINE_PAGE_COPY = {
	title: 'Pipeline',
	loading: 'Loading pipeline…',
	notFoundTitle: 'Pipeline not found',
	created: 'Created',
	finished: 'Finished',
	reference: 'Reference',
	copyReference: 'Copy reference',
	importJob: 'Import',
	viewImportJob: 'View import job',
	stages: 'Stages',
	importJobError: "Couldn't load the import job.",
	failedTitle: 'This pipeline failed',
	failedBody:
		"Its import didn't finish, so no products were enriched or imaged. Retrying the import would save the products but start no batches.",
	startNewImport: 'Start a new import',
	summary: 'Summary',
	summaryNote: 'Products are counted only from batches that succeeded.',
	summaryImportMissing: "The import didn't succeed, so nothing was imported.",
	rows: 'Rows read',
	imported: 'Imported',
	invalid: 'Invalid rows',
	batches: 'Batches',
	failedBatchCount: 'Failed batches',
	enriched: 'Products enriched',
	processed: 'Products processed',
	productsFailed: 'Products failed',
	aiCost: 'AI cost (estimate)',
	aiCostUnavailable:
		"The AI cost isn't shown: more AI batches have run since this pipeline started than the page can add up.",
	aiCostFailed: "The AI cost isn't shown: it couldn't be loaded.",
	failedBatches: 'Failed batches',
	failedBatchesScanNote: 'Found by scanning recent failures.',
	finishedPipelineNote:
		"Once a pipeline has finished, retrying a batch updates its products, but not the pipeline's status or summary.",
	limitNote:
		'A retried batch counts against your limits: at most 10 AI batches and 50 image batches can be unfinished at once. Over the limit, Retry shows the reason; try again when some finish.',
	failedBatchesError: "Couldn't load the failed batches.",
	summaryStepLoading: 'Looking up the failed summary step…',
	summaryStepMissing:
		"The failed summary step wasn't found among recent failures. Retry it from",
	summaryStepError: "Couldn't look up the failed summary step.",
	failedJobsLink: 'Failed jobs',
} as const;

export const BATCH_GROUP_TITLES: Record<BatchType, string> = {
	'ai.enrich': 'AI enrichment',
	'image.process': 'Images',
};

export const BATCH_TABLE_LABELS: Record<BatchType, string> = {
	'ai.enrich': 'Failed AI enrichment batches',
	'image.process': 'Failed image batches',
};

export const batchesFoundOf = (found: number, expected: number): string =>
	`Found ${formatCount(found)} of ${formatCount(expected)} failed ${expected === 1 ? 'batch' : 'batches'} among the failures the page scanned. Find the rest in`;
