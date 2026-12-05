import { describe, expect, it } from 'vitest';

import type { PipelineStatus } from '../model/pipeline-status';
import { isPipelineFinal, pipelineStatusView } from './pipeline-status-view';

describe('pipelineStatusView — X-BADGE-02', () => {
	it.each<[PipelineStatus, string, string]>([
		['RUNNING', 'Running', 'running'],
		['COMPLETED', 'Completed', 'done'],
		['COMPLETED_WITH_ERRORS', 'Completed with errors', 'completed-with-errors'],
		['FAILED', 'Failed', 'failed'],
	])(
		'WHEN the pipeline is %s THEN the badge reads %s',
		(status, label, tone) => {
			expect(pipelineStatusView(status)).toStrictEqual({ label, tone });
		},
	);

	it('WHEN the API sends a status this app doesn’t know THEN it shows as it is, in the neutral tone', () => {
		expect(pipelineStatusView('PAUSED' as PipelineStatus)).toStrictEqual({
			label: 'PAUSED',
			tone: 'neutral',
		});
	});
});

describe('isPipelineFinal', () => {
	it.each<[PipelineStatus, boolean]>([
		['RUNNING', false],
		['COMPLETED', true],
		['COMPLETED_WITH_ERRORS', true],
		['FAILED', true],
	])('WHEN the pipeline is %s THEN final is %s', (status, final) => {
		expect(isPipelineFinal(status)).toBe(final);
	});
});
