import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	FRAMEWORK_ERROR_CODES,
	NETWORK_ERROR_MESSAGE,
	RATE_LIMIT_FALLBACK_MESSAGE,
	UNKNOWN_ERROR_MESSAGE,
	VALIDATION_ERROR_MESSAGE,
} from '@/shared/config';
import type { RelayError } from '@/shared/types';

import {
	getErrorMessage,
	getRelayError,
	isCapError,
	isNotFound,
	isOutcomeUnknown,
	rateLimitWait,
	type RelayQueryError,
} from './api-error';

const REQUEST_ID = 'a71c09f4-5b7e-4f7a-9d1e-2c3b4a5d6e7f';
const HEADER_REQUEST_ID = 'b7e2c1d0-0a9f-4e8d-8c7b-6a5f4e3d2c1b';

const RECEIVED_AT = Date.UTC(2026, 11, 11, 9, 0, 0);

function relayFail(
	status: number,
	error: { code: string; message: string; details?: string[] },
	captured: Partial<
		Pick<RelayQueryError, 'requestId' | 'retryAfterSeconds' | 'receivedAt'>
	> = {},
): RelayQueryError {
	return {
		status,
		data: { success: false, error, requestId: REQUEST_ID },
		requestId: captured.requestId ?? REQUEST_ID,
		retryAfterSeconds: captured.retryAfterSeconds ?? null,
		receivedAt: captured.receivedAt ?? Date.now(),
	};
}

describe('getRelayError — the envelope', () => {
	it('WHEN the body has a top-level requestId THEN it is read from there, and Relay-foreign fields are ignored', () => {
		const result = getRelayError({
			status: 400,
			data: {
				success: false,
				error: {
					code: 'VALIDATION_FAILED',
					message: 'Request validation failed',
					details: ['email: Invalid email address'],
					requestId: 'not-here',
					category: 'not-relay',
				},
				requestId: REQUEST_ID,
			},
			requestId: HEADER_REQUEST_ID,
			retryAfterSeconds: null,
			receivedAt: RECEIVED_AT,
		});

		expect(result).toStrictEqual<RelayError>({
			kind: 'api',
			status: 400,
			code: 'VALIDATION_FAILED',
			message: VALIDATION_ERROR_MESSAGE,
			details: ['email: Invalid email address'],
			requestId: REQUEST_ID,
			retryAfterSeconds: null,
			receivedAt: RECEIVED_AT,
			isCap: false,
		});
	});

	it('WHEN the body has no requestId THEN the one the base query captured from X-Request-Id is used', () => {
		const result = getRelayError({
			status: 500,
			data: {
				success: false,
				error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
			},
			requestId: HEADER_REQUEST_ID,
			retryAfterSeconds: null,
		});

		expect(result.requestId).toBe(HEADER_REQUEST_ID);
	});

	it('WHEN the error carries no details THEN details is []', () => {
		const result = getRelayError(
			relayFail(404, { code: 'JOB_NOT_FOUND', message: 'Job not found' }),
		);

		expect(result.details).toStrictEqual([]);
		expect(result.message).toBe("This job doesn't exist, or isn't yours.");
	});

	it('WHEN a raw FetchBaseQueryError carries the envelope THEN it reads the same (no captured headers)', () => {
		const result = getRelayError({
			status: 409,
			data: {
				success: false,
				error: {
					code: 'JOB_ALREADY_FINISHED',
					message: 'Job already finished',
				},
				requestId: REQUEST_ID,
			},
		});

		expect(result).toMatchObject({
			kind: 'api',
			code: 'JOB_ALREADY_FINISHED',
			requestId: REQUEST_ID,
			retryAfterSeconds: null,
			receivedAt: null,
		});
	});

	it('WHEN given a RelayError THEN it is returned unchanged', () => {
		const relayError = getRelayError(
			relayFail(404, { code: 'JOB_NOT_FOUND', message: 'Job not found' }),
		);

		expect(getRelayError(relayError)).toBe(relayError);
	});
});

