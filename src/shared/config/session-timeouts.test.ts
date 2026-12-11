import { describe, expect, it } from 'vitest';

import {
	REFRESH_CLIENT_TIMEOUT_MS,
	RELAY_AUTH_TIMEOUT_MS,
	SIGN_OUT_CLIENT_TIMEOUT_MS,
} from './session-timeouts';

describe('session timeouts', () => {
	it("WHEN the browser waits on a sign-in or refresh handler THEN its deadline outlasts the handler's call to the API", () => {
		expect(REFRESH_CLIENT_TIMEOUT_MS).toBeGreaterThan(RELAY_AUTH_TIMEOUT_MS);
	});

	it('WHEN the browser waits on the logout handler THEN its deadline outlasts three API calls in a row', () => {
		expect(SIGN_OUT_CLIENT_TIMEOUT_MS).toBeGreaterThan(
			3 * RELAY_AUTH_TIMEOUT_MS,
		);
	});
});
