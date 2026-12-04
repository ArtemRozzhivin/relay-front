/**
 * A pipeline's status (`docs/relay/api.md` §4; `relay-api/prisma/schema.prisma:123-128`).
 * One `RUNNING` pipeline per account at a time.
 */
export const PIPELINE_STATUSES = [
	'RUNNING',
	'COMPLETED',
	'COMPLETED_WITH_ERRORS',
	'FAILED',
] as const;

export type PipelineStatus = (typeof PIPELINE_STATUSES)[number];

/**
 * The statuses a pipeline ends in. Final for good: a batch retried afterwards
 * changes neither the status nor the summary (`docs/relay/domain.md:231-236`).
 */
export const FINAL_PIPELINE_STATUSES = [
	'COMPLETED',
	'COMPLETED_WITH_ERRORS',
	'FAILED',
] as const satisfies readonly PipelineStatus[];

export type FinalPipelineStatus = (typeof FINAL_PIPELINE_STATUSES)[number];