describe('getRelayError — no answer, or not the envelope', () => {
	it.each([
		[
			'FETCH_ERROR',
			{ status: 'FETCH_ERROR', error: 'TypeError: Failed to fetch' },
		],
		['TIMEOUT_ERROR', { status: 'TIMEOUT_ERROR', error: 'AbortError' }],
	])("WHEN the status is %s THEN kind is 'network'", (_label, error) => {
		expect(getRelayError(error)).toStrictEqual<RelayError>({
			kind: 'network',
			status: null,
			code: 'NETWORK_ERROR',
			message: NETWORK_ERROR_MESSAGE,
			details: [],
			requestId: null,
			retryAfterSeconds: null,
			receivedAt: null,
			isCap: false,
		});
	});

	it.each([
		['an HTML page', { status: 502, data: '<html>502</html>' }, 502],
		[
			'a PARSING_ERROR',
			{
				status: 'PARSING_ERROR',
				originalStatus: 502,
				data: '<html>',
				error: 'x',
			},
			502,
		],
		[
			'a success envelope',
			{ status: 200, data: { success: true, data: {}, requestId: REQUEST_ID } },
			200,
		],
		['a body without error', { status: 500, data: { success: false } }, 500],
		[
			'an error without a code',
			{ status: 500, data: { success: false, error: { message: 'Oops' } } },
			500,
		],
		['an empty body', { status: 401, data: undefined }, 401],
		['a CUSTOM_ERROR', { status: 'CUSTOM_ERROR', error: 'boom' }, null],
		[
			'a SerializedError',
			{ name: 'TypeError', message: 'x is undefined' },
			null,
		],
		['a thrown Error', new Error('boom'), null],
		['null', null, null],
	])(
		"WHEN it is %s THEN kind is 'unknown' with code UNKNOWN_ERROR",
		(_label, error, status) => {
			expect(getRelayError(error)).toMatchObject({
				kind: 'unknown',
				status,
				code: 'UNKNOWN_ERROR',
				message: UNKNOWN_ERROR_MESSAGE,
				details: [],
				isCap: false,
			});
		},
	);
});

describe('getRelayError — an aborted request', () => {
	it.each([
		['what unwrap() rejects with', { name: 'AbortError', message: 'Aborted' }],
		['a DOMException', new DOMException('Aborted', 'AbortError')],
		[
			'what the base query answers for a dropped resend',
			{
				status: 'CUSTOM_ERROR',
				error: 'ABORTED',
				requestId: null,
				retryAfterSeconds: null,
				receivedAt: 1,
			},
		],
	])(
		"WHEN it is %s THEN kind is 'aborted' with code ABORTED",
		(_label, error) => {
			expect(getRelayError(error)).toMatchObject({
				kind: 'aborted',
				status: null,
				code: 'ABORTED',
				requestId: null,
				isCap: false,
			});
		},
	);
});

describe('framework codes never show their message', () => {
	const RAW = 'Cannot GET /jobz';

	it.each(FRAMEWORK_ERROR_CODES)(
		'WHEN %s carries a raw framework message THEN neither message nor getErrorMessage shows it',
		(code) => {
			const error = relayFail(400, { code, message: RAW });

			expect(getRelayError(error).message).not.toContain(RAW);
			expect(getErrorMessage(error)).not.toContain(RAW);
			expect(getErrorMessage(error)).not.toBe('');
		},
	);

	it("WHEN a domain code's copy is 'server-message' THEN the API's message is shown", () => {
		const message =
			'At most 10 AI enrichment jobs can be unfinished at once; try again when one of them finishes';

		expect(
			getErrorMessage(
				relayFail(429, { code: 'TOO_MANY_UNFINISHED_JOBS', message }),
			),
		).toBe(message);
	});
});

