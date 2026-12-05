import type { ApiSuccessResponse } from '@/shared/types';

import type { ApiKey } from './api-key';

/** `POST /api-keys/:id/revoke` takes the key's id and no body. */
export type RevokeApiKeyArgs = {
	id: string;
};

/**
 * `200` with the key as it now stands, revoked. Revoking twice is safe: a key
 * already revoked keeps its first `revokedAt`
 * (`relay-api/src/api-keys/api-keys.service.ts:160-190`). `404
 * API_KEY_NOT_FOUND` for a key that isn't the account's.
 */
export type RevokeApiKeyResponse = ApiSuccessResponse<ApiKey>;
