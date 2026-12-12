import { describe, expect, it } from 'vitest';

import { isPipelineImport } from './is-pipeline-import';

const PIPELINE_ID = '3f1e2d4c-5b6a-4798-8a9b-0c1d2e3f4a5b';

describe('isPipelineImport', () => {
	it('WHEN an import belongs to a pipeline THEN true; an import alone or a batch THEN false (U13)', () => {
		expect(
			isPipelineImport({ type: 'import.csv', pipelineId: PIPELINE_ID }),
		).toBe(true);
		expect(isPipelineImport({ type: 'import.csv', pipelineId: null })).toBe(
			false,
		);
		expect(
			isPipelineImport({ type: 'ai.enrich', pipelineId: PIPELINE_ID }),
		).toBe(false);
	});
});
