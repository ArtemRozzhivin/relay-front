import type { ApiSuccessResponse } from '@/shared/types';

import type { ApiKey, ApiKeyScope } from './api-key';

/**
 * The `POST /api-keys` body (`relay-api/src/api-keys/api-keys.schema.ts:6-15`):
 * strict, so nothing else.
 */
export type CreateApiKeyRequest = {
	/** Trimmed by the API; 1–100 characters after that. */
	name: string;
	/** At least one; a scope named twice is kept once. */
	scopes: ApiKeyScope[];
};

/**
 * The new key and, in `key`, its secret: `relay_` and 43 more characters,
 * **in this answer and nowhere else** (`relay-api/src/api-keys/api-keys.responses.ts:17-23`).
 * Never store it, log it or put it in a toast; clear the mutation's result
 * when the dialog that shows it closes (KEYS-03).
 */
export type CreatedApiKey = ApiKey & { key: string };

/**
 * `201`. Fails with `429 TOO_MANY_API_KEYS` while an unrevoked key exists (no
 * `Retry-After`), `403 API_KEYS_DISABLED` while the operator has keys turned
 * off, and the rate limit of 10 an hour (`docs/relay/api.md` §7).
 */
export type CreateApiKeyResponse = ApiSuccessResponse<CreatedApiKey>;
