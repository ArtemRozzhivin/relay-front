import { describe, expect, it } from 'vitest';

import type { PipelineJobCounts } from '../model/pipeline';
import { countBatchStage, isUnfinished } from './count-batch-stage';

const RUNNING_JOBS: PipelineJobCounts = {
	'import.csv': { SUCCEEDED: 1 },
	'ai.enrich': { SUCCEEDED: 3, RUNNING: 1, QUEUED: 46 },
	'image.process': {
		SUCCEEDED: 17,
		DEAD_LETTERED: 2,
		CANCELLED: 1,
		RUNNING: 3,
		QUEUED: 2,
	},
};

describe('countBatchStage — PIPE-04, docs/relay/domain.md § Its stages', () => {
	it('WHEN the stage’s key is missing THEN every count is 0 and it is not present', () => {
		expect(
			countBatchStage({ 'import.csv': { RUNNING: 1 } }, 'ai.enrich'),
		).toStrictEqual({
			present: false,
			total: 0,
			done: 0,
			failed: 0,
			running: 0,
			waiting: 0,
		});
	});

	it('WHEN the stage has batches in every status THEN total is the sum, done and failed count both failure kinds', () => {
		expect(countBatchStage(RUNNING_JOBS, 'image.process')).toStrictEqual({
			present: true,
			total: 25,
			done: 20,
			failed: 3,
			running: 3,
			waiting: 2,
		});
	});

	it('WHEN some statuses are missing under the key THEN they count as 0', () => {
		expect(countBatchStage(RUNNING_JOBS, 'ai.enrich')).toStrictEqual({
			present: true,
			total: 50,
			done: 3,
			failed: 0,
			running: 1,
			waiting: 46,
		});
	});

	it('WHEN the summary step dead-lettered THEN its stage shows it failed', () => {
		expect(
			countBatchStage(
				{ 'pipeline.finalize': { DEAD_LETTERED: 1 } },
				'pipeline.finalize',
			),
		).toMatchObject({ present: true, failed: 1 });
	});
});

describe('isUnfinished', () => {
	it.each<[string, PipelineJobCounts['ai.enrich'], boolean]>([
		['one is running', { SUCCEEDED: 2, RUNNING: 1 }, true],
		['one is queued', { DEAD_LETTERED: 1, QUEUED: 1 }, true],
		[
			'every one is final',
			{ SUCCEEDED: 2, DEAD_LETTERED: 1, CANCELLED: 1 },
			false,
		],
		['the key is missing', undefined, false],
	])('WHEN %s THEN unfinished is %s', (_name, byStatus, unfinished) => {
		const jobs: PipelineJobCounts =
			byStatus === undefined ? {} : { 'ai.enrich': byStatus };

		expect(isUnfinished(countBatchStage(jobs, 'ai.enrich'))).toBe(unfinished);
	});
});
