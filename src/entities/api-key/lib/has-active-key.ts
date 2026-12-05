import type { ApiKey } from '../model/api-key';

/** Whether a key still works: not revoked. */
export function isApiKeyActive(key: Pick<ApiKey, 'revokedAt'>): boolean {
	return key.revokedAt === null;
}

/**
 * Whether the account holds an unrevoked key. It may hold one at a time
 * (`relay-api/src/api-keys/api-keys.service.ts:73-79`), so "New key" is
 * disabled while this is true, with "Revoke your current key to create a new
 * one." (KEYS-04; `docs/relay/domain.md` §6).
 *
 * @param keys - The account's keys as `GET /api-keys` lists them, revoked ones
 *   included.
 */
export function hasActiveKey(
	keys: readonly Pick<ApiKey, 'revokedAt'>[],
): boolean {
	return keys.some(isApiKeyActive);
}
