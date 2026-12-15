import type { AdminApiKey, ApiKey, CreatedApiKey } from '@/entities/api-key';

import { fakeUuid, FIXTURE_EMAIL, FIXTURE_TIMES, FIXTURE_USER_ID } from './ids';

export function apiKey(fixture: Partial<ApiKey> = {}): ApiKey {
	return {
		id: fakeUuid(),
		name: 'Shop sync',
		prefix: 'relay_Te5tK3',
		scopes: ['read', 'write'],
		createdAt: FIXTURE_TIMES.created,
		lastUsedAt: null,
		revokedAt: null,
		disabledAt: null,
		...fixture,
	};
}

export function createdApiKey(
	fixture: Partial<CreatedApiKey> = {},
): CreatedApiKey {
	const base = apiKey(fixture);
	return {
		...base,
		key: `${base.prefix}${'x'.repeat(37)}`,
		...fixture,
	};
}

export function adminApiKey(fixture: Partial<AdminApiKey> = {}): AdminApiKey {
	return {
		...apiKey(),
		owner: { id: FIXTURE_USER_ID, email: FIXTURE_EMAIL },
		...fixture,
	};
}
