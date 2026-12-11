import type { ApiSuccessResponse } from '@/shared/types';

import type {
	AiEnrichPayload,
	ImageProcessPayload,
	ImportCsvPayload,
	Job,
} from './job';

export type SubmitJobRequest = {
	maxAttempts?: number;
} & (
	| {
			type: 'MOCK';
			payload: { durationMs?: number; failureRate?: number; steps?: number };
	  }
	| {
			type: 'CHARGE';
			payload: { amountCents: number; reference: string; delayMs?: number };
	  }
	| { type: 'import.csv'; payload: ImportCsvPayload }
	| {
			type: 'image.process';
			payload: ImageProcessPayload;
	  }
	| {
			type: 'ai.enrich';
			payload: AiEnrichPayload;
	  }
);

export type SubmitJobArgs = SubmitJobRequest & { idempotencyKey: string };

export type SubmittedJob = Job & { replayed: boolean };

export type SubmitJobResponse = ApiSuccessResponse<SubmittedJob>;
