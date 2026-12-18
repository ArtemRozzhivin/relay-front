import { describe, expect, it } from 'vitest';

import type { JobOfType, JobPayloadByType } from '../model/job';
import type { JobStatus } from '../model/job-status';
import type { JobType } from '../model/job-type';
import {
	canCancel,
	canDownloadErrorReport,
	canRetry,
	canStartOver,
} from './job-actions';

const PAYLOADS: JobPayloadByType = {
	MOCK: { durationMs: 10, failureRate: 0, steps: 1 },
	CHARGE: { amountCents: 1500, reference: 'inv_1029', delayMs: 0 },
	'import.csv': { key: 'uploads/2b7c9e1a-0000-4000-8000-000000000001/a.csv' },
	'image.process': { skus: ['SKU-1'] },
	'ai.enrich': { skus: ['SKU-1'] },
	'pipeline.finalize': { pipelineId: '9a1d2c3b-0000-4000-8000-000000000003' },
};

function job<T extends JobType>(
	type: T,
	overrides: Partial<JobOfType<T>> = {},
): JobOfType<T> {
	return {
		id: '6f1c2a3b-0000-4000-8000-000000000001',
		userId: '2b7c9e1a-0000-4000-8000-000000000001',
		type,
		payload: PAYLOADS[type],
		status: 'QUEUED',
		attempts: 0,
		maxAttempts: 5,
		idempotencyKey: '0b8e3c1a-5f7e-4a51-9a39-2f0c8f6d1e77',
		result: null,
		error: null,
		progress: null,
		cancelRequested: false,
		effectCommitted: false,
		correlationId: '3d9a51e2-0000-4000-8000-000000000002',
		pipelineId: null,
		modelUsage: { tokensIn: 0, tokensOut: 0, estimatedCostUsd: 0 },
		createdAt: '2026-12-04T10:00:00.000Z',
		updatedAt: '2026-12-04T10:00:00.000Z',
		startedAt: null,
		finishedAt: null,
		...overrides,
	} as JobOfType<T>;
}

const IMPORT_RESULT = {
	rows: 1001,
	imported: 998,
	invalid: 3,
	invalidSamples: [{ line: 3, reason: 'price: Invalid' }],
};

describe('canCancel — docs/relay/domain.md § Cancelling + DC12', () => {
	it.each<JobStatus>(['QUEUED', 'RUNNING'])(
		'WHEN a %s job has no cancel request and no committed effect THEN Cancel is offered',
		(status) => {
			expect(canCancel(job('MOCK', { status }))).toBe(true);
		},
	);

	it.each<JobStatus>(['SUCCEEDED', 'DEAD_LETTERED', 'CANCELLED'])(
		'WHEN the job is final (%s) THEN no Cancel',
		(status) => {
			expect(canCancel(job('MOCK', { status }))).toBe(false);
		},
	);

	it('WHEN a cancel was already asked for THEN no Cancel (Stopping… shows instead)', () => {
		expect(
			canCancel(job('MOCK', { status: 'RUNNING', cancelRequested: true })),
		).toBe(false);
	});

	it('WHEN a CHARGE has committed its effect THEN no Cancel', () => {
		expect(
			canCancel(job('CHARGE', { status: 'QUEUED', effectCommitted: true })),
		).toBe(false);
	});

	it('WHEN the job is the pipeline’s summary step (pipeline.finalize) THEN no Cancel', () => {
		expect(canCancel(job('pipeline.finalize', { status: 'RUNNING' }))).toBe(
			false,
		);
	});
});

describe('canRetry', () => {
	it.each<[JobStatus, boolean]>([
		['QUEUED', false],
		['RUNNING', false],
		['SUCCEEDED', false],
		['DEAD_LETTERED', true],
		['CANCELLED', false],
	])('WHEN the status is %s THEN Retry is %s', (status, offered) => {
		expect(canRetry(job('MOCK', { status }))).toBe(offered);
	});
});

describe('canStartOver', () => {
	it('WHEN a dead-lettered import THEN Start over is offered', () => {
		expect(canStartOver(job('import.csv', { status: 'DEAD_LETTERED' }))).toBe(
			true,
		);
	});

	it('WHEN a dead-lettered job of another type THEN no Start over', () => {
		expect(canStartOver(job('ai.enrich', { status: 'DEAD_LETTERED' }))).toBe(
			false,
		);
	});

	it('WHEN an import that isn’t dead-lettered THEN no Start over', () => {
		expect(canStartOver(job('import.csv', { status: 'SUCCEEDED' }))).toBe(
			false,
		);
	});
});

describe('canDownloadErrorReport — JOB-11', () => {
	it('WHEN a SUCCEEDED import has invalid rows THEN the report is offered', () => {
		expect(
			canDownloadErrorReport(
				job('import.csv', { status: 'SUCCEEDED', result: IMPORT_RESULT }),
			),
		).toBe(true);
	});

	it('WHEN a SUCCEEDED import has no invalid rows THEN no report', () => {
		expect(
			canDownloadErrorReport(
				job('import.csv', {
					status: 'SUCCEEDED',
					result: { ...IMPORT_RESULT, invalid: 0, invalidSamples: [] },
				}),
			),
		).toBe(false);
	});

	it('WHEN an import dead-lettered as IMPORT_MOSTLY_INVALID THEN no report', () => {
		expect(
			canDownloadErrorReport(
				job('import.csv', {
					status: 'DEAD_LETTERED',
					error: {
						code: 'TERMINAL_FAILURE',
						message: '57 of the first 100 rows are invalid',
						attempt: 1,
						reason: 'IMPORT_MOSTLY_INVALID',
					},
				}),
			),
		).toBe(false);
	});

	it('WHEN a job of another type succeeded THEN no report', () => {
		expect(
			canDownloadErrorReport(
				job('MOCK', { status: 'SUCCEEDED', result: { sleptMs: 10 } }),
			),
		).toBe(false);
	});
});
