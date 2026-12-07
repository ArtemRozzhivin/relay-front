import type { ApiSuccessResponse, Page } from '@/shared/types';

import type { Job } from './job';
import type { JobStatus } from './job-status';
import type { JobType } from './job-type';

export type GetJobsFilters = {
	status?: JobStatus;
	type?: JobType;
};

export type GetJobsParams = GetJobsFilters & {
	limit?: number;
	cursor?: string;
};

export type GetJobsResponse = ApiSuccessResponse<Page<Job>>;