describe('429: rate limit or cap', () => {
	it('WHEN a 429 carries a cap code THEN it is a cap', () => {
		const error = relayFail(429, {
			code: 'TOO_MANY_RUNNING_PIPELINES',
			message: 'A pipeline is already running',
		});

		expect(getRelayError(error).isCap).toBe(true);
		expect(isCapError(error)).toBe(true);
		expect(getErrorMessage(error)).toBe(
			'A pipeline is already running. Wait for it to finish.',
		);
	});

	it('WHEN a 429 TOO_MANY_REQUESTS has Retry-After THEN it is no cap and the copy names the wait', () => {
		const error = relayFail(
			429,
			{ code: 'TOO_MANY_REQUESTS', message: 'Too many requests' },
			{ retryAfterSeconds: 3480 },
		);

		expect(isCapError(error)).toBe(false);
		expect(getErrorMessage(error)).toBe(
			'Too many requests — try again in 58 min.',
		);
	});

	it('WHEN a TOO_MANY_REQUESTS with Retry-After is read THEN its message names no wait, which would never count down', () => {
		const error = relayFail(
			429,
			{ code: 'TOO_MANY_REQUESTS', message: 'Too many requests' },
			{ retryAfterSeconds: 60 },
		);

		expect(getRelayError(error).message).toBe(RATE_LIMIT_FALLBACK_MESSAGE);
	});

	it('WHEN a cap code comes with a Retry-After THEN it is still a cap', () => {
		const error = relayFail(
			429,
			{ code: 'TOO_MANY_UPLOADS', message: 'Too many uploads' },
			{ retryAfterSeconds: 30 },
		);

		expect(isCapError(error)).toBe(true);
	});

	it("WHEN a 429 carries a code the dashboard doesn't know THEN it is no cap", () => {
		const error = relayFail(429, {
			code: 'BRAND_NEW_LIMIT',
			message: 'Slow down',
		});

		expect(isCapError(error)).toBe(false);
	});

	it('WHEN a TOO_MANY_REQUESTS came without a readable Retry-After THEN it is still the rate limit, not a cap', () => {
		const error = relayFail(429, {
			code: 'TOO_MANY_REQUESTS',
			message: 'Too many requests',
		});

		expect(isCapError(error)).toBe(false);
		expect(getErrorMessage(error)).toBe(
			'Too many requests — try again shortly.',
		);
	});
});

describe('rateLimitWait', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	const rateLimited = (retryAfterSeconds: number) =>
		getRelayError(
			relayFail(
				429,
				{ code: 'TOO_MANY_REQUESTS', message: 'Too many requests' },
				{ retryAfterSeconds, receivedAt: RECEIVED_AT },
			),
		);

	it('WHEN a TOO_MANY_REQUESTS is read as it comes THEN its Retry-After is the wait', () => {
		vi.useFakeTimers({ now: RECEIVED_AT });

		expect(rateLimitWait(rateLimited(45))).toBe(45);
	});

	it('WHEN it is read 50 s into a 60 s wait THEN the wait is the 10 s left', () => {
		vi.useFakeTimers({ now: RECEIVED_AT + 50_000 });

		expect(rateLimitWait(rateLimited(60))).toBe(10);
	});

	it('WHEN it is read part-way through a second THEN that second still counts, so Retry never opens early', () => {
		vi.useFakeTimers({ now: RECEIVED_AT + 50_400 });

		expect(rateLimitWait(rateLimited(60))).toBe(10);
	});

	it('WHEN it is read once the wait is over THEN there is no wait', () => {
		vi.useFakeTimers({ now: RECEIVED_AT + 60_000 });

		expect(rateLimitWait(rateLimited(60))).toBeNull();
	});

	it('WHEN the error carries no time it came THEN the whole Retry-After is the wait', () => {
		const undated = getRelayError({
			status: 429,
			data: {
				success: false,
				error: { code: 'TOO_MANY_REQUESTS', message: 'Too many requests' },
				requestId: REQUEST_ID,
			},
			retryAfterSeconds: 45,
		});

		expect(undated.receivedAt).toBeNull();
		expect(rateLimitWait(undated)).toBe(45);
	});

	it('WHEN a TOO_MANY_REQUESTS came without Retry-After THEN there is no wait', () => {
		const error = relayFail(429, {
			code: 'TOO_MANY_REQUESTS',
			message: 'Too many requests',
		});

		expect(rateLimitWait(getRelayError(error))).toBeNull();
	});

	it('WHEN another error carries Retry-After THEN it is no rate-limit wait', () => {
		const error = relayFail(
			503,
			{ code: 'SERVICE_UNAVAILABLE', message: 'Service unavailable' },
			{ retryAfterSeconds: 30 },
		);

		expect(rateLimitWait(getRelayError(error))).toBeNull();
		expect(rateLimitWait(null)).toBeNull();
	});
});

