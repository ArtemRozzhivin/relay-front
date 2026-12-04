import type { ApiSuccessResponse } from '@/shared/types';

import type { Job } from './job';

/**
 * `POST /jobs/:id/cancel` (no body) answers `202` with the job as it now
 * stands: `CANCELLED`; `RUNNING` with `cancelRequested` (it stops at its next
 * safe point, if its type has one); or `QUEUED` with `cancelRequested` when its
 * effect already happened (it ends `SUCCEEDED`) (`docs/relay/api.md` §3).
 */
export type CancelJobResponse = ApiSuccessResponse<Job>;
