import type { ApiSuccessResponse } from '@/shared/types';

import type { Pipeline } from './pipeline';

/** The `POST /pipelines` body: the key `POST /uploads` gave, and nothing else. */
export type StartPipelineRequest = {
	key: string;
};

/**
 * The body plus its `Idempotency-Key` header: one UUID per Start click, reused
 * when that same request is retried (`docs/relay/api.md` §1).
 */
export type StartPipelineArgs = StartPipelineRequest & {
	idempotencyKey: string;
};

/** `replayed: true`: an earlier request with this key started it. Success either way. */
export type StartedPipeline = Pipeline & { replayed: boolean };

/** `202`, its import queued (`relay-api/src/jobs/api/pipelines.controller.ts:47-62`). */
export type StartPipelineResponse = ApiSuccessResponse<StartedPipeline>;
