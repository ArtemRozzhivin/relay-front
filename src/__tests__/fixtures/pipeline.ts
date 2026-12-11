import type {
	FinalPipelineStatus,
	Pipeline,
	PipelineJobCounts,
	PipelineStatus,
	PipelineSummary,
	StartedPipeline,
} from '@/entities/pipeline';

import { fakeUuid, FIXTURE_TIMES, FIXTURE_USER_ID } from './ids';

const JOB_COUNTS: { [S in PipelineStatus]: PipelineJobCounts } = {
	RUNNING: {
		'import.csv': { SUCCEEDED: 1 },
		'ai.enrich': { SUCCEEDED: 2, RUNNING: 1, QUEUED: 3 },
		'image.process': { RUNNING: 1, QUEUED: 2 },
	},
	COMPLETED: {
		'import.csv': { SUCCEEDED: 1 },
		'ai.enrich': { SUCCEEDED: 6 },
		'image.process': { SUCCEEDED: 3 },
		'pipeline.finalize': { SUCCEEDED: 1 },
	},
	COMPLETED_WITH_ERRORS: {
		'import.csv': { SUCCEEDED: 1 },
		'ai.enrich': { SUCCEEDED: 5, DEAD_LETTERED: 1 },
		'image.process': { SUCCEEDED: 2, CANCELLED: 1 },
		'pipeline.finalize': { SUCCEEDED: 1 },
	},
	FAILED: {
		'import.csv': { DEAD_LETTERED: 1 },
		'pipeline.finalize': { SUCCEEDED: 1 },
	},
};

const SUMMARIES: { [S in FinalPipelineStatus]: PipelineSummary } = {
	COMPLETED: {
		import: { rows: 120, imported: 118, invalid: 2 },
		enrich: { batches: 6, failedBatches: 0, enriched: 118, failed: 0 },
		images: { batches: 3, failedBatches: 0, processed: 118, failed: 0 },
	},
	COMPLETED_WITH_ERRORS: {
		import: { rows: 120, imported: 118, invalid: 2 },
		enrich: { batches: 6, failedBatches: 1, enriched: 98, failed: 1 },
		images: { batches: 3, failedBatches: 1, processed: 79, failed: 2 },
	},
	FAILED: {
		import: null,
		enrich: { batches: 0, failedBatches: 0, enriched: 0, failed: 0 },
		images: { batches: 0, failedBatches: 0, processed: 0, failed: 0 },
	},
};

export function pipelineSummary(
	status: FinalPipelineStatus = 'COMPLETED',
): PipelineSummary {
	return structuredClone(SUMMARIES[status]);
}

export function pipeline(fixture: Partial<Pipeline> = {}): Pipeline {
	const status = fixture.status ?? 'RUNNING';
	const final = status !== 'RUNNING';

	return {
		id: fakeUuid(),
		userId: FIXTURE_USER_ID,
		idempotencyKey: fakeUuid(),
		correlationId: fakeUuid(),
		status,
		importJobId: fakeUuid(),
		jobs: structuredClone(JOB_COUNTS[status]),
		summary: status === 'RUNNING' ? null : pipelineSummary(status),
		createdAt: FIXTURE_TIMES.created,
		finishedAt: final ? FIXTURE_TIMES.finished : null,
		...fixture,
	};
}

export function startedPipeline(
	fixture: Partial<StartedPipeline> = {},
): StartedPipeline {
	return {
		...pipeline({ jobs: { 'import.csv': { QUEUED: 1 } } }),
		replayed: false,
		...fixture,
	};
}
