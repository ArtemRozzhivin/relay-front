import type { ApiSuccessResponse } from '@/shared/types';

import type { UploadSlip } from './upload';

/**
 * `POST /uploads`, no body, answers `200` (`relay-api/src/uploads/uploads.controller.ts:19-33`).
 * Every slip counts against the cap, used or not: `429 TOO_MANY_UPLOADS` at
 * 20 in a rolling 24 hours (no `Retry-After`), and the rate limit of 10 a
 * minute (`docs/relay/api.md` §5).
 */
export type CreateUploadSlipResponse = ApiSuccessResponse<UploadSlip>;
