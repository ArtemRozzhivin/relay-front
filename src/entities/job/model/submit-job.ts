import type { ApiSuccessResponse } from '@/shared/types';

import type {
	AiEnrichPayload,
	ImageProcessPayload,
	ImportCsvPayload,
	Job,
} from './job';
import type { JobType } from './job-type';

/** Every type but `pipeline.finalize`, which only a pipeline writes. */
export type SubmittableJobType = Exclude<JobType, 'pipeline.finalize'>;

/**
 * The `POST /jobs` body (`docs/relay/api.md` §3; `relay-api/src/jobs/jobs.schema.ts:62-98`).
 * Strict: an unknown key is a `400`. `payload` is required, even `{}` for `MOCK`.
 */
export type SubmitJobRequest = {
	/** 1–20, default 5. */
	maxAttempts?: number;
} & (
	| {
			type: 'MOCK';
			/** `durationMs` 0–60000 (default 10), `failureRate` 0–1 (0), `steps` 1–100 (1). */
			payload: { durationMs?: number; failureRate?: number; steps?: number };
	  }
	| {
			type: 'CHARGE';
			/** `amountCents` an integer > 0, `reference` 1–200 characters, `delayMs` 0–60000 (0). */
			payload: { amountCents: number; reference: string; delayMs?: number };
	  }
	| { type: 'import.csv'; payload: ImportCsvPayload }
	| {
			type: 'image.process';
			/** 1–50 skus, each 1–100 characters. */
			payload: ImageProcessPayload;
	  }
	| {
			type: 'ai.enrich';
			/** 1–20 skus, each 1–100 characters. */
			payload: AiEnrichPayload;
	  }
);

/**
 * The body plus its `Idempotency-Key` header: one UUID per user intent, reused
 * when that same submit is retried (`docs/relay/api.md` §1).
 */
export type SubmitJobArgs = SubmitJobRequest & { idempotencyKey: string };

/** `replayed: true`: an earlier request with this key made the job. Success either way. */
export type SubmittedJob = Job & { replayed: boolean };

/** `202`, for a first submit and a replay alike. */
export type SubmitJobResponse = ApiSuccessResponse<SubmittedJob>;
