import type { ApiKeyStatus } from '../model/api-key';

export const API_KEY_STATUS_LABELS: Record<ApiKeyStatus, string> = {
	active: 'Active',
	off: 'Off on your plan',
	revoked: 'Revoked',
};

export const API_KEY_OFF_UPGRADE_LABEL = 'upgrade to use it';
