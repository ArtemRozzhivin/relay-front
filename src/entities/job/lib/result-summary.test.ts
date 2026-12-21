import { describe, expect, it } from 'vitest';

import type {
	JobOfType,
	JobPayloadByType,
	JobResultByType,
} from '../model/job';
import type { JobType } from '../model/job-type';
import { resultSummary } from './result-summary';

const PAYLOADS: JobPayloadByType = {
	MOCK: { durationMs: 5000, failureRate: 0, steps: 10 },
	CHARGE: { amountCents: 1500, reference: 'inv_1029', delayMs: 0 },
	'import.csv': { key: 'uploads/2b7c9e1a-0000-4000-8000-000000000001/a.csv' },
	'image.process': { skus: ['SKU-1', 'SKU-2'] },
	'ai.enrich': { skus: ['SKU-1', 'SKU-2'] },
	'pipeline.finalize': { pipelineId: '9a1d2c3b-0000-4000-8000-000000000003' },
};

function succeeded<T extends JobType>(
	type: T,
	result: JobResultByType[T],
): JobOfType<T> {
	return {
		id: '6f1c2a3b-0000-4000-8000-000000000001',
		userId: '2b7c9e1a-0000-4000-8000-000000000001',
		type,
		payload: PAYLOADS[type],
		status: 'SUCCEEDED',
		attempts: 1,
		maxAttempts: 5,
		idempotencyKey: '0b8e3c1a-5f7e-4a51-9a39-2f0c8f6d1e77',
		result,
		error: null,
		progress: null,
		cancelRequested: false,
		effectCommitted: false,
		correlationId: '3d9a51e2-0000-4000-8000-000000000002',
		pipelineId: null,
		modelUsage: { tokensIn: 0, tokensOut: 0, estimatedCostUsd: 0 },
		createdAt: '2026-12-04T10:00:00.000Z',
		updatedAt: '2026-12-04T10:00:05.000Z',
		startedAt: '2026-12-04T10:00:00.100Z',
		finishedAt: '2026-12-04T10:00:05.000Z',
	} as JobOfType<T>;
}

const facts = (summary: ReturnType<typeof resultSummary>) =>
	summary?.facts.map(({ label, value }) => [label, value]);