describe('getErrorMessage', () => {
	it('WHEN the code is unexpected THEN the generic copy names the reference', () => {
		expect(
			getErrorMessage(
				relayFail(500, {
					code: 'INTERNAL_ERROR',
					message: 'Internal server error',
				}),
			),
		).toBe(`Something went wrong. Reference: ${REQUEST_ID}`);
	});

	it('WHEN RelayError.message is read for the same error THEN it has no reference (ErrorState shows it apart)', () => {
		expect(
			getRelayError(
				relayFail(500, {
					code: 'INTERNAL_ERROR',
					message: 'Internal server error',
				}),
			).message,
		).toBe(UNKNOWN_ERROR_MESSAGE);
	});

	it("WHEN the API sends a code the dashboard doesn't know THEN the reference copy, or the fallback", () => {
		const error = relayFail(418, { code: 'BRAND_NEW_CODE', message: 'Teapot' });

		expect(getErrorMessage(error)).toBe(
			`Something went wrong. Reference: ${REQUEST_ID}`,
		);
		expect(getErrorMessage(error, { fallback: 'Could not save.' })).toBe(
			'Could not save.',
		);
	});

	it.each([
		[500, 'INTERNAL_ERROR'],
		[404, 'NOT_FOUND'],
		[400, 'BAD_REQUEST'],
		[413, 'PAYLOAD_TOO_LARGE'],
	])(
		"WHEN a %i %s (the 'reference' rule) comes with a fallback THEN the fallback, without the reference",
		(status, code) => {
			const message = getErrorMessage(
				relayFail(status, { code, message: 'Internal server error' }),
				{ fallback: 'Could not save.' },
			);

			expect(message).toBe('Could not save.');
			expect(message).not.toContain(REQUEST_ID);
		},
	);

	it('WHEN a code has its own copy THEN a fallback does not replace it', () => {
		expect(
			getErrorMessage(
				relayFail(404, { code: 'JOB_NOT_FOUND', message: 'Job not found' }),
				{ fallback: 'Could not save.' },
			),
		).toBe("This job doesn't exist, or isn't yours.");
	});

	it('WHEN an unknown error comes with a fallback THEN the fallback', () => {
		expect(
			getErrorMessage(new Error('boom'), { fallback: 'Could not save.' }),
		).toBe('Could not save.');
	});

	it('WHEN there was no answer THEN the network copy, whatever the fallback', () => {
		expect(
			getErrorMessage(
				{ status: 'FETCH_ERROR', error: 'x' },
				{ fallback: 'Nope' },
			),
		).toBe(NETWORK_ERROR_MESSAGE);
	});

	it('WHEN an unknown error has no requestId THEN the retry copy', () => {
		expect(getErrorMessage(new Error('boom'))).toBe(UNKNOWN_ERROR_MESSAGE);
	});

	it('WHEN copy overrides the code THEN the override wins (text or built from the error)', () => {
		const forbidden = relayFail(403, {
			code: 'FORBIDDEN',
			message: 'Forbidden',
		});

		expect(getErrorMessage(forbidden)).toBe(
			"You don't have access to this page.",
		);
		expect(
			getErrorMessage(forbidden, {
				copy: { FORBIDDEN: (error) => `Refused (${error.requestId})` },
			}),
		).toBe(`Refused (${REQUEST_ID})`);
		expect(
			getErrorMessage(
				{ status: 'FETCH_ERROR', error: 'x' },
				{ copy: { NETWORK_ERROR: 'Offline.' } },
			),
		).toBe('Offline.');
	});
});

