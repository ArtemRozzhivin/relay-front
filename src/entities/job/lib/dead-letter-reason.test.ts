import { describe, expect, it } from 'vitest';

import type { JobError } from '../model/job';
import type { DeadLetterErrorCode } from '../model/job-error-code';
import { deadLetterReason } from './dead-letter-reason';

describe('deadLetterReason — JOB-03, FAIL-02', () => {
	it.each<[DeadLetterErrorCode, string, string]>([
		[
			'TERMINAL_FAILURE',
			"Can't be fixed by retrying",
			"Retrying can't fix this. Fix the input first.",
		],
		[
			'ATTEMPTS_EXHAUSTED',
			'Gave up after retries',
			'Every attempt failed on something temporary. Retry it later.',
		],
		[
			'DELIVERY_ABANDONED',
			'Workers lost it',
			'The workers kept stopping while holding it, so the queue stopped trying. Part of the work may be done.',
		],
	])(
		'WHEN a job dead-lettered with %s THEN its group is "%s"',
		(code, label, meaning) => {
			expect(
				deadLetterReason({
					status: 'DEAD_LETTERED',
					error: { code, message: 'job stalled more than allowable limit' },
				}),
			).toStrictEqual({ code, label, meaning, hint: null });
		},
	);

	it('WHEN an import was refused as IMPORT_MOSTLY_INVALID THEN it adds the wrong-file hint', () => {
		const error: JobError = {
			code: 'TERMINAL_FAILURE',
			message: '57 of the first 100 rows are invalid (line 3: price: …)',
			attempt: 1,
			reason: 'IMPORT_MOSTLY_INVALID',
		};

		expect(deadLetterReason({ status: 'DEAD_LETTERED', error })?.hint).toBe(
			'Most of the first rows are invalid: this is probably the wrong file.',
		);
	});

	it('WHEN a CANCELLED job carries an old ATTEMPT_FAILED THEN it has no failure reason', () => {
		expect(
			deadLetterReason({
				status: 'CANCELLED',
				error: { code: 'ATTEMPT_FAILED', message: 'Timed out', attempt: 1 },
			}),
		).toBeNull();
	});

	it('WHEN a retrying job carries ATTEMPT_FAILED THEN it has no failure reason', () => {
		expect(
			deadLetterReason({
				status: 'QUEUED',
				error: { code: 'ATTEMPT_FAILED', message: 'Timed out', attempt: 1 },
			}),
		).toBeNull();
	});
});