describe('resultSummary — JOB-02, every field of docs/relay/api.md §3 (DC13)', () => {
	it('WHEN the job hasn’t succeeded THEN there is no result to show', () => {
		const failed = {
			...succeeded('import.csv', {
				rows: 0,
				imported: 0,
				invalid: 0,
				invalidSamples: [],
			}),
			status: 'DEAD_LETTERED' as const,
			result: null,
		};

		expect(resultSummary(failed)).toBeNull();
	});

	it('WHEN an import succeeded THEN rows, imported, invalid, and at most 10 sample bad rows', () => {
		const invalidSamples = Array.from({ length: 12 }, (_, i) => ({
			line: i + 2,
			reason: 'price: Invalid',
		}));
		const summary = resultSummary(
			succeeded('import.csv', {
				rows: 1012,
				imported: 1000,
				invalid: 12,
				invalidSamples,
			}),
		);

		expect(facts(summary)).toStrictEqual([
			['Rows read', '1,012'],
			['Imported', '1,000'],
			['Invalid rows', '12'],
		]);
		expect(summary?.invalidSamples).toHaveLength(10);
		expect(summary?.invalidSamples[0]).toStrictEqual({
			line: 2,
			reason: 'price: Invalid',
		});
	});

	it('WHEN an AI batch succeeded THEN superseded, already done and skus not found are shown too', () => {
		const summary = resultSummary(
			succeeded('ai.enrich', {
				requested: 20,
				enriched: 15,
				failed: 1,
				superseded: 2,
				alreadyReady: 1,
				notFound: ['SKU-404'],
			}),
		);

		expect(facts(summary)).toStrictEqual([
			['Requested', '20'],
			['Enriched', '15'],
			['Failed', '1'],
			['Superseded', '2'],
			['Already done', '1'],
		]);
		expect(summary?.notFound).toStrictEqual(['SKU-404']);
	});

	it('WHEN an image batch succeeded THEN every count, without image included, and skus not found', () => {
		const summary = resultSummary(
			succeeded('image.process', {
				requested: 50,
				processed: 44,
				failed: 2,
				superseded: 1,
				alreadyReady: 2,
				withoutImage: 1,
				notFound: [],
			}),
		);

		expect(facts(summary)).toStrictEqual([
			['Requested', '50'],
			['Processed', '44'],
			['Failed', '2'],
			['Superseded', '1'],
			['Already done', '2'],
			['Without image', '1'],
		]);
		expect(summary?.notFound).toStrictEqual([]);
	});

	it('WHEN the summary step succeeded THEN nothing of its own, only its pipeline', () => {
		const summary = resultSummary(
			succeeded('pipeline.finalize', {
				pipelineId: '9a1d2c3b-0000-4000-8000-000000000003',
				status: 'COMPLETED',
				summary: {
					import: { rows: 1, imported: 1, invalid: 0 },
					enrich: { batches: 1, failedBatches: 0, enriched: 1, failed: 0 },
					images: { batches: 1, failedBatches: 0, processed: 1, failed: 0 },
				},
			}),
		);

		expect(summary?.facts).toStrictEqual([]);
		expect(summary?.pipelineId).toBe('9a1d2c3b-0000-4000-8000-000000000003');
	});

	it('WHEN a MOCK succeeded THEN how long it slept', () => {
		expect(
			facts(resultSummary(succeeded('MOCK', { sleptMs: 5000 }))),
		).toStrictEqual([['Slept', '5,000 ms']]);
	});

	it('WHEN a CHARGE succeeded THEN the amount in cents and the reference', () => {
		const summary = resultSummary(
			succeeded('CHARGE', { charged: 1500, reference: 'inv_1029' }),
		);

		expect(facts(summary)).toStrictEqual([
			['Charged', '1,500 cents'],
			['Charge reference', 'inv_1029'],
		]);
		expect(summary?.deduplicated).toBe(false);
	});

	it('WHEN a count of things that went wrong is above zero THEN its tone is problem; at zero, and on every other count, default', () => {
		const tones = (summary: ReturnType<typeof resultSummary>) =>
			summary?.facts.map(({ key, kind, tone }) => [key, kind, tone]);

		expect(
			tones(
				resultSummary(
					succeeded('import.csv', {
						rows: 3,
						imported: 2,
						invalid: 1,
						invalidSamples: [],
					}),
				),
			),
		).toStrictEqual([
			['rows', 'count', 'default'],
			['imported', 'count', 'default'],
			['invalid', 'count', 'problem'],
		]);
		expect(
			resultSummary(
				succeeded('ai.enrich', {
					requested: 1,
					enriched: 1,
					failed: 0,
					superseded: 0,
					alreadyReady: 0,
					notFound: [],
				}),
			)?.facts.find(({ key }) => key === 'failed')?.tone,
		).toBe('default');
	});

	it('WHEN a MOCK or a CHARGE succeeded THEN its facts are text and a code, not counts', () => {
		expect(
			resultSummary(succeeded('MOCK', { sleptMs: 5000 }))?.facts.map(
				({ kind }) => kind,
			),
		).toStrictEqual(['text']);
		expect(
			resultSummary(
				succeeded('CHARGE', { charged: 1500, reference: 'inv_1029' }),
			)?.facts.map(({ kind }) => kind),
		).toStrictEqual(['text', 'code']);
	});

	it('WHEN a retried CHARGE found the payment already made THEN deduplicated is shown as the exactly-once proof', () => {
		const summary = resultSummary(
			succeeded('CHARGE', {
				charged: 1500,
				reference: 'inv_1029',
				deduplicated: true,
			}),
		);

		expect(summary?.deduplicated).toBe(true);
	});
});
