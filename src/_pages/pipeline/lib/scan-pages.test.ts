import { describe, expect, it } from 'vitest';

import type { Job } from '@/entities/job';

import { job } from '@/__tests__/fixtures';

import { loadedPageCount, scanAiCost, scanFailedBatches } from './scan-pages';

const PIPELINE_ID = '7c2a1f3e-4b5d-4e6f-8a9b-0c1d2e3f4a5b';
const OTHER_PIPELINE_ID = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
const PIPELINE_CREATED = '2026-12-01T09:00:00.000Z';
const NEWER = '2026-12-02T09:00:00.000Z';
const OLDER = '2026-11-30T09:00:00.000Z';

const LIMITS = { pageLimit: 100, maxPages: 5 };

function deadBatch(pipelineId: string | null): Job {
	return job({ type: 'ai.enrich', status: 'DEAD_LETTERED', pipelineId });
}

function aiBatch(
	pipelineId: string | null,
	createdAt: string,
	estimatedCostUsd = 0,
): Job {
	return job({
		type: 'ai.enrich',
		status: 'SUCCEEDED',
		pipelineId,
		createdAt,
		modelUsage: { tokensIn: 10, tokensOut: 5, estimatedCostUsd },
	});
}

const others = (count: number, make: () => Job): Job[] =>
	Array.from({ length: count }, make);

describe('loadedPageCount', () => {
	it.each([
		[0, 1],
		[1, 1],
		[100, 1],
		[101, 2],
		[500, 5],
	])(
		'WHEN %i items are loaded THEN they fill %i pages of 100',
		(items, pages) => {
			expect(loadedPageCount(items, 100)).toBe(pages);
		},
	);
});

describe('scanFailedBatches — U11', () => {
	it('WHEN the loaded rows hold other pipelines’ and standalone jobs THEN only this pipeline’s are kept', () => {
		const mine = deadBatch(PIPELINE_ID);
		const scan = scanFailedBatches({
			jobs: [deadBatch(OTHER_PIPELINE_ID), mine, deadBatch(null)],
			pipelineId: PIPELINE_ID,
			expected: 1,
			hasMore: true,
			...LIMITS,
		});

		expect(scan).toStrictEqual({ batches: [mine], needsMore: false });
	});

	it('WHEN fewer than the count are found and another page exists THEN it needs more', () => {
		expect(
			scanFailedBatches({
				jobs: others(100, () => deadBatch(OTHER_PIPELINE_ID)),
				pipelineId: PIPELINE_ID,
				expected: 2,
				hasMore: true,
				...LIMITS,
			}).needsMore,
		).toBe(true);
	});

	it('WHEN the last page is loaded THEN it stops short of the count', () => {
		expect(
			scanFailedBatches({
				jobs: [deadBatch(OTHER_PIPELINE_ID)],
				pipelineId: PIPELINE_ID,
				expected: 2,
				hasMore: false,
				...LIMITS,
			}).needsMore,
		).toBe(false);
	});

	it('WHEN 5 pages are loaded THEN it stops short of the count', () => {
		expect(
			scanFailedBatches({
				jobs: others(500, () => deadBatch(OTHER_PIPELINE_ID)),
				pipelineId: PIPELINE_ID,
				expected: 2,
				hasMore: true,
				...LIMITS,
			}).needsMore,
		).toBe(false);
	});
});

describe('scanAiCost — PIPE-10', () => {
	const pipeline = { id: PIPELINE_ID, createdAt: PIPELINE_CREATED };

	it('WHEN a loaded job is older than the pipeline THEN the sum of its batches’ costs is complete', () => {
		const scan = scanAiCost({
			jobs: [
				aiBatch(OTHER_PIPELINE_ID, NEWER, 0.5),
				aiBatch(PIPELINE_ID, NEWER, 0.0012),
				aiBatch(PIPELINE_ID, NEWER, 0.0024),
				aiBatch(null, OLDER, 0.25),
			],
			pipeline,
			hasMore: true,
			pageLimit: 100,
			maxPages: 3,
		});

		expect(scan.complete).toBe(true);
		expect(scan.needsMore).toBe(false);
		expect(scan.costUsd).toBeCloseTo(0.0036, 10);
	});

	it('WHEN the last page is loaded THEN the sum is complete without reaching an older job', () => {
		expect(
			scanAiCost({
				jobs: [aiBatch(PIPELINE_ID, NEWER, 0.002)],
				pipeline,
				hasMore: false,
				pageLimit: 100,
				maxPages: 3,
			}),
		).toStrictEqual({ costUsd: 0.002, complete: true, needsMore: false });
	});

	it('WHEN every loaded job is newer and another page exists THEN there is no figure and it needs more', () => {
		expect(
			scanAiCost({
				jobs: others(200, () => aiBatch(PIPELINE_ID, NEWER, 0.001)),
				pipeline,
				hasMore: true,
				pageLimit: 100,
				maxPages: 3,
			}),
		).toStrictEqual({ costUsd: null, complete: false, needsMore: true });
	});

	it('WHEN 3 full pages are all newer than the pipeline THEN there is no figure and it stops', () => {
		expect(
			scanAiCost({
				jobs: others(300, () => aiBatch(PIPELINE_ID, NEWER, 0.001)),
				pipeline,
				hasMore: true,
				pageLimit: 100,
				maxPages: 3,
			}),
		).toStrictEqual({ costUsd: null, complete: false, needsMore: false });
	});
});
