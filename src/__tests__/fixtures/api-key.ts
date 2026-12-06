// API key fixtures, shaped like `GET /api-keys` and `POST /api-keys` in the
// API's OpenAPI document captured at F0.6 (the captured list was empty).
// Types only, so this file loads no app code.
import type { AdminApiKey, ApiKey, CreatedApiKey } from '@/entities/api-key';

import { fakeUuid, FIXTURE_EMAIL, FIXTURE_TIMES, FIXTURE_USER_ID } from './ids';

/**
 * A key as its owner's list shows it: working (`revokedAt: null`), never
 * used, both scopes, a 12-character `relay_…` prefix. Never the secret.
 *
 * @param fixture - Any field to set, e.g. `{ revokedAt: '…' }` for a revoked
 *   key; set fields win.
 */
export function apiKey(fixture: Partial<ApiKey> = {}): ApiKey {
	return {
		id: fakeUuid(),
		name: 'Shop sync',
		prefix: 'relay_Te5tK3',
		scopes: ['read', 'write'],
		createdAt: FIXTURE_TIMES.created,
		lastUsedAt: null,
		revokedAt: null,
		...fixture,
	};
}

/**
 * `POST /api-keys`'s answer: the new key and, in `key`, its secret
 * (`relay_` and 43 characters, starting with the prefix). Made up.
 *
 * @param fixture - Any field to set; set fields win.
 */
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

/**
 * A key in the operator's list (`GET /admin/api-keys`), with its owner.
 *
 * @param fixture - Any field to set; set fields win.
 */
export function adminApiKey(fixture: Partial<AdminApiKey> = {}): AdminApiKey {
	return {
		...apiKey(),
		owner: { id: FIXTURE_USER_ID, email: FIXTURE_EMAIL },
		...fixture,
	};
}
