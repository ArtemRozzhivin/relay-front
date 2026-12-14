import { describe, expect, it } from 'vitest';

import type { RelayError } from '@/shared/types';

import {
	canResendSubmit,
	isAmbiguousSubmitFailure,
	type StartImportFailure,
	startImportFailureMessage,
} from './start-import-failure';

const REQUEST_ID = '7f1c2a9e-0b3d-4c5e-8f6a-1b2c3d4e5f60';

function apiError(
	status: number,
	code: string,
	extra: Partial<RelayError> = {},
): RelayError {
	return {
		kind: 'api',
		status,
		code,
		message: '',
		details: [],
		requestId: REQUEST_ID,
		retryAfterSeconds: null,
		receivedAt: null,
		isCap: false,
		...extra,
	};
}

const NETWORK: RelayError = {
	kind: 'network',
	status: null,
	code: 'NETWORK_ERROR',
	message: "Can't reach Relay. Check your connection.",
	details: [],
	requestId: null,
	retryAfterSeconds: null,
	receivedAt: null,
	isCap: false,
};

const UNKNOWN_502: RelayError = {
	...NETWORK,
	kind: 'unknown',
	status: 502,
	code: 'UNKNOWN_ERROR',
	message: 'Something went wrong. Please try again.',
};

const REFERENCE = `Something went wrong. Reference: ${REQUEST_ID}`;
const CANT_REACH = "Can't reach Relay. Check your connection.";

describe('startImportFailureMessage', () => {
	it.each<[string, RelayError, string]>([
		[
			'TOO_MANY_UPLOADS',
			apiError(429, 'TOO_MANY_UPLOADS', { isCap: true }),
			"You've reached today's upload limit (20 in 24 hours).",
		],
		[
			'TOO_MANY_REQUESTS',
			apiError(429, 'TOO_MANY_REQUESTS', { retryAfterSeconds: 42 }),
			'Too many requests — try again in 42 s.',
		],
		['no answer', NETWORK, CANT_REACH],
		['503', apiError(503, 'SERVICE_UNAVAILABLE'), CANT_REACH],
		['500', apiError(500, 'INTERNAL_ERROR'), REFERENCE],
	])(
		'WHEN the slip fails with %s THEN the copy is IMPORT-13’s',
		(_case, error, copy) => {
			expect(startImportFailureMessage({ step: 'slip', error })).toBe(copy);
		},
	);

	it.each<[string, RelayError, string]>([
		[
			'UPLOAD_NOT_FOUND',
			apiError(422, 'UPLOAD_NOT_FOUND'),
			"The upload didn't finish, or has expired. Please choose the file again.",
		],
		[
			'TOO_MANY_RUNNING_PIPELINES',
			apiError(429, 'TOO_MANY_RUNNING_PIPELINES', { isCap: true }),
			'A pipeline is already running. Wait for it to finish.',
		],
		[
			'TOO_MANY_UNFINISHED_JOBS with a message',
			apiError(429, 'TOO_MANY_UNFINISHED_JOBS', {
				isCap: true,
				message: 'You have 3 unfinished import.csv jobs (the most allowed).',
			}),
			'You have 3 unfinished import.csv jobs (the most allowed).',
		],
		[
			'TOO_MANY_UNFINISHED_JOBS without a message',
			apiError(429, 'TOO_MANY_UNFINISHED_JOBS', { isCap: true }),
			'Too many jobs of this type are unfinished. Try again when one of them finishes.',
		],
		[
			'IDEMPOTENCY_KEY_REUSED',
			apiError(422, 'IDEMPOTENCY_KEY_REUSED'),
			'Something went wrong. Please try again.',
		],
		['VALIDATION_FAILED', apiError(400, 'VALIDATION_FAILED'), REFERENCE],
		[
			'IDEMPOTENCY_KEY_REQUIRED',
			apiError(400, 'IDEMPOTENCY_KEY_REQUIRED'),
			REFERENCE,
		],
		['500', apiError(500, 'INTERNAL_ERROR'), REFERENCE],
		[
			'TOO_MANY_REQUESTS',
			apiError(429, 'TOO_MANY_REQUESTS', { retryAfterSeconds: 30 }),
			'Too many requests — try again in 30 s.',
		],
		['no answer', NETWORK, CANT_REACH],
		['503', apiError(503, 'SERVICE_UNAVAILABLE'), CANT_REACH],
	])(
		'WHEN the submit fails with %s THEN the copy is IMPORT-12’s',
		(_case, error, copy) => {
			expect(startImportFailureMessage({ step: 'submit', error })).toBe(copy);
		},
	);

	it('WHEN the upload fails THEN the copy is the uploader’s, and a cancelled upload says so', () => {
		const expired: StartImportFailure = {
			step: 'upload',
			error: { kind: 'expired' },
		};

		expect(startImportFailureMessage(expired)).toBe(
			"The upload link expired before the upload started. Try again: it uses another of today's 20 uploads.",
		);
		expect(
			startImportFailureMessage({ step: 'upload', error: { kind: 'aborted' } }),
		).toBe(
			"Upload cancelled: the import wasn't started. Start it again when you're ready: it uses another of today's 20 uploads.",
		);
	});
});

describe('isAmbiguousSubmitFailure', () => {
	it.each<[string, RelayError, boolean]>([
		['no answer', NETWORK, true],
		['a 500', apiError(500, 'INTERNAL_ERROR'), true],
		['a 503', apiError(503, 'SERVICE_UNAVAILABLE'), true],
		['a 502 without an envelope', UNKNOWN_502, true],
		['a cap', apiError(429, 'TOO_MANY_RUNNING_PIPELINES'), false],
		['a refusal', apiError(422, 'UPLOAD_NOT_FOUND'), false],
	])('WHEN the submit gets %s THEN ambiguous is %s', (_case, error, result) => {
		expect(isAmbiguousSubmitFailure(error)).toBe(result);
	});
});

describe('canResendSubmit', () => {
	it.each<[string, RelayError, boolean]>([
		['no answer', NETWORK, true],
		['a 500', apiError(500, 'INTERNAL_ERROR'), true],
		[
			'TOO_MANY_RUNNING_PIPELINES',
			apiError(429, 'TOO_MANY_RUNNING_PIPELINES'),
			true,
		],
		[
			'TOO_MANY_UNFINISHED_JOBS',
			apiError(429, 'TOO_MANY_UNFINISHED_JOBS'),
			true,
		],
		['TOO_MANY_REQUESTS', apiError(429, 'TOO_MANY_REQUESTS'), true],
		['UPLOAD_NOT_FOUND', apiError(422, 'UPLOAD_NOT_FOUND'), false],
		['IDEMPOTENCY_KEY_REUSED', apiError(422, 'IDEMPOTENCY_KEY_REUSED'), false],
		['VALIDATION_FAILED', apiError(400, 'VALIDATION_FAILED'), false],
	])(
		'WHEN the submit fails with %s THEN Try again is offered: %s',
		(_case, error, result) => {
			expect(canResendSubmit(error)).toBe(result);
		},
	);
});
