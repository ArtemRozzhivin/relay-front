import { PIPELINE_BATCH_TYPES } from '@/entities/job';

import { API_MAX_PAGE_LIMIT } from '@/shared/config';

export const FAILED_BATCH_TYPES = PIPELINE_BATCH_TYPES;

export type FailedBatchType = (typeof FAILED_BATCH_TYPES)[number];

// The summary step's Retry finds its job with the same dead-letter scan.
export type ScannedJobType = FailedBatchType | 'pipeline.finalize';

// 5 pages hold a pipeline's 301 AI or 100 image batches, with room for other pipelines' failures.
export const FAILED_BATCH_PAGE_LIMIT = API_MAX_PAGE_LIMIT;
export const FAILED_BATCH_MAX_PAGES = 5;

export const AI_COST_PAGE_LIMIT = API_MAX_PAGE_LIMIT;
// 4 pages hold a pipeline's 301 AI batches and the older job that ends the scan: 3 stop short.
export const AI_COST_MAX_PAGES = 4;
