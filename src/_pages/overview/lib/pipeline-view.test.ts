import { describe, expect, it } from 'vitest';

import { pipeline } from '@/__tests__/fixtures';

import { RECENT_PIPELINE_MS } from '../config';
import { isPipelineRecent, pipelineFacts } from './pipeline-view';

const NOW = Date.parse('2026-12-19T12:00:00.000Z');
const ago = (ms: number): string => new Date(NOW - ms).toISOString();
const DAY = 24 * 60 * 60 * 1000;

describe('isPipelineRecent', () => {
	it('WHEN the pipeline is running THEN it is recent, however long ago it started', () => {
		expect(isPipelineRecent(pipeline({ createdAt: ago(30 * DAY) }), NOW)).toBe(
			true,
		);
	});

	it.each([
		['an hour', 60 * 60 * 1000, true],
		['six days', 6 * DAY, true],
		['seven days', RECENT_PIPELINE_MS, false],
		['a month', 30 * DAY, false],
	])('WHEN it finished %s ago THEN recent is %s', (_age, age, recent) => {
		const finished = pipeline({
			status: 'COMPLETED',
			createdAt: ago(age + 60_000),
			finishedAt: ago(age),
		});
		expect(isPipelineRecent(finished, NOW)).toBe(recent);
	});
});

describe('pipelineFacts', () => {
	it('WHEN the pipeline has a summary THEN it lists the imported, invalid, enriched and imaged counts', () => {
		expect(
			pipelineFacts(pipeline({ status: 'COMPLETED_WITH_ERRORS' })),
		).toStrictEqual([
			{ key: 'imported', label: 'Products imported', value: '118' },
			{ key: 'invalid', label: 'Invalid rows', value: '2' },
			{ key: 'enriched', label: 'Products enriched', value: '98' },
			{ key: 'images', label: 'Images processed', value: '79' },
		]);
	});

	it.each([
		['is still running', pipeline()],
		['failed before its import finished', pipeline({ status: 'FAILED' })],
	])('WHEN the pipeline %s THEN it has no facts', (_case, shown) => {
		expect(pipelineFacts(shown)).toStrictEqual([]);
	});
});
