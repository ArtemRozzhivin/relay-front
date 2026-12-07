import type { ApiSuccessResponse } from '@/shared/types';

import type { ApiKey, ApiKeyScope } from './api-key';

export type CreateApiKeyRequest = {
	name: string;
	scopes: ApiKeyScope[];
};

// `key` is the secret, in this answer only: never store, log or toast it.
export type CreatedApiKey = ApiKey & { key: string };

export type CreateApiKeyResponse = ApiSuccessResponse<CreatedApiKey>;
