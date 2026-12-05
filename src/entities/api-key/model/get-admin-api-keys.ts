import type { ApiSuccessResponse, Page } from '@/shared/types';

import type { ApiKey } from './api-key';

/** Which keys the operator's list holds: unrevoked, or revoked. */
export type AdminApiKeyStatus = 'active' | 'revoked';

/** Whose key it is. */
export type ApiKeyOwner = {
	id: string;
	email: string;
};

/** A key of any account, with its owner (`relay-api/src/api-keys/api-keys.service.ts:213-219`). */
export type AdminApiKey = ApiKey & { owner: ApiKeyOwner };

/**
 * `GET /admin/api-keys` filters (`relay-api/src/api-keys/api-keys.schema.ts:32-50`).
 * Leave out what you don't filter on: an empty value is a `400`.
 */
export type GetAdminApiKeysFilters = {
	/** A whole, valid address, matched exactly: not a search. */
	email?: string;
	status?: AdminApiKeyStatus;
};

/** The query string. Drop the cursor whenever a filter changes (AD4). */
export type GetAdminApiKeysParams = GetAdminApiKeysFilters & {
	/** 1–100, default 20. */
	limit?: number;
	/** The previous page's `nextCursor`. */
	cursor?: string;
};

/**
 * Every account's keys, newest first, one page. `ADMIN` only: anyone else
 * gets `403 FORBIDDEN` (`docs/relay/api.md` §8;
 * `relay-api/src/api-keys/admin-api-keys.controller.ts:19-28`). Not in the
 * OpenAPI document, so these types are the only description.
 */
export type GetAdminApiKeysResponse = ApiSuccessResponse<Page<AdminApiKey>>;
