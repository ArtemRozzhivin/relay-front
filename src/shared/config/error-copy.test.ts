import { describe, expect, it } from 'vitest';

import { API_ERROR_CODES, FRAMEWORK_ERROR_CODES } from './api-error-codes';
import { ERROR_COPY, getErrorCopy, resolveErrorCopy } from './error-copy';
import {
	NETWORK_ERROR_MESSAGE,
	SESSION_ENDED_MESSAGE,
	UNKNOWN_ERROR_MESSAGE,
	VALIDATION_ERROR_MESSAGE,
} from './messages';

const REQUEST_ID = 'a71c09f4-5b7e-4f7a-9d1e-2c3b4a5d6e7f';
const RAW_MESSAGE = 'Cannot GET /jobz';

describe('ERROR_COPY', () => {
	it('WHEN compared with API_ERROR_CODES THEN it has exactly one entry per code', () => {
		expect(Object.keys(ERROR_COPY).sort()).toStrictEqual(
			Object.values(API_ERROR_CODES).sort(),
		);
	});

	it('WHEN any API_ERROR_CODES member resolves THEN it gets copy or a message rule', () => {
		for (const code of Object.values(API_ERROR_CODES)) {
			const copy = getErrorCopy(code);
			const resolved = resolveErrorCopy(code, {
				requestId: REQUEST_ID,
				retryAfterSeconds: 30,
			});

			expect(['text', 'server-message', 'retry-after', 'reference']).toContain(
				copy.kind,
			);
			if (copy.kind === 'text') expect(copy.text.trim()).not.toBe('');
			if (copy.kind === 'server-message') {
				expect(copy.fallback.trim()).not.toBe('');
			}
			expect(resolved.trim()).not.toBe('');
		}
	});

	it('WHEN a framework code carries a raw message THEN the message is never shown', () => {
		for (const code of FRAMEWORK_ERROR_CODES) {
			expect(ERROR_COPY[code].kind).not.toBe('server-message');
			expect(
				resolveErrorCopy(code, {
					message: RAW_MESSAGE,
					requestId: REQUEST_ID,
					retryAfterSeconds: 5,
				}),
			).not.toContain(RAW_MESSAGE);
		}
	});

	it('WHEN the code is TOO_MANY_UNFINISHED_JOBS THEN the API message is shown, its fallback when blank', () => {
		const message =
			'At most 3 import.csv jobs can be unfinished at once; send this one when one of them finishes';

		expect(resolveErrorCopy('TOO_MANY_UNFINISHED_JOBS', { message })).toBe(
			message,
		);
		expect(
			resolveErrorCopy('TOO_MANY_UNFINISHED_JOBS', { message: '  ' }),
		).not.toBe('');
	});

	it('WHEN the code is TOO_MANY_API_KEYS THEN the API message, which names the plan, is shown, and its fallback when blank', () => {
		const message =
			'The Free plan allows one API key; revoke it to make another';

		expect(resolveErrorCopy('TOO_MANY_API_KEYS', { message })).toBe(message);
		expect(resolveErrorCopy('TOO_MANY_API_KEYS', { message: '  ' })).toBe(
			'Revoke a key to create a new one.',
		);
		expect(resolveErrorCopy('TOO_MANY_API_KEYS')).toBe(
			'Revoke a key to create a new one.',
		);
	});
});

describe('resolveErrorCopy', () => {
	it('WHEN the code is IDEMPOTENCY_KEY_REUSED THEN it reads as a plain retry', () => {
		expect(resolveErrorCopy('IDEMPOTENCY_KEY_REUSED')).toBe(
			'Something went wrong. Please try again.',
		);
	});

	it('WHEN the code is TOO_MANY_REQUESTS THEN the copy carries the Retry-After wait', () => {
		expect(
			resolveErrorCopy('TOO_MANY_REQUESTS', { retryAfterSeconds: 59 }),
		).toBe('Too many requests — try again in 59 s.');
		expect(
			resolveErrorCopy('TOO_MANY_REQUESTS', { retryAfterSeconds: 3600 }),
		).toBe('Too many requests — try again in 60 min.');
	});

	it('WHEN the code is PIPELINE_NOT_FOUND THEN the copy names a pipeline, not a job', () => {
		expect(resolveErrorCopy('PIPELINE_NOT_FOUND')).toBe(
			"This pipeline doesn't exist, or isn't yours.",
		);
		expect(resolveErrorCopy('JOB_NOT_FOUND')).toBe(
			"This job doesn't exist, or isn't yours.",
		);
	});

	it('WHEN a client-bug code comes with a requestId THEN the copy carries the reference', () => {
		for (const code of [
			'IDEMPOTENCY_KEY_REQUIRED',
			'IDEMPOTENCY_KEY_RESERVED',
			'PAYLOAD_TOO_LARGE',
			'UNSUPPORTED_MEDIA_TYPE',
			'BAD_REQUEST',
			'INTERNAL_ERROR',
			'NOT_FOUND',
			'API_KEY_NOT_ALLOWED',
			'API_KEY_SCOPE_MISSING',
		]) {
			expect(resolveErrorCopy(code, { requestId: REQUEST_ID })).toBe(
				`Something went wrong. Reference: ${REQUEST_ID}`,
			);
		}
	});

	it('WHEN the code is unknown THEN it reads as unexpected, with the reference', () => {
		expect(
			resolveErrorCopy('SOMETHING_NEW', {
				message: 'raw text',
				requestId: REQUEST_ID,
			}),
		).toBe(`Something went wrong. Reference: ${REQUEST_ID}`);
		expect(resolveErrorCopy('SOMETHING_NEW')).toBe(UNKNOWN_ERROR_MESSAGE);
	});

	it('WHEN the session codes or validation resolve THEN they use the shared messages', () => {
		expect(resolveErrorCopy('UNAUTHORIZED')).toBe(SESSION_ENDED_MESSAGE);
		expect(resolveErrorCopy('INVALID_REFRESH_TOKEN')).toBe(
			SESSION_ENDED_MESSAGE,
		);
		expect(resolveErrorCopy('VALIDATION_FAILED')).toBe(
			VALIDATION_ERROR_MESSAGE,
		);
		expect(resolveErrorCopy('SERVICE_UNAVAILABLE')).toBe(NETWORK_ERROR_MESSAGE);
	});

	it('WHEN the network copy is read THEN it matches domain.md', () => {
		expect(NETWORK_ERROR_MESSAGE).toBe(
			"Can't reach Relay. Check your connection.",
		);
	});
});
