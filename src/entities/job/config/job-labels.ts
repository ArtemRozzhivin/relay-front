import type { BadgeTone } from '@/shared/ui';

import type { DeadLetterErrorCode } from '../model/job-error-code';
import type { JobStatus } from '../model/job-status';
import type { JobType } from '../model/job-type';

/** UI names of the job types (U9b), in filters, tables and headings (X-FMT-02). */
export const JOB_TYPE_LABELS: Record<JobType, string> = {
	MOCK: 'Mock job',
	CHARGE: 'Charge',
	'import.csv': 'Import',
	'image.process': 'Images',
	'ai.enrich': 'AI enrichment',
	'pipeline.finalize': 'Summary',
};

/**
 * What a job's badge says. Two states have no status of their own: Retrying is
 * `QUEUED` after an `ATTEMPT_FAILED`, and Stopping… is any unfinished job with
 * a cancel request (`docs/relay/domain.md:70-79, 131-134`).
 */
export const JOB_DISPLAY_STATES = [
	'waiting',
	'retrying',
	'running',
	'stopping',
	'done',
	'failed',
	'cancelled',
] as const;

export type JobDisplayState = (typeof JOB_DISPLAY_STATES)[number];

export const JOB_DISPLAY_STATE_LABELS: Record<JobDisplayState, string> = {
	waiting: 'Waiting',
	retrying: 'Retrying',
	running: 'Running',
	stopping: 'Stopping…',
	done: 'Done',
	failed: 'Failed',
	cancelled: 'Cancelled',
};

/**
 * Each state's badge tone. Stopping… takes the cancelled tone: the user asked
 * for a stop, and the label already says it hasn't happened (a job with no safe
 * point still ends Done).
 */
export const JOB_DISPLAY_STATE_TONES: Record<JobDisplayState, BadgeTone> = {
	waiting: 'waiting',
	retrying: 'retrying',
	running: 'running',
	stopping: 'cancelled',
	done: 'done',
	failed: 'failed',
	cancelled: 'cancelled',
};

/** A status's UI name, for the status filter: Failed, never "dead-lettered". */
export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
	QUEUED: JOB_DISPLAY_STATE_LABELS.waiting,
	RUNNING: JOB_DISPLAY_STATE_LABELS.running,
	SUCCEEDED: JOB_DISPLAY_STATE_LABELS.done,
	DEAD_LETTERED: JOB_DISPLAY_STATE_LABELS.failed,
	CANCELLED: JOB_DISPLAY_STATE_LABELS.cancelled,
};

/** The failed-jobs view's group names, one per reason (FAIL-02). */
export const DEAD_LETTER_REASON_LABELS: Record<DeadLetterErrorCode, string> = {
	TERMINAL_FAILURE: "Can't be fixed by retrying",
	ATTEMPTS_EXHAUSTED: 'Gave up after retries',
	DELIVERY_ABANDONED: 'Workers lost it',
};

/** What each reason means for the owner, and whether a retry helps (JOB-03; `docs/relay/domain.md:108-112`). */
export const DEAD_LETTER_REASON_MEANINGS: Record<DeadLetterErrorCode, string> =
	{
		TERMINAL_FAILURE: "Retrying can't fix this. Fix the input first.",
		ATTEMPTS_EXHAUSTED:
			'Every attempt failed on something temporary. Retry it later.',
		DELIVERY_ABANDONED:
			'The workers kept stopping while holding it, so the queue stopped trying. Part of the work may be done.',
	};

/**
 * The extra line for an import refused as `IMPORT_MOSTLY_INVALID`: more than
 * half of its first 100 rows were bad (`docs/relay/domain.md:23-24`). The job's
 * `error.message` beside it gives the exact counts.
 */
export const IMPORT_MOSTLY_INVALID_HINT =
	'Most of the first rows are invalid: this is probably the wrong file.';

/** Labels of the `result` fields, as the job details show them (JOB-02). */
export const JOB_RESULT_LABELS = {
	rows: 'Rows read',
	imported: 'Imported',
	invalid: 'Invalid rows',
	requested: 'Requested',
	enriched: 'Enriched',
	processed: 'Processed',
	failed: 'Failed',
	superseded: 'Superseded',
	alreadyReady: 'Already done',
	withoutImage: 'Without image',
	sleptMs: 'Slept',
	charged: 'Charged',
	reference: 'Reference',
} as const;
