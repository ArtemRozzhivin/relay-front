import type {
	PipelineStatus,
	PipelineSummary,
} from '@/entities/pipeline/@x/job';

import type { JobErrorCode } from './job-error-code';
import type { JobStatus } from './job-status';
import type { JobType } from './job-type';

/**
 * A job's latest error: no history is kept. Decide by `status`, never by
 * whether `error` is set: a `CANCELLED` job may still carry an old
 * `ATTEMPT_FAILED` (`docs/relay/domain.md:83-84`). `message` is written for the
 * job's owner and safe to show.
 */
export type JobError = {
	code: JobErrorCode;
	message: string;
	/** Which attempt failed. Absent on `DELIVERY_ABANDONED`. */
	attempt?: number;
	/** A handler's own name for a terminal failure: today only `IMPORT_MOSTLY_INVALID`. */
	reason?: string;
};

/**
 * How far a run got; `null` on the job before the first report. `total` is
 * absent for `import.csv`: the file is read as a stream
 * (`relay-api/src/jobs/handlers/import-csv/import-csv.handler.ts:164`).
 */
export type JobProgress = {
	processed: number;
	total?: number;
	message?: string;
};

/**
 * What the job's language-model requests used, over every attempt and re-drive:
 * never reset. An estimate at list price (`relay-api/src/jobs/api/jobs.controller.ts:58-67`).
 */
export type JobModelUsage = {
	tokensIn: number;
	tokensOut: number;
	estimatedCostUsd: number;
};

// Payloads as stored: the API fills in the submit defaults
// (`relay-api/src/jobs/jobs.schema.ts:14-58, 105`).
export type MockPayload = {
	durationMs: number;
	failureRate: number;
	steps: number;
};

export type ChargePayload = {
	amountCents: number;
	reference: string;
	delayMs: number;
};

export type ImportCsvPayload = {
	/** The key `POST /uploads` gave. */
	key: string;
};

export type ImageProcessPayload = {
	skus: string[];
};

export type AiEnrichPayload = {
	skus: string[];
};

export type PipelineFinalizePayload = {
	pipelineId: string;
};

export type JobPayloadByType = {
	MOCK: MockPayload;
	CHARGE: ChargePayload;
	'import.csv': ImportCsvPayload;
	'image.process': ImageProcessPayload;
	'ai.enrich': AiEnrichPayload;
	'pipeline.finalize': PipelineFinalizePayload;
};

// Results, set only on SUCCEEDED, with every field of `docs/relay/api.md` §3
// (DC13), as each handler returns them.

/** `relay-api/src/jobs/handlers/mock/mock.handler.ts:56` */
export type MockResult = {
	sleptMs: number;
};

/** `relay-api/src/jobs/handlers/charge/charge.handler.ts:44-56` */
export type ChargeResult = {
	/** In cents, as `amountCents`. */
	charged: number;
	reference: string;
	/** A crashed worker's retry found the payment already made: the exactly-once proof. */
	deduplicated?: true;
};

/** A bad row. `line` counts the header as line 1, as a spreadsheet does. */
export type InvalidRowSample = {
	line: number;
	reason: string;
};

/** `relay-api/src/jobs/handlers/import-csv/import-csv.handler.ts:258` */
export type ImportCsvResult = {
	rows: number;
	imported: number;
	invalid: number;
	/** The first bad rows, at most 10. */
	invalidSamples: InvalidRowSample[];
};

/** `relay-api/src/jobs/handlers/image-process/image-process.handler.ts:165-182` */
export type ImageProcessResult = {
	requested: number;
	processed: number;
	failed: number;
	/** Products whose image link an import changed while the batch worked on them. */
	superseded: number;
	alreadyReady: number;
	withoutImage: number;
	/** Requested skus the account doesn't hold. */
	notFound: string[];
};

/** `relay-api/src/jobs/handlers/ai-enrich/ai-enrich.handler.ts:120-133` */
export type AiEnrichResult = {
	requested: number;
	enriched: number;
	failed: number;
	/** Products whose name or description an import changed while the batch worked on them. */
	superseded: number;
	alreadyReady: number;
	/** Requested skus the account doesn't hold. */
	notFound: string[];
};

/** `relay-api/src/jobs/handlers/pipeline-finalize/pipeline-finalize.handler.ts:62-65` */
export type PipelineFinalizeResult = {
	pipelineId: string;
	status: PipelineStatus;
	summary: PipelineSummary;
};

export type JobResultByType = {
	MOCK: MockResult;
	CHARGE: ChargeResult;
	'import.csv': ImportCsvResult;
	'image.process': ImageProcessResult;
	'ai.enrich': AiEnrichResult;
	'pipeline.finalize': PipelineFinalizeResult;
};

export type JobPayload = JobPayloadByType[JobType];
export type JobResult = JobResultByType[JobType];

/** Every field but the three that depend on `type`. */
type JobFields = {
	id: string;
	userId: string;
	status: JobStatus;
	/** Every start counts, so it can exceed `maxAttempts`: clamp when showing "n of m". */
	attempts: number;
	maxAttempts: number;
	/**
	 * The submitter's key; a pipeline's own jobs carry
	 * `pipeline:<pipelineId>:import` | `:enrich:<n>` | `:images:<n>` | `:finalize`.
	 */
	idempotencyKey: string;
	error: JobError | null;
	progress: JobProgress | null;
	cancelRequested: boolean;
	/** Its one irreversible effect happened (a `CHARGE`): only its handler may finish it, never a cancel. */
	effectCommitted: boolean;
	/** The `requestId` of the request that made it: the worker's log is keyed by it. */
	correlationId: string;
	pipelineId: string | null;
	modelUsage: JobModelUsage;
	createdAt: string;
	updatedAt: string;
	/** The latest start, not the first. */
	startedAt: string | null;
	/** Set exactly when the status is final. */
	finishedAt: string | null;
};

/** A job of one type, its `payload` and `result` narrowed to that type. */
export type JobOfType<TType extends JobType> = TType extends JobType
	? JobFields & {
			type: TType;
			/** As submitted, defaults filled in. */
			payload: JobPayloadByType[TType];
			/** Set only when `SUCCEEDED`. */
			result: JobResultByType[TType] | null;
		}
	: never;

/**
 * A job, as `GET /jobs/:id` and every list answer it (`docs/relay/api.md` §3;
 * `relay-api/src/jobs/jobs.responses.ts:8-52`). A union on `type`: narrow it
 * (`job.type === 'import.csv'`) to read `payload` and `result`. Ids are UUID
 * strings; timestamps ISO-8601 in UTC.
 */
export type Job = JobOfType<JobType>;
