import { describe, expect, it } from 'vitest';

import type { PipelineJobCounts } from '@/entities/pipeline';

import { pipeline } from '@/__tests__/fixtures';

import { areProductsProcessing } from './are-products-processing';

const finished = (jobs: PipelineJobCounts) =>
	pipeline({ status: 'COMPLETED_WITH_ERRORS', jobs });

describe('areProductsProcessing', () => {
	it('WHEN the current pipeline is running THEN products are processing (PROD-15)', () => {
		expect(
			areProductsProcessing({ pipeline: pipeline(), isRunning: true }),
		).toBe(true);
	});

	it('WHEN there is no current pipeline THEN products are not processing', () => {
		expect(areProductsProcessing({ pipeline: null, isRunning: false })).toBe(
			false,
		);
	});

	it.each<[string, PipelineJobCounts]>([
		['an image batch waits', { 'image.process': { SUCCEEDED: 2, QUEUED: 1 } }],
		['an image batch runs', { 'image.process': { RUNNING: 1 } }],
		['an AI batch waits', { 'ai.enrich': { DEAD_LETTERED: 1, QUEUED: 1 } }],
		['an AI batch runs', { 'ai.enrich': { RUNNING: 1 } }],
	])(
		'WHEN the pipeline finished but %s (a retried batch) THEN products are processing (PIPE-14)',
		(_, jobs) => {
			expect(
				areProductsProcessing({ pipeline: finished(jobs), isRunning: false }),
			).toBe(true);
		},
	);

	it.each<[string, PipelineJobCounts]>([
		[
			'every batch ended',
			{
				'ai.enrich': { SUCCEEDED: 5, DEAD_LETTERED: 1 },
				'image.process': { SUCCEEDED: 2, CANCELLED: 1 },
			},
		],
		['only the summary step waits', { 'pipeline.finalize': { QUEUED: 1 } }],
		['only the import runs', { 'import.csv': { RUNNING: 1 } }],
		['it has no batches', {}],
	])(
		'WHEN the pipeline finished and %s THEN products are not processing',
		(_, jobs) => {
			expect(
				areProductsProcessing({ pipeline: finished(jobs), isRunning: false }),
			).toBe(false);
		},
	);
});
