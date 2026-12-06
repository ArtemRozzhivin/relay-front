import type { ApiSuccessResponse, Page } from '@/shared/types';

import type { DeadLetterFilter } from './dead-letter-filter';
import type { Job } from './job';

export type GetDeadLettersParams = DeadLetterFilter & {
	limit?: number;
	cursor?: string;
};

export type GetDeadLettersResponse = ApiSuccessResponse<Page<Job>>;
