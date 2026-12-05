/**
 * A job's status (`docs/relay/api.md` §3; `relay-api/prisma/schema.prisma:46-52`).
 * There is no "retrying" status: that is `QUEUED` with an `ATTEMPT_FAILED`
 * error (`docs/relay/domain.md:78-79`).
 */
export const JOB_STATUSES = [
	'QUEUED',
	'RUNNING',
	'SUCCEEDED',
	'DEAD_LETTERED',
	'CANCELLED',
] as const;

export type JobStatus = (typeof JOB_STATUSES)[number];

/**
 * The statuses a job ends in: `finishedAt` is set exactly then. `SUCCEEDED` and
 * `CANCELLED` are for good; only `DEAD_LETTERED` comes back, when a person
 * retries it (`docs/relay/domain.md:70-104`).
 */
export const FINAL_JOB_STATUSES = [
	'SUCCEEDED',
	'DEAD_LETTERED',
	'CANCELLED',
] as const satisfies readonly JobStatus[];

export type FinalJobStatus = (typeof FINAL_JOB_STATUSES)[number];
