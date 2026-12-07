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
	// Not sent today, so read them from the cache; typed for when the API adds them.
	type?: JobType;
	pipelineId?: string | null;
};
