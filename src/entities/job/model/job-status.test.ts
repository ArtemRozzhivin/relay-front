import { describe, expect, it } from 'vitest';

import {
	isJobFinal,
	isStopping,
	type JobStatus,
	UNFINISHED_JOB_STATUSES,
} from './job-status';

describe('isJobFinal', () => {
	it.each<[JobStatus, boolean]>([
		['QUEUED', false],
		['RUNNING', false],
		['SUCCEEDED', true],
		['DEAD_LETTERED', true],
		['CANCELLED', true],
	])('WHEN the status is %s THEN final is %s', (status, final) => {
		expect(isJobFinal(status)).toBe(final);
	});
});

describe('isStopping', () => {
	it('WHEN no cancel was asked for THEN it is not stopping', () => {
		expect(isStopping({ status: 'RUNNING', cancelRequested: false })).toBe(
			false,
		);
	});

	it('WHEN a running job has a cancel request THEN it is stopping', () => {
		expect(isStopping({ status: 'RUNNING', cancelRequested: true })).toBe(true);
	});
});

describe('UNFINISHED_JOB_STATUSES', () => {
	it('WHEN the statuses are split THEN the unfinished ones are those that are not final', () => {
		expect(UNFINISHED_JOB_STATUSES).toStrictEqual(['QUEUED', 'RUNNING']);
	});
});
