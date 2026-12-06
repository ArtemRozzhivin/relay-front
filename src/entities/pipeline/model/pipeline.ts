import type { JobStatus, JobType } from '@/entities/job/@x/pipeline';

import type { PipelineStatus } from './pipeline-status';
import type { PipelineSummary } from './pipeline-summary';

export type PipelineJobCounts = Partial<
	Record<JobType, Partial<Record<JobStatus, number>>>
>;

export type Pipeline = {
	id: string;
	userId: string;
	idempotencyKey: string;
	correlationId: string;
	status: PipelineStatus;
	importJobId: string;
	jobs: PipelineJobCounts;
	summary: PipelineSummary | null;
	createdAt: string;
	finishedAt: string | null;
};
