import { describe, expect, it } from 'vitest';

import type { Job } from '@/entities/job';

import { job } from '@/__tests__/fixtures';

import { cancelOutcome, hasSafePoint } from './cancel-outcome';

describe('hasSafePoint', () => {
	it.each<[string, Job, boolean]>([
		['an import', job({ type: 'import.csv' }), true],
		['an image batch', job({ type: 'image.process' }), true],
		[
			'a MOCK of several steps',
			job({
				type: 'MOCK',
				payload: { steps: 3, durationMs: 10, failureRate: 0 },
			}),
			true,
		],
		[
			'a one-step MOCK',
			job({
				type: 'MOCK',
				payload: { steps: 1, durationMs: 10, failureRate: 0 },
			}),
			false,
		],
		['an AI batch', job({ type: 'ai.enrich' }), false],
		['a CHARGE', job({ type: 'CHARGE' }), false],
	])('WHEN the job is %s THEN hasSafePoint is %s', (_name, subject, safe) => {
		expect(hasSafePoint(subject)).toBe(safe);
	});
});

describe('cancelOutcome', () => {
	it.each<[string, Job, ReturnType<typeof cancelOutcome>]>([
		[
			'CANCELLED',
			job({ status: 'CANCELLED', cancelRequested: true }),
			'cancelled',
		],
		[
			'SUCCEEDED after the request',
			job({ status: 'SUCCEEDED', cancelRequested: true }),
			'finished',
		],
		[
			'a QUEUED CHARGE whose effect is committed',
			job({
				type: 'CHARGE',
				status: 'QUEUED',
				cancelRequested: true,
				effectCommitted: true,
			}),
			'committed',
		],
		[
			'a RUNNING AI batch',
			job({ type: 'ai.enrich', status: 'RUNNING', cancelRequested: true }),
			'finishing',
		],
		[
			'a RUNNING one-step MOCK',
			job({
				type: 'MOCK',
				status: 'RUNNING',
				cancelRequested: true,
				payload: { steps: 1, durationMs: 10, failureRate: 0 },
			}),
			'finishing',
		],
		[
			'a RUNNING import',
			job({ type: 'import.csv', status: 'RUNNING', cancelRequested: true }),
			'stopping',
		],
		[
			'a QUEUED job a worker claimed meanwhile',
			job({ type: 'ai.enrich', status: 'QUEUED', cancelRequested: true }),
			'stopping',
		],
	])(
		'WHEN the answer is %s THEN the outcome is %s',
		(_name, answer, outcome) => {
			expect(cancelOutcome(answer)).toBe(outcome);
		},
	);
});
