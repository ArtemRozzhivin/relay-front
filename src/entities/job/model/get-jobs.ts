import type { ApiSuccessResponse, Page } from '@/shared/types';

import type { Job } from './job';
import type { JobStatus } from './job-status';
import type { JobType } from './job-type';

/**
 * `GET /jobs` filters: one status and one type at most. There is no filter by
 * pipeline, by date or by several statuses (`docs/relay/api.md` §3).
 */
export type GetJobsFilters = {
	status?: JobStatus;
	type?: JobType;
};

/**
 * The query string. Send only defined values: an empty one is a `400`. Drop
 * the cursor whenever a filter changes: a cursor from other filters is
 * accepted and pages on from its position (AD4).
 */
export type GetJobsParams = GetJobsFilters & {
	/** 1–100, default 20. */
	limit?: number;
	/** The previous page's `nextCursor`. */
	cursor?: string;
};

/** The account's jobs, newest first, one page. */
export type GetJobsResponse = ApiSuccessResponse<Page<Job>>;
