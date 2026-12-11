import { describe, expect, it } from 'vitest';

import type { RelayError } from '@/shared/types';

import { isRevokeOutcomeUnknown } from './revoke-admin-api-keys-outcome';

const relayError = (
	kind: RelayError['kind'],
	status: number | null,
	code: string,
): RelayError => ({
	kind,
	status,
	code,
	message: '',
	details: [],
	requestId: null,
	retryAfterSeconds: null,
	receivedAt: null,
	isCap: false,
});

describe('isRevokeOutcomeUnknown', () => {
	it.each([
		['no answer', relayError('network', null, 'NETWORK_ERROR')],
		['an unreadable 502', relayError('unknown', 502, 'UNKNOWN_ERROR')],
		['an unreadable 200', relayError('unknown', 200, 'UNKNOWN_ERROR')],
		['a 500 envelope', relayError('api', 500, 'INTERNAL_ERROR')],
		['a 503 envelope', relayError('api', 503, 'SERVICE_UNAVAILABLE')],
	])('WHEN the revoke got %s THEN its outcome is unknown', (_, error) => {
		expect(isRevokeOutcomeUnknown(error)).toBe(true);
	});

	it.each([
		['400', relayError('api', 400, 'VALIDATION_FAILED')],
		['401', relayError('api', 401, 'UNAUTHORIZED')],
		['403', relayError('api', 403, 'FORBIDDEN')],
		['429', relayError('api', 429, 'TOO_MANY_REQUESTS')],
	])(
		'WHEN the API refused the revoke with %s THEN nothing was revoked',
		(_, error) => {
			expect(isRevokeOutcomeUnknown(error)).toBe(false);
		},
	);
});
