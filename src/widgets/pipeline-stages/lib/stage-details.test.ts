import { describe, expect, it } from 'vitest';

import type {
	Pipeline,
	PipelineJobCounts,
	PipelineSummary,
} from '@/entities/pipeline';

import { pipeline, pipelineSummary } from '@/__tests__/fixtures';

import { derivePipelineStages } from './derive-pipeline-stages';
import {
	batchDetailsScope,
	batchLinesBeyondRecord,
	importDetailsScope,
} from './stage-details';

const CLEAN: PipelineJobCounts = {
	'import.csv': { SUCCEEDED: 1 },
	'ai.enrich': { SUCCEEDED: 6 },
	'image.process': { SUCCEEDED: 3 },
	'pipeline.finalize': { SUCCEEDED: 1 },
};

function completed(
	jobs: PipelineJobCounts = CLEAN,
	summary: PipelineSummary = pipelineSummary('COMPLETED'),
): Pipeline {
	return pipeline({ status: 'COMPLETED', jobs, summary });
}

function noInvalidRows(): PipelineSummary {
	return {
		...pipelineSummary('COMPLETED'),
		import: { rows: 118, imported: 118, invalid: 0 },
	};
}

describe('importDetailsScope', () => {
	it('WHEN there is no record yet THEN the import shows all of its details', () => {
		const subject = pipeline({ status: 'RUNNING', jobs: CLEAN });

		expect(
			importDetailsScope(derivePipelineStages(subject).import, null, true),
		).toBe('live');
	});

	it('WHEN the record counts no invalid row THEN nothing is left beyond it', () => {
		const subject = completed(CLEAN, noInvalidRows());

		expect(
			importDetailsScope(
				derivePipelineStages(subject).import,
				subject.summary,
				true,
			),
		).toBe('none');
	});

	it('WHEN the record counts invalid rows and the job is at hand THEN its samples and download are left', () => {
		const subject = completed();

		expect(
			importDetailsScope(
				derivePipelineStages(subject).import,
				subject.summary,
				true,
			),
		).toBe('beyond-record');
	});

	it('WHEN the record counts invalid rows but the job never came THEN nothing is left to show of them', () => {
		const subject = completed();

		expect(
			importDetailsScope(
				derivePipelineStages(subject).import,
				subject.summary,
				false,
			),
		).toBe('none');
	});

	it('WHEN the record holds no import (it failed, or succeeded only after the pipeline did) THEN the import shows all of its details', () => {
		const subject = pipeline({
			status: 'FAILED',
			jobs: { 'import.csv': { SUCCEEDED: 1 } },
		});

		expect(
			importDetailsScope(
				derivePipelineStages(subject).import,
				subject.summary,
				true,
			),
		).toBe('live');
	});
});

describe('batchDetailsScope', () => {
	it.each([
		['done', CLEAN, pipelineSummary('COMPLETED')],
		[
			'done with errors',
			{ ...CLEAN, 'ai.enrich': { SUCCEEDED: 5, DEAD_LETTERED: 1 } },
			{
				...pipelineSummary('COMPLETED'),
				enrich: { batches: 6, failedBatches: 1, enriched: 98, failed: 1 },
			},
		],
		[
			'failed',
			{ ...CLEAN, 'ai.enrich': { DEAD_LETTERED: 6 } },
			{
				...pipelineSummary('COMPLETED'),
				enrich: { batches: 6, failedBatches: 6, enriched: 0, failed: 0 },
			},
		],
	] as const)(
		'WHEN the stage is %s and its counts are the record’s THEN nothing is left beyond it',
		(_, jobs, summary) => {
			const subject = completed(jobs, summary);

			expect(
				batchDetailsScope(derivePipelineStages(subject).enrich, summary),
			).toBe('none');
		},
	);

	it('WHEN a stage had nothing to do and the record counts no batch THEN nothing is left', () => {
		const summary: PipelineSummary = {
			...pipelineSummary('COMPLETED'),
			images: { batches: 0, failedBatches: 0, processed: 0, failed: 0 },
		};
		const subject = completed(
			{
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 6 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
			summary,
		);

		expect(
			batchDetailsScope(derivePipelineStages(subject).images, summary),
		).toBe('none');
	});

	it('WHEN a batch is retried after the pipeline finished THEN the stage shows its live details', () => {
		const subject = completed({
			...CLEAN,
			'ai.enrich': { SUCCEEDED: 5, RUNNING: 1 },
		});

		expect(
			batchDetailsScope(derivePipelineStages(subject).enrich, subject.summary),
		).toBe('live');
	});

	it('WHEN a failed batch was retried to success after the pipeline finished THEN the live counts differ from the record and show', () => {
		const summary: PipelineSummary = {
			...pipelineSummary('COMPLETED'),
			enrich: { batches: 6, failedBatches: 1, enriched: 98, failed: 1 },
		};
		const subject = completed(CLEAN, summary);

		expect(
			batchDetailsScope(derivePipelineStages(subject).enrich, summary),
		).toBe('live');
	});

	it('WHEN an image batch failed THEN AI enrichment keeps the note that its products weren’t enriched', () => {
		const summary: PipelineSummary = {
			...pipelineSummary('COMPLETED'),
			images: { batches: 3, failedBatches: 1, processed: 79, failed: 2 },
		};
		const subject = completed(
			{ ...CLEAN, 'image.process': { SUCCEEDED: 2, DEAD_LETTERED: 1 } },
			summary,
		);
		const { enrich, images } = derivePipelineStages(subject);

		expect(batchDetailsScope(enrich, summary)).toBe('beyond-record');
		expect(batchLinesBeyondRecord(enrich)).toStrictEqual([
			'Products from a failed image batch weren’t enriched.',
		]);
		expect(batchDetailsScope(images, summary)).toBe('none');
	});

	it('WHEN the pipeline failed before its batches THEN each batch stage keeps why it never started', () => {
		const subject = pipeline({ status: 'FAILED' });
		const { enrich } = derivePipelineStages(subject);

		expect(batchDetailsScope(enrich, subject.summary)).toBe('beyond-record');
		expect(batchLinesBeyondRecord(enrich)).toStrictEqual([
			'The import didn’t finish, so no batches were handed out.',
		]);
	});

	it('WHEN there is no record yet THEN the stage shows its live details', () => {
		const subject = pipeline({ status: 'RUNNING' });

		expect(batchDetailsScope(derivePipelineStages(subject).enrich, null)).toBe(
			'live',
		);
	});
});
