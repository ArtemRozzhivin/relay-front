import type { ApiSuccessResponse } from '@/shared/types';

/**
 * The `POST /admin/api-keys/revoke` body (`relay-api/src/api-keys/api-keys.schema.ts:21-28`).
 * **Without `email` it revokes every account's keys**: confirm that with a
 * typed phrase (ADMIN-04).
 */
export type RevokeAdminApiKeysRequest = {
	/** One account's keys, matched exactly; leave out for every account's. */
	email?: string;
	/** Count the keys that would be revoked and revoke none. `false` by default. */
	dryRun?: boolean;
};

/**
 * How many unrevoked keys matched, and how many this call revoked: `0` on a
 * dry run (`relay-api/src/api-keys/api-keys.service.ts:225-257`).
 */
export type RevokeAdminApiKeysResult = {
	matched: number;
	revoked: number;
};

/** `200`. `ADMIN` only; 10 a minute (`docs/relay/api.md` §8). */
export type RevokeAdminApiKeysResponse =
	ApiSuccessResponse<RevokeAdminApiKeysResult>;
