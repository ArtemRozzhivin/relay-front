import { describe, expect, it } from 'vitest';

import { apiKey } from '@/__tests__/fixtures';

import {
	apiKeyStatus,
	countActiveKeys,
	isApiKeyActive,
	isApiKeyRevoked,
} from './api-key-status';

const ACTIVE = apiKey();
const OFF = apiKey({ disabledAt: '2026-12-10T09:00:00.000Z' });
const REVOKED = apiKey({ revokedAt: '2026-12-02T09:30:00.000Z' });
const REVOKED_WHILE_OFF = apiKey({
	disabledAt: '2026-12-10T09:00:00.000Z',
	revokedAt: '2026-12-11T09:30:00.000Z',
});

describe('apiKeyStatus', () => {
	it('WHEN neither revokedAt nor disabledAt is set THEN the key is active', () => {
		expect(apiKeyStatus(ACTIVE)).toBe('active');
	});

	it('WHEN only disabledAt is set THEN the key is off on the plan', () => {
		expect(apiKeyStatus(OFF)).toBe('off');
	});

	it('WHEN revokedAt is set THEN the key is revoked, even one a downgrade had switched off', () => {
		expect(apiKeyStatus(REVOKED)).toBe('revoked');
		expect(apiKeyStatus(REVOKED_WHILE_OFF)).toBe('revoked');
	});
});

describe('isApiKeyActive and isApiKeyRevoked', () => {
	it('WHEN a key is off THEN it is neither active nor revoked, so it still offers Revoke', () => {
		expect(isApiKeyActive(OFF)).toBe(false);
		expect(isApiKeyRevoked(OFF)).toBe(false);
	});

	it('WHEN a key is active THEN it is not revoked', () => {
		expect(isApiKeyActive(ACTIVE)).toBe(true);
		expect(isApiKeyRevoked(ACTIVE)).toBe(false);
	});

	it('WHEN a key is revoked THEN it is not active', () => {
		expect(isApiKeyActive(REVOKED)).toBe(false);
		expect(isApiKeyRevoked(REVOKED)).toBe(true);
	});
});

describe('countActiveKeys', () => {
	it('WHEN the account has no keys THEN none is active', () => {
		expect(countActiveKeys([])).toBe(0);
	});

	it('WHEN keys are active, off and revoked THEN only the active ones count, as the plan counts them', () => {
		expect(
			countActiveKeys([ACTIVE, OFF, REVOKED, apiKey(), REVOKED_WHILE_OFF]),
		).toBe(2);
	});
});