describe('isNotFound', () => {
	it.each([
		{
			label: 'JOB_NOT_FOUND',
			status: 404,
			code: 'JOB_NOT_FOUND',
			details: undefined,
			expected: true,
		},
		{
			label: 'PIPELINE_NOT_FOUND',
			status: 404,
			code: 'PIPELINE_NOT_FOUND',
			details: undefined,
			expected: true,
		},
		{
			label: 'NOT_FOUND (an unknown route)',
			status: 404,
			code: 'NOT_FOUND',
			details: undefined,
			expected: false,
		},
		{
			label: '"Invalid UUID" (a bad path id)',
			status: 400,
			code: 'VALIDATION_FAILED',
			details: ['Invalid UUID'],
			expected: true,
		},
		{
			label: 'a field\'s "Invalid UUID"',
			status: 400,
			code: 'VALIDATION_FAILED',
			details: ['jobIds.0: Invalid UUID'],
			expected: false,
		},
		{
			label: 'INTERNAL_ERROR',
			status: 500,
			code: 'INTERNAL_ERROR',
			details: undefined,
			expected: false,
		},
	])(
		'WHEN the answer is $label THEN $expected',
		({ status, code, details, expected }) => {
			expect(
				isNotFound(relayFail(status, { code, message: 'Raw text', details })),
			).toBe(expected);
		},
	);

	it('WHEN there was no answer THEN it is not a not-found', () => {
		expect(isNotFound({ status: 'FETCH_ERROR', error: 'x' })).toBe(false);
	});
});

describe('isOutcomeUnknown', () => {
	it.each<[string, unknown]>([
		[
			'no answer',
			{ status: 'FETCH_ERROR', error: 'TypeError: Failed to fetch' },
		],
		['a timeout', { status: 'TIMEOUT_ERROR', error: 'AbortError' }],
		[
			"an answer that is not Relay's (a proxy's 502 page)",
			{ status: 502, data: '<html>' },
		],
		[
			'an unreadable 200',
			{
				status: 'PARSING_ERROR',
				originalStatus: 200,
				data: '<',
				error: 'SyntaxError',
			},
		],
		[
			'an abort, which may come after the request was sent',
			{ name: 'AbortError' },
		],
		[
			'a 500 from Relay',
			relayFail(500, {
				code: 'INTERNAL_ERROR',
				message: 'Internal server error',
			}),
		],
		[
			'a 503 from Relay',
			relayFail(503, { code: 'SERVICE_UNAVAILABLE', message: 'Unavailable' }),
		],
	])('WHEN a request gets %s THEN its outcome is unknown', (_label, error) => {
		expect(isOutcomeUnknown(error)).toBe(true);
	});

	it.each<[number, string]>([
		[400, 'VALIDATION_FAILED'],
		[401, 'UNAUTHORIZED'],
		[403, 'FORBIDDEN'],
		[404, 'UPLOAD_NOT_FOUND'],
		[409, 'TOO_MANY_RUNNING_PIPELINES'],
		[422, 'IDEMPOTENCY_KEY_REUSED'],
		[429, 'TOO_MANY_REQUESTS'],
	])(
		'WHEN Relay refuses a request with %i %s THEN it is known to have done nothing',
		(status, code) => {
			expect(isOutcomeUnknown(relayFail(status, { code, message: '' }))).toBe(
				false,
			);
		},
	);

	it('WHEN given a RelayError already read THEN it is judged as is', () => {
		const aborted = getRelayError({ name: 'AbortError' });
		const refused = getRelayError(
			relayFail(400, { code: 'VALIDATION_FAILED', message: 'Bad' }),
		);

		expect(isOutcomeUnknown(aborted)).toBe(true);
		expect(isOutcomeUnknown(refused)).toBe(false);
	});
});
