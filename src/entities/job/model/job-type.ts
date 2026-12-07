export const JOB_TYPES = [
	'MOCK',
	'CHARGE',
	'import.csv',
	'image.process',
	'ai.enrich',
	'pipeline.finalize',
] as const;

export type JobType = (typeof JOB_TYPES)[number];
