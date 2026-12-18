import type { ApiSuccessResponse, Page } from '@/shared/types';

import type { Pipeline } from './pipeline';
import type { PipelineStatus } from './pipeline-status';

export type GetPipelinesFilters = {
	status?: PipelineStatus;
};

export type GetPipelinesArgs = GetPipelinesFilters & {
	limit?: number;
};

export type GetPipelinesResponse = ApiSuccessResponse<Page<Pipeline>>;
