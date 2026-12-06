// Pipeline fixtures, shaped like `GET /pipelines/:id` and `POST /pipelines`
// in the API's OpenAPI document captured at F0.6 (no live pipeline was
// captured). Types only, so this file loads no app code.
import type {
	Pipeline,
	PipelineJobCounts,
	PipelineStatus,
	PipelineSummary,
	StartedPipeline,
} from '@/entities/pipeline';

import { fakeUuid, FIXTURE_TIMES, FIXTURE_USER_ID } from './ids';

// Counts by type and status, as `GET /pipelines/:id` counts them live. A
// RUNNING pipeline's import has fanned out; FAILED's never did, so it has no
// batch keys at all.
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

const SUMMARIES: { [S in PipelineStatus]: PipelineSummary | null } = {
	RUNNING: null,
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
	// The import didn't succeed: no import counts, nothing enriched or imaged.
	FAILED: {
		import: null,
		enrich: { batches: 0, failedBatches: 0, enriched: 0, failed: 0 },
		images: { batches: 0, failedBatches: 0, processed: 0, failed: 0 },
	},
};

/**
 * A pipeline's summary as its `pipeline.finalize` job writes it.
 *
 * @param status - A final status; `RUNNING` has none and returns `null`.
 */
export function pipelineSummary(
	status: PipelineStatus = 'COMPLETED',
): PipelineSummary | null {
	return structuredClone(SUMMARIES[status]);
}

/**
 * A pipeline as `GET /pipelines/:id` answers it. `status` defaults to
 * `RUNNING`; `jobs` counts, `summary` and `finishedAt` follow it (a summary
 * and `finishedAt` exactly when final). Fresh UUIDs for `id`, `importJobId`
 * and `correlationId`; a UUID idempotency key, as one Start click sends.
 *
 * @param fixture - Any field to set; set fields win.
 */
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
		summary: pipelineSummary(status),
		createdAt: FIXTURE_TIMES.created,
		finishedAt: final ? FIXTURE_TIMES.finished : null,
		...fixture,
	};
}

/**
 * `POST /pipelines`'s answer: a `RUNNING` pipeline whose import is queued
 * (no batch counts yet) and `replayed`.
 *
 * @param fixture - Any field to set; `replayed` defaults to `false`.
 */
export function startedPipeline(
	fixture: Partial<StartedPipeline> = {},
): StartedPipeline {
	return {
		...pipeline({ jobs: { 'import.csv': { QUEUED: 1 } } }),
		replayed: false,
		...fixture,
	};
}
