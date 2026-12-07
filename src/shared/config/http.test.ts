import { describe, expect, it } from 'vitest';

import { HTTP_STATUS_CODES } from './http';

describe('HTTP_STATUS_CODES', () => {
	it('WHEN Relay answers a start, cancel or retry THEN 202 has a name', () => {
		expect(HTTP_STATUS_CODES.ACCEPTED).toBe(202);
	});

	it('WHEN Relay or a session handler fails THEN each status it uses has a name', () => {
		expect(HTTP_STATUS_CODES).toMatchObject({
			PAYLOAD_TOO_LARGE: 413,
			UNSUPPORTED_MEDIA_TYPE: 415,
			UNPROCESSABLE_ENTITY: 422,
			TOO_MANY_REQUESTS: 429,
			SERVICE_UNAVAILABLE: 503,
		});
	});
});
