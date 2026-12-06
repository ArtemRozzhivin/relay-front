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

export type DeadLetterReasonView = {
	code: DeadLetterErrorCode;
	label: string;
	meaning: string;
	hint: string | null;
};

function isDeadLetterErrorCode(
	code: JobErrorCode,
): code is DeadLetterErrorCode {
	return (DEAD_LETTER_ERROR_CODES as readonly JobErrorCode[]).includes(code);
}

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
