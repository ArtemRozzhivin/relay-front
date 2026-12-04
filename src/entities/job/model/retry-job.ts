import type { ApiSuccessResponse } from '@/shared/types';

import type { Job } from './job';

/**
 * `POST /jobs/:id/retry`, no body. `from: 'start'` (Start over) throws away an
 * import's saved batches instead of resuming from them; any other value is a
 * `400` (`relay-api/src/jobs/jobs.schema.ts:231-233`).
 */
export type RetryJobArgs = {
	id: string;
	from?: 'start';
};

/**
 * `202`: the job `QUEUED` again with `attempts: 0`, `cancelRequested: false`,
 * and `error`, `result`, `progress`, `startedAt`, `finishedAt` cleared;
 * `modelUsage` kept (AD5).
 */
export type RetryJobResponse = ApiSuccessResponse<Job>;
