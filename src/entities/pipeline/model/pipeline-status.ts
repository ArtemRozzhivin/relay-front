export const PIPELINE_STATUSES = [
	'RUNNING',
	'COMPLETED',
	'COMPLETED_WITH_ERRORS',
	'FAILED',
] as const;

export type PipelineStatus = (typeof PIPELINE_STATUSES)[number];

export const FINAL_PIPELINE_STATUSES = [
	'COMPLETED',
	'COMPLETED_WITH_ERRORS',
	'FAILED',
] as const satisfies readonly PipelineStatus[];

export type FinalPipelineStatus = (typeof FINAL_PIPELINE_STATUSES)[number];
