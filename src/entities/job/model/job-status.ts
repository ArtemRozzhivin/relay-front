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
