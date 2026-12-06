import type { ApiSuccessResponse } from '@/shared/types';

import type { Pipeline } from './pipeline';

export type StartPipelineRequest = {
	key: string;
};

export type StartPipelineArgs = StartPipelineRequest & {
	idempotencyKey: string;
};

export type StartedPipeline = Pipeline & { replayed: boolean };

export type StartPipelineResponse = ApiSuccessResponse<StartedPipeline>;
