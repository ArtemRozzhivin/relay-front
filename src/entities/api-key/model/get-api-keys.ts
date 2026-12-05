import type { ApiSuccessResponse } from '@/shared/types';

import type { ApiKey } from './api-key';

/**
 * `GET /api-keys`: a plain array, not a page; newest first, revoked keys
 * included (`docs/relay/api.md` §7; `relay-api/src/api-keys/api-keys.service.ts:152-158`).
 */
export type GetApiKeysResponse = ApiSuccessResponse<ApiKey[]>;
