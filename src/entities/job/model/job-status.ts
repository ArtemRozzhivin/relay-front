export const JOB_STATUSES = [
	'QUEUED',
	'RUNNING',
	'SUCCEEDED',
	'DEAD_LETTERED',
	'CANCELLED',
] as const;

export type JobStatus = (typeof JOB_STATUSES)[number];

export const FINAL_JOB_STATUSES = [
	'SUCCEEDED',
	'DEAD_LETTERED',
	'CANCELLED',
] as const satisfies readonly JobStatus[];

export type FinalJobStatus = (typeof FINAL_JOB_STATUSES)[number];

export function isJobFinal(status: JobStatus): status is FinalJobStatus {
	return (FINAL_JOB_STATUSES as readonly JobStatus[]).includes(status);
}

export const UNFINISHED_JOB_STATUSES: readonly JobStatus[] =
	JOB_STATUSES.filter((status) => !isJobFinal(status));

export function isStopping(job: {
	status: JobStatus;
	cancelRequested: boolean;
}): boolean {
	return job.cancelRequested && !isJobFinal(job.status);
}
