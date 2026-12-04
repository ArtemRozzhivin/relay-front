import type { JobError, JobProgress, JobResult } from './job';
import type { JobStatus } from './job-status';
import type { JobType } from './job-type';

/** The one event the socket sends; the client emits and joins nothing. */
export const JOB_UPDATED_EVENT = 'job.updated';

/**
 * The `job.updated` payload (`docs/relay/integration.md` §2;
 * `relay-api/src/jobs/events/job-events.ts:5-35`). A field left out means
 * `null` (`false` for `cancelRequested`): a retry clears `error` by leaving it
 * out (RT-06). It fires on every status change, on a cancel request, and on
 * progress at most twice a second per job.
 *
 * It carries no `startedAt`, `finishedAt`, `modelUsage` or `payload`, and today
 * no `type` or `pipelineId` (RT-16): read those from the cache. `type` and
 * `pipelineId` are typed optional only so the code keeps working when the API
 * adds them (`relay-api/docs/IMPLEMENTATION_PLAN.md:682-684`); never rely on
 * them being present.
 */
export type JobUpdatedEvent = {
	id: string;
	status: JobStatus;
	attempts: number;
	result?: JobResult;
	error?: JobError;
	progress?: JobProgress;
	/** Sent only when true. */
	cancelRequested?: true;
	updatedAt: string;
	/** Not sent today. */
	type?: JobType;
	/** Not sent today. */
	pipelineId?: string | null;
};
