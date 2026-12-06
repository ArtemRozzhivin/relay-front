import type {
	PipelineStatus,
	PipelineSummary,
} from '@/entities/pipeline/@x/job';

import type { JobErrorCode } from './job-error-code';
import type { JobStatus } from './job-status';
import type { JobType } from './job-type';

export type JobError = {
	code: JobErrorCode;
	message: string;
	attempt?: number;
	reason?: string;
};

export type JobProgress = {
	processed: number;
	total?: number;
	message?: string;
};

export type JobModelUsage = {
	tokensIn: number;
	tokensOut: number;
	estimatedCostUsd: number;
};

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

export type MockResult = {
	sleptMs: number;
};

export type ChargeResult = {
	charged: number;
	reference: string;
	deduplicated?: true;
};

export type InvalidRowSample = {
	line: number;
	reason: string;
};

export type ImportCsvResult = {
	rows: number;
	imported: number;
	invalid: number;
	invalidSamples: InvalidRowSample[];
};

export type ImageProcessResult = {
	requested: number;
	processed: number;
	failed: number;
	superseded: number;
	alreadyReady: number;
	withoutImage: number;
	notFound: string[];
};

export type AiEnrichResult = {
	requested: number;
	enriched: number;
	failed: number;
	superseded: number;
	alreadyReady: number;
	notFound: string[];
};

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

type JobFields = {
	id: string;
	userId: string;
	status: JobStatus;
	attempts: number;
	maxAttempts: number;
	idempotencyKey: string;
	error: JobError | null;
	progress: JobProgress | null;
	cancelRequested: boolean;
	effectCommitted: boolean;
	correlationId: string;
	pipelineId: string | null;
	modelUsage: JobModelUsage;
	createdAt: string;
	updatedAt: string;
	startedAt: string | null;
	finishedAt: string | null;
};

export type JobOfType<TType extends JobType> = TType extends JobType
	? JobFields & {
			type: TType;
			payload: JobPayloadByType[TType];
			result: JobResultByType[TType] | null;
		}
	: never;

export type Job = JobOfType<JobType>;
