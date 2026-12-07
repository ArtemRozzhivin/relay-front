import { describe, expect, it } from 'vitest';

import type { Job } from '@/entities/job';

import { job } from '@/__tests__/fixtures';

import { isPipelineBatch } from './is-pipeline-batch';

const PIPELINE_ID = '7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f';

describe('isPipelineBatch', () => {
	it.each<[string, Job, boolean]>([
		[
			'an AI batch of a pipeline',
			job({ type: 'ai.enrich', pipelineId: PIPELINE_ID }),
			true,
		],
		[
			'an image batch of a pipeline',
			job({ type: 'image.process', pipelineId: PIPELINE_ID }),
			true,
		],
		[
			'an AI job outside a pipeline',
			job({ type: 'ai.enrich', pipelineId: null }),
			false,
		],
		[
			'the import of a pipeline',
			job({ type: 'import.csv', pipelineId: PIPELINE_ID }),
			false,
		],
		[
			'the summary step of a pipeline',
			job({ type: 'pipeline.finalize', pipelineId: PIPELINE_ID }),
			false,
		],
	])(
		'WHEN the job is %s THEN isPipelineBatch is %s',
		(_name, subject, batch) => {
			expect(isPipelineBatch(subject)).toBe(batch);
		},
	);
});
