import { describe, expect, it } from 'vitest';

import type { PipelineStatus } from '../model/pipeline-status';
import { deadLetteredCount } from './count-batch-stage';
import { isSummaryStepFailed } from './is-summary-step-failed';

describe('isSummaryStepFailed', () => {
	it('WHEN a RUNNING pipeline’s summary step dead-lettered THEN it failed', () => {
		expect(
			isSummaryStepFailed({
				status: 'RUNNING',
				jobs: { 'pipeline.finalize': { DEAD_LETTERED: 1 } },
			}),
		).toBe(true);
	});

	it.each<[PipelineStatus, number]>([
		['RUNNING', 0],
		['COMPLETED', 1],
		['FAILED', 1],
	])(
		'WHEN the pipeline is %s with %s dead-lettered summary steps THEN it didn’t fail',
		(status, deadLettered) => {
			expect(
				isSummaryStepFailed({
					status,
					jobs: {
						'pipeline.finalize': { DEAD_LETTERED: deadLettered, SUCCEEDED: 1 },
					},
				}),
			).toBe(false);
		},
	);
});

describe('deadLetteredCount', () => {
	it('WHEN a type has dead-lettered and cancelled jobs THEN only the dead-lettered count', () => {
		expect(
			deadLetteredCount(
				{ 'ai.enrich': { DEAD_LETTERED: 2, CANCELLED: 3, SUCCEEDED: 1 } },
				'ai.enrich',
			),
		).toBe(2);
	});

	it('WHEN the type is absent THEN 0', () => {
		expect(deadLetteredCount({}, 'image.process')).toBe(0);
	});
});
