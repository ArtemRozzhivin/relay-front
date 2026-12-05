import {
	DEAD_LETTER_REASON_LABELS,
	DEAD_LETTER_REASON_MEANINGS,
	IMPORT_MOSTLY_INVALID_HINT,
} from '../config/job-labels';
import type { Job } from '../model/job';
import {
	DEAD_LETTER_ERROR_CODES,
	type DeadLetterErrorCode,
	IMPORT_MOSTLY_INVALID_REASON,
	type JobErrorCode,
} from '../model/job-error-code';

/** Why a job failed, in plain words. */
export type DeadLetterReasonView = {
	code: DeadLetterErrorCode;
	/** The failed-jobs group it belongs to (FAIL-02). */
	label: string;
	/** What it means and whether a retry helps (JOB-03). */
	meaning: string;
	/** An extra line for an import that is probably the wrong file; otherwise `null`. */
	hint: string | null;
};

function isDeadLetterErrorCode(
	code: JobErrorCode,
): code is DeadLetterErrorCode {
	return (DEAD_LETTER_ERROR_CODES as readonly JobErrorCode[]).includes(code);
}

/**
 * Why a dead-lettered job failed (JOB-03, FAIL-02; `docs/relay/domain.md:106-112`).
 * Show the job's own `error.message` beside it: it is written for the owner.
 *
 * @param job - The job's `status` and `error`.
 * @returns The reason, or `null` unless the job is `DEAD_LETTERED` with one of
 *   the three dead-letter codes. A `CANCELLED` job's old `ATTEMPT_FAILED` is
 *   never a reason (JOB-16).
 */
export function deadLetterReason(
	job: Pick<Job, 'status' | 'error'>,
): DeadLetterReasonView | null {
	if (job.status !== 'DEAD_LETTERED' || job.error === null) return null;

	const { code, reason } = job.error;
	if (!isDeadLetterErrorCode(code)) return null;

	return {
		code,
		label: DEAD_LETTER_REASON_LABELS[code],
		meaning: DEAD_LETTER_REASON_MEANINGS[code],
		hint:
			reason === IMPORT_MOSTLY_INVALID_REASON
				? IMPORT_MOSTLY_INVALID_HINT
				: null,
	};
}
