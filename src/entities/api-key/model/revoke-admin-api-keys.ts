import type { ApiSuccessResponse } from '@/shared/types';

export type RevokeAdminApiKeysRequest = {
	// Left out, it revokes every account's keys.
	email?: string;
	dryRun?: boolean;
};

export type RevokeAdminApiKeysResult = {
	matched: number;
	revoked: number;
};

export type RevokeAdminApiKeysResponse =
	ApiSuccessResponse<RevokeAdminApiKeysResult>;
