import type { ApiSuccessResponse, Page } from '@/shared/types';

import type { ApiKey, ApiKeyStatus } from './api-key';

export type ApiKeyOwner = {
	id: string;
	email: string;
};

export type AdminApiKey = ApiKey & { owner: ApiKeyOwner };

export type GetAdminApiKeysFilters = {
	email?: string;
	status?: ApiKeyStatus;
};

export type GetAdminApiKeysParams = GetAdminApiKeysFilters & {
	limit?: number;
	cursor?: string;
};

export type GetAdminApiKeysResponse = ApiSuccessResponse<Page<AdminApiKey>>;
