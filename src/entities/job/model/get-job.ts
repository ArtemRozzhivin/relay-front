import type { ApiSuccessResponse } from '@/shared/types';

import type { Job } from './job';

/**
 * `GET /jobs/:id`: the source of truth for one job, whatever a socket event
 * said. `404 JOB_NOT_FOUND` also for another account's job.
 */
export type GetJobResponse = ApiSuccessResponse<Job>;
