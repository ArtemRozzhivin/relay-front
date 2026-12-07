import type { ApiSuccessResponse } from '@/shared/types';

import type { Job } from './job';

export type RetryJobArgs = {
	id: string;
	from?: 'start';
};

export type RetryJobResponse = ApiSuccessResponse<Job>;
