import type { ApiKey } from '../model/api-key';

export function isApiKeyActive(key: Pick<ApiKey, 'revokedAt'>): boolean {
	return key.revokedAt === null;
}

export function hasActiveKey(
	keys: readonly Pick<ApiKey, 'revokedAt'>[],
): boolean {
	return keys.some(isApiKeyActive);
}
