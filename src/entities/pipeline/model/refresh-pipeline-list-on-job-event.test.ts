import { describe, expect, it } from 'vitest';

import type { JobStatus } from '@/entities/job/@x/pipeline';

import { fakeUuid, job, jobUpdatedEvent } from '@/__tests__/fixtures';

import { refreshPipelineListOnJobEvent } from './refresh-pipeline-list-on-job-event';

const EVERY_STATUS: JobStatus[] = [
	'QUEUED',
	'RUNNING',
	'SUCCEEDED',
	'DEAD_LETTERED',
	'CANCELLED',
];

describe('refreshPipelineListOnJobEvent', () => {
	it.each(EVERY_STATUS)(
		'WHEN an event of a pipeline job is %s THEN it returns { Pipeline, LIST }',
		(status) => {
			const event = jobUpdatedEvent(job({ type: 'ai.enrich', status }), {
				type: 'ai.enrich',
				pipelineId: fakeUuid(),
			});

			expect(refreshPipelineListOnJobEvent(event)).toStrictEqual([
				{ type: 'Pipeline', id: 'LIST' },
			]);
		},
	);

	it('WHEN a progress event of a pipeline job comes THEN it returns { Pipeline, LIST } too', () => {
		const running = job({ type: 'import.csv', status: 'RUNNING' });
		const event = jobUpdatedEvent(running, {
			type: 'import.csv',
			pipelineId: fakeUuid(),
			progress: { processed: 500 },
		});

		expect(refreshPipelineListOnJobEvent(event)).toStrictEqual([
			{ type: 'Pipeline', id: 'LIST' },
		]);
	});

	it.each([
		['null, a job outside any pipeline', null],
		['left out', undefined],
	])(
		'WHEN the event’s pipelineId is %s THEN it returns no tag',
		(_case, pipelineId) => {
			const event = jobUpdatedEvent(
				job({ type: 'import.csv', status: 'SUCCEEDED' }),
				{
					type: 'import.csv',
					pipelineId,
				},
			);

			expect(refreshPipelineListOnJobEvent(event)).toStrictEqual([]);
		},
	);
});
