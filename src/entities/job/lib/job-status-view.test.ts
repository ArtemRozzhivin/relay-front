import { describe, expect, it } from 'vitest';

import { BADGE_TONES } from '@/shared/ui';

import type { JobError } from '../model/job';
import { JOB_STATUSES, type JobStatus } from '../model/job-status';
import { isJobFinal, isStopping, jobStatusView } from './job-status-view';

type Input = Parameters<typeof jobStatusView>[0];

function input(overrides: Partial<Input> = {}): Input {
	return {
		status: 'QUEUED',
		error: null,
		cancelRequested: false,
		attempts: 0,
		maxAttempts: 5,
		...overrides,
	};
}

const ATTEMPT_FAILED: JobError = {
	code: 'ATTEMPT_FAILED',
	message: '3 of 50 images could not be downloaded this time (Timed out)',
	attempt: 2,
};

describe('jobStatusView — docs/relay/domain.md:70-84', () => {
	it.each<[string, Partial<Input>, string, string]>([
		['QUEUED', { status: 'QUEUED' }, 'Waiting', 'waiting'],
		['RUNNING', { status: 'RUNNING', attempts: 1 }, 'Running', 'running'],
		['SUCCEEDED', { status: 'SUCCEEDED', attempts: 1 }, 'Done', 'done'],
		[
			'DEAD_LETTERED',
			{
				status: 'DEAD_LETTERED',
				attempts: 5,
				error: {
					code: 'ATTEMPTS_EXHAUSTED',
					message: 'A service the job calls is busy; retry after 60000 ms',
					attempt: 5,
				},
			},
			'Failed',
			'failed',
		],
		['CANCELLED', { status: 'CANCELLED' }, 'Cancelled', 'cancelled'],
	])('WHEN the status is %s THEN the badge reads %s', (_, job, label, tone) => {
		const view = jobStatusView(input(job));

		expect(view.label).toBe(label);
		expect(view.tone).toBe(tone);
		expect(view.detail).toBeNull();
	});

	it('WHEN a QUEUED job carries ATTEMPT_FAILED THEN it is Retrying with "Attempt {n} failed: {message}"', () => {
		const view = jobStatusView(
			input({ status: 'QUEUED', attempts: 2, error: ATTEMPT_FAILED }),
		);

		expect(view).toStrictEqual({
			state: 'retrying',
			label: 'Retrying',
			tone: 'retrying',
			detail:
				'Attempt 2 failed: 3 of 50 images could not be downloaded this time (Timed out)',
		});
	});

	it('WHEN the ATTEMPT_FAILED error has no attempt number THEN the job’s attempts stand in', () => {
		const view = jobStatusView(
			input({
				status: 'QUEUED',
				attempts: 3,
				error: { code: 'ATTEMPT_FAILED', message: 'Timed out' },
			}),
		);

		expect(view.detail).toBe('Attempt 3 failed: Timed out');
	});

	it('WHEN the next attempt runs while ATTEMPT_FAILED persists THEN Running adds "Attempt {attempts} of {maxAttempts}"', () => {
		const view = jobStatusView(
			input({ status: 'RUNNING', attempts: 3, error: ATTEMPT_FAILED }),
		);

		expect(view.label).toBe('Running');
		expect(view.detail).toBe('Attempt 3 of 5');
	});

	it('WHEN attempts exceed maxAttempts on a running retry THEN the attempt line is clamped', () => {
		const view = jobStatusView(
			input({ status: 'RUNNING', attempts: 7, error: ATTEMPT_FAILED }),
		);

		expect(view.detail).toBe('Attempt 5 of 5');
	});

	it('WHEN a CANCELLED job still carries an old ATTEMPT_FAILED THEN it is Cancelled, with no failure text', () => {
		const view = jobStatusView(
			input({ status: 'CANCELLED', attempts: 2, error: ATTEMPT_FAILED }),
		);

		expect(view).toStrictEqual({
			state: 'cancelled',
			label: 'Cancelled',
			tone: 'cancelled',
			detail: null,
		});
	});

	it.each<JobStatus>(['QUEUED', 'RUNNING'])(
		'WHEN a %s job has a cancel request THEN it is Stopping…',
		(status) => {
			const view = jobStatusView(input({ status, cancelRequested: true }));

			expect(view.state).toBe('stopping');
			expect(view.label).toBe('Stopping…');
			expect(view.tone).toBe('cancelled');
		},
	);

	it('WHEN a Retrying job gets a cancel request THEN Stopping… wins', () => {
		const view = jobStatusView(
			input({ status: 'QUEUED', error: ATTEMPT_FAILED, cancelRequested: true }),
		);

		expect(view.label).toBe('Stopping…');
	});

	it.each<[JobStatus, string]>([
		['SUCCEEDED', 'Done'],
		['CANCELLED', 'Cancelled'],
	])(
		'WHEN a %s job still says cancelRequested THEN it shows its final status, not Stopping…',
		(status, label) => {
			expect(
				jobStatusView(input({ status, cancelRequested: true })).label,
			).toBe(label);
		},
	);

	it('WHEN the API sends a status this app doesn’t know THEN it shows as it is, in the neutral tone', () => {
		const view = jobStatusView(input({ status: 'PAUSED' as JobStatus }));

		expect(view).toStrictEqual({
			state: 'unknown',
			label: 'PAUSED',
			tone: 'neutral',
			detail: null,
		});
	});

	it('WHEN any status is shown THEN its tone is one of the badge tones', () => {
		for (const status of JOB_STATUSES) {
			for (const cancelRequested of [false, true]) {
				const { tone } = jobStatusView(input({ status, cancelRequested }));
				expect(BADGE_TONES).toContain(tone);
			}
		}
	});
});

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
