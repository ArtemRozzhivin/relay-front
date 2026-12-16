export const API_KEY_SCOPES = ['read', 'write'] as const;

export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

export const API_KEY_STATUSES = ['active', 'off', 'revoked'] as const;

export type ApiKeyStatus = (typeof API_KEY_STATUSES)[number];

// The API's `status` filter: its 'active' means unrevoked, so it includes keys that are off.
export const API_KEY_STATUS_FILTERS = ['active', 'revoked'] as const;

export type ApiKeyStatusFilter = (typeof API_KEY_STATUS_FILTERS)[number];

export type ApiKey = {
	id: string;
	name: string;
	prefix: string;
	scopes: ApiKeyScope[];
	createdAt: string;
	lastUsedAt: string | null;
	revokedAt: string | null;
	disabledAt: string | null;
};
