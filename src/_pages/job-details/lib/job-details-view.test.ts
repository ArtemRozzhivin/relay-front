import { describe, expect, it } from 'vitest';

import { job } from '@/__tests__/fixtures';

import { jobTitle, tookMs } from './job-details-view';

describe('tookMs', () => {
	it('WHEN the job is final with a start and a finish THEN the span of its last attempt (JOB-04)', () => {
		expect(tookMs(job({ status: 'SUCCEEDED' }))).toBe(3500);
	});

	it.each(['QUEUED', 'RUNNING'] as const)(
		'WHEN the job is %s THEN nothing, even with stale times held (JOB-04)',
		(status) => {
			expect(
				tookMs({
					status,
					startedAt: '2026-12-01T09:00:01.000Z',
					finishedAt: '2026-12-01T09:00:02.000Z',
				}),
			).toBeNull();
		},
	);

	it('WHEN a cancelled job never started THEN nothing', () => {
		expect(tookMs(job({ status: 'CANCELLED' }))).toBeNull();
	});

	it('WHEN the finish is before the start THEN nothing', () => {
		expect(
			tookMs({
				status: 'SUCCEEDED',
				startedAt: '2026-12-01T09:00:02.000Z',
				finishedAt: '2026-12-01T09:00:01.000Z',
			}),
		).toBeNull();
	});
});

describe('jobTitle', () => {
	it('WHEN the type is known THEN its label; WHEN the API adds one THEN its own name', () => {
		expect(jobTitle('import.csv')).toBe('Import');
		expect(jobTitle('video.render' as never)).toBe('video.render');
	});
});
