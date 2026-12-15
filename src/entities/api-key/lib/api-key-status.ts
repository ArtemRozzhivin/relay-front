import type { ApiKey, ApiKeyStatus } from '../model/api-key';

type StatusFields = Pick<ApiKey, 'revokedAt' | 'disabledAt'>;

export function apiKeyStatus(key: StatusFields): ApiKeyStatus {
	if (key.revokedAt !== null) return 'revoked';
	if (key.disabledAt !== null) return 'off';
	return 'active';
}

export function isApiKeyActive(key: StatusFields): boolean {
	return apiKeyStatus(key) === 'active';
}

export function isApiKeyRevoked(key: Pick<ApiKey, 'revokedAt'>): boolean {
	return key.revokedAt !== null;
}

export function countActiveKeys(keys: readonly StatusFields[]): number {
	return keys.filter(isApiKeyActive).length;
}
