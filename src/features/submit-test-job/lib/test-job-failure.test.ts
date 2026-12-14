import { describe, expect, it } from 'vitest';

import type { RelayError } from '@/shared/types';

import { testJobFailureMessage } from './test-job-failure';

const MAY_HAVE_STARTED =
	"Relay may have received it anyway. Submit the same values again: if it did, you'll get that job back, not a second one.";

function relayError(overrides: Partial<RelayError>): RelayError {
	return {
		kind: 'api',
		status: 400,
		code: 'BAD_REQUEST',
		message: 'Bad request',
		details: [],
		requestId: 'req-1',
		retryAfterSeconds: null,
		receivedAt: null,
		isCap: false,
		...overrides,
	};
}

const NETWORK = relayError({
	kind: 'network',
	status: null,
	code: 'NETWORK_ERROR',
	message: "Can't reach Relay. Check your connection.",
	requestId: null,
});

describe('testJobFailureMessage', () => {
	it('WHEN a submit got no answer THEN the copy says the same values can be sent again', () => {
		expect(testJobFailureMessage(NETWORK, { canResend: true })).toBe(
			`Can't reach Relay. Check your connection. ${MAY_HAVE_STARTED}`,
		);
	});

	it('WHEN the same request was resent and got no answer THEN only the failure shows', () => {
		expect(testJobFailureMessage(NETWORK, { canResend: false })).toBe(
			"Can't reach Relay. Check your connection.",
		);
	});

	it('WHEN the API refused it THEN its copy shows, without the hint', () => {
		expect(
			testJobFailureMessage(relayError({ code: 'IDEMPOTENCY_KEY_REQUIRED' }), {
				canResend: true,
			}),
		).toBe('Something went wrong. Reference: req-1');
	});
});
