import type { ApiSuccessResponse, Page } from '@/shared/types';

import type { ApiKey } from './api-key';

export type AdminApiKeyStatus = 'active' | 'revoked';

export type ApiKeyOwner = {
	id: string;
	email: string;
};

export type AdminApiKey = ApiKey & { owner: ApiKeyOwner };

export type GetAdminApiKeysFilters = {
	email?: string;
	status?: AdminApiKeyStatus;
};

export type GetAdminApiKeysParams = GetAdminApiKeysFilters & {
	limit?: number;
	cursor?: string;
};

export type GetAdminApiKeysResponse = ApiSuccessResponse<Page<AdminApiKey>>;
