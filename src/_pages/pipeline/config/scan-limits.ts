import type { JobType } from '@/entities/job';

import { API_MAX_PAGE_LIMIT } from '@/shared/config';

export type FailedBatchType = Extract<
	JobType,
	'ai.enrich' | 'image.process' | 'pipeline.finalize'
>;

export const FAILED_BATCH_TYPES = [
	'ai.enrich',
	'image.process',
] as const satisfies readonly FailedBatchType[];

// The API's largest page; 5 of them cover a pipeline's 250 AI and 100 image batches (U11).
export const FAILED_BATCH_PAGE_LIMIT = API_MAX_PAGE_LIMIT;
export const FAILED_BATCH_MAX_PAGES = 5;

export const AI_COST_PAGE_LIMIT = API_MAX_PAGE_LIMIT;
export const AI_COST_MAX_PAGES = 3;
