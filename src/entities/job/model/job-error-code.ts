export const JOB_ERROR_CODES = [
	'ATTEMPT_FAILED',
	'TERMINAL_FAILURE',
	'ATTEMPTS_EXHAUSTED',
	'DELIVERY_ABANDONED',
] as const;

export type JobErrorCode = (typeof JOB_ERROR_CODES)[number];

export const DEAD_LETTER_ERROR_CODES = [
	'TERMINAL_FAILURE',
	'ATTEMPTS_EXHAUSTED',
	'DELIVERY_ABANDONED',
] as const satisfies readonly JobErrorCode[];

export type DeadLetterErrorCode = (typeof DEAD_LETTER_ERROR_CODES)[number];

export const IMPORT_MOSTLY_INVALID_REASON = 'IMPORT_MOSTLY_INVALID';
