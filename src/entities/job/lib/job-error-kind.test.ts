import { describe, expect, it } from 'vitest';

import { job, jobError } from '@/__tests__/fixtures';

import { jobErrorKind } from './job-error-kind';

describe('jobErrorKind', () => {
	it('WHEN an attempt failed and a retry is coming THEN it is retrying', () => {
		expect(
			jobErrorKind(
				job({
					status: 'QUEUED',
					attempts: 1,
					error: jobError('ATTEMPT_FAILED'),
				}),
			),
		).toBe('retrying');
	});

	it('WHEN the job failed for good with an error THEN it is failed', () => {
		expect(jobErrorKind(job({ status: 'DEAD_LETTERED' }))).toBe('failed');
	});

	it.each([
		['waiting', job({ status: 'QUEUED' })],
		['running', job({ status: 'RUNNING' })],
		['done', job({ status: 'SUCCEEDED' })],
		[
			'cancelled with an old attempt error',
			job({ status: 'CANCELLED', error: jobError('ATTEMPT_FAILED') }),
		],
		['failed with no error', job({ status: 'DEAD_LETTERED', error: null })],
	])('WHEN the job is %s THEN there is no error to show', (_, subject) => {
		expect(jobErrorKind(subject)).toBeNull();
	});
});
