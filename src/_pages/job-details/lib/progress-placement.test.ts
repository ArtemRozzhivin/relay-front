import { describe, expect, it } from 'vitest';

import { job, jobError } from '@/__tests__/fixtures';

import { progressPlacement } from './progress-placement';

describe('progressPlacement', () => {
	it.each(['import.csv', 'ai.enrich', 'image.process', 'MOCK'] as const)(
		'WHEN a %s job waits with no report yet THEN its Progress section is already there',
		(type) => {
			expect(progressPlacement(job({ type, status: 'QUEUED' }))).toBe(
				'section',
			);
		},
	);

	it('WHEN a job of a type that never reports waits THEN there is no progress to place', () => {
		expect(progressPlacement(job({ type: 'CHARGE', status: 'QUEUED' }))).toBe(
			null,
		);
	});

	it('WHEN a job of a type that never reports is retrying THEN the section holds the attempt line', () => {
		expect(
			progressPlacement(
				job({
					type: 'CHARGE',
					status: 'QUEUED',
					attempts: 1,
					error: jobError('ATTEMPT_FAILED'),
				}),
			),
		).toBe('section');
	});

	it.each([
		['a Mock job, whose Result counts nothing', job({ status: 'SUCCEEDED' })],
		[
			'a job with no result',
			job({
				type: 'image.process',
				status: 'SUCCEEDED',
				result: null,
			}),
		],
		[
			'a failed job',
			job({ status: 'DEAD_LETTERED', progress: { processed: 2, total: 3 } }),
		],
		[
			'a cancelled job',
			job({ status: 'CANCELLED', progress: { processed: 2, total: 3 } }),
		],
	])(
		'WHEN %s has a report THEN its progress is a Details line',
		(_, subject) => {
			expect(progressPlacement(subject)).toBe('fact');
		},
	);

	it.each(['import.csv', 'ai.enrich', 'image.process'] as const)(
		'WHEN a %s job is Done THEN its Result counts the work and progress shows nowhere',
		(type) => {
			expect(progressPlacement(job({ type, status: 'SUCCEEDED' }))).toBe(null);
		},
	);

	it('WHEN a finished job never reported THEN there is no progress to place', () => {
		expect(progressPlacement(job({ status: 'CANCELLED' }))).toBe(null);
	});
});
