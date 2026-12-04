/**
 * The codes of a job's own `error` (`docs/relay/api.md` §3;
 * `relay-api/src/jobs/engine/job-error-codes.ts:7-41`). Data on the job, not
 * HTTP errors. `ATTEMPT_FAILED` means another attempt is coming; the others
 * are on a `DEAD_LETTERED` job.
 */
export const JOB_ERROR_CODES = [
	'ATTEMPT_FAILED',
	'TERMINAL_FAILURE',
	'ATTEMPTS_EXHAUSTED',
	'DELIVERY_ABANDONED',
] as const;

export type JobErrorCode = (typeof JOB_ERROR_CODES)[number];

/**
 * Why a job was dead-lettered: one per way a job dies. The dead-letter list and
 * the bulk re-drive filter on these (`errorCode`), and the failed-jobs view
 * groups by them (FAIL-02).
 */
export const DEAD_LETTER_ERROR_CODES = [
	'TERMINAL_FAILURE',
	'ATTEMPTS_EXHAUSTED',
	'DELIVERY_ABANDONED',
] as const satisfies readonly JobErrorCode[];

export type DeadLetterErrorCode = (typeof DEAD_LETTER_ERROR_CODES)[number];

/**
 * `error.reason` of an import refused as "not a product file": more than half
 * of the rows read so far are bad. Today the only reason the API writes
 * (`relay-api/src/jobs/handlers/import-csv/import-csv.handler.ts:166-174`).
 */
export const IMPORT_MOSTLY_INVALID_REASON = 'IMPORT_MOSTLY_INVALID';
