import type { JobType } from '@/entities/job';

import { API_MAX_PAGE_LIMIT } from '@/shared/config';

export const FAILED_BATCH_TYPES = [
	'ai.enrich',
	'image.process',
] as const satisfies readonly JobType[];

export type FailedBatchType = (typeof FAILED_BATCH_TYPES)[number];

// The summary step's Retry finds its job with the same dead-letter scan.
export type ScannedJobType = FailedBatchType | 'pipeline.finalize';

// 5 pages hold a pipeline's 250 AI or 100 image batches, with room for other pipelines' failures.
export const FAILED_BATCH_PAGE_LIMIT = API_MAX_PAGE_LIMIT;
export const FAILED_BATCH_MAX_PAGES = 5;

export const AI_COST_PAGE_LIMIT = API_MAX_PAGE_LIMIT;
// 3 pages hold a pipeline's 250 AI batches: 2 would hide the cost of one with more than 200.
export const AI_COST_MAX_PAGES = 3;
