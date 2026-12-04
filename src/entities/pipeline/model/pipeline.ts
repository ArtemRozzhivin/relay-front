import type { JobStatus, JobType } from '@/entities/job/@x/pipeline';

import type { PipelineStatus } from './pipeline-status';
import type { PipelineSummary } from './pipeline-summary';

/**
 * How many of a pipeline's jobs are in each status, by type: the import
 * (`import.csv`) and the summary job (`pipeline.finalize`) included. A missing
 * key is 0. The batch keys are absent before the import fans out, and stay
 * absent for a stage that had nothing to do (`docs/relay/domain.md:250-254`).
 * Counted live on every `GET`, so a batch retried after the pipeline finished
 * moves these, not the status or summary
 * (`relay-api/src/jobs/api/pipelines.service.ts:193-206`).
 */
export type PipelineJobCounts = Partial<
	Record<JobType, Partial<Record<JobStatus, number>>>
>;

/**
 * One catalog run: an import, then AI and image batches, then a summary
 * (`docs/relay/api.md` §4; `relay-api/src/jobs/jobs.responses.ts:75-103`). It
 * holds no ids of its batch jobs, only `importJobId`. Ids are UUID strings.
 */
export type Pipeline = {
	id: string;
	userId: string;
	idempotencyKey: string;
	correlationId: string;
	status: PipelineStatus;
	importJobId: string;
	jobs: PipelineJobCounts;
	/** `null` until the pipeline finishes. */
	summary: PipelineSummary | null;
	createdAt: string;
	/** Set exactly when the status is final. */
	finishedAt: string | null;
};
