export const API_KEY_SCOPES = ['read', 'write'] as const;

export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

export const API_KEY_STATUSES = ['active', 'revoked'] as const;

export type ApiKeyStatus = (typeof API_KEY_STATUSES)[number];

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
