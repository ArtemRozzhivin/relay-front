/**
 * Every job type, in the API's own order (`docs/relay/api.md` §3;
 * `relay-api/src/jobs/jobs.schema.ts:62-120`). `pipeline.finalize` is written
 * only by a pipeline: `POST /jobs` refuses it.
 */
export const JOB_TYPES = [
	'MOCK',
	'CHARGE',
	'import.csv',
	'image.process',
	'ai.enrich',
	'pipeline.finalize',
] as const;

export type JobType = (typeof JOB_TYPES)[number];
