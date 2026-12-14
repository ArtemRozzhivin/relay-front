import type { ApiKeyStatus } from '../model/api-key';

export const API_KEY_STATUS_LABELS: Record<ApiKeyStatus, string> = {
	active: 'Active',
	revoked: 'Revoked',
};
