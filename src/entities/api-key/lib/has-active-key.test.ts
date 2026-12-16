import { describe, expect, it } from 'vitest';

import type { ApiKey } from '../model/api-key';
import { hasActiveKey, isApiKeyActive } from './has-active-key';

function key(overrides: Partial<ApiKey> = {}): ApiKey {
	return {
		id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
		name: 'Shop sync',
		prefix: 'relay_AbC123',
		scopes: ['read', 'write'],
		createdAt: '2026-12-01T10:00:00.000Z',
		lastUsedAt: null,
		revokedAt: null,
		disabledAt: null,
		...overrides,
	};
}

const REVOKED = key({
	id: '16fd2706-8baf-433b-82eb-8c7fada847da',
	revokedAt: '2026-12-02T09:30:00.000Z',
});

describe('hasActiveKey — KEYS-04', () => {
	it('WHEN the account has no keys THEN none is active, so "New key" is enabled', () => {
		expect(hasActiveKey([])).toBe(false);
	});

	it('WHEN every key is revoked THEN none is active', () => {
		expect(
			hasActiveKey([REVOKED, key({ revokedAt: '2026-11-30T08:00:00.000Z' })]),
		).toBe(false);
	});

	it('WHEN one key is unrevoked THEN the account has an active key, so "New key" is disabled', () => {
		expect(hasActiveKey([key()])).toBe(true);
	});

	it('WHEN an unrevoked key sits among revoked ones THEN it is found, wherever it is', () => {
		expect(hasActiveKey([REVOKED, key()])).toBe(true);
		expect(hasActiveKey([key(), REVOKED])).toBe(true);
	});
});

describe('isApiKeyActive', () => {
	it('WHEN revokedAt is null THEN the key works', () => {
		expect(isApiKeyActive(key())).toBe(true);
	});

	it('WHEN revokedAt is set THEN the key is revoked for good', () => {
		expect(isApiKeyActive(REVOKED)).toBe(false);
	});
});
