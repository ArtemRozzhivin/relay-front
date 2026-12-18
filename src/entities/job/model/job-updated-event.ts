import type { JobError, JobProgress, JobResult } from './job';
import type { JobStatus } from './job-status';
import type { JobType } from './job-type';

export const JOB_UPDATED_EVENT = 'job.updated';

export type JobUpdatedEvent = {
	id: string;
	status: JobStatus;
	attempts: number;
	result?: JobResult;
	error?: JobError;
	progress?: JobProgress;
	cancelRequested?: true;
	updatedAt: string;
	// Sent on every event; optional so an API without them still works, the type then read from the cache.
	type?: JobType;
	pipelineId?: string | null;
};
