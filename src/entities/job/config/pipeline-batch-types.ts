import type { JobType } from '../model/job-type';

export const PIPELINE_BATCH_TYPES = [
	'ai.enrich',
	'image.process',
] as const satisfies readonly JobType[];

export type PipelineBatchType = (typeof PIPELINE_BATCH_TYPES)[number];
