import type { ApiSuccessResponse } from '@/shared/types';

import type { ApiKey } from './api-key';

export type RevokeApiKeyArgs = {
	id: string;
};

export type RevokeApiKeyResponse = ApiSuccessResponse<ApiKey>;
