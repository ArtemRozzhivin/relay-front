import type { ApiSuccessResponse } from '@/shared/types';

import type { Pipeline } from './pipeline';

/** `GET /pipelines/:id`. `404 PIPELINE_NOT_FOUND`, also for another account's. */
export type GetPipelineResponse = ApiSuccessResponse<Pipeline>;
