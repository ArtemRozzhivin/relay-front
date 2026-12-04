import { describe, expect, it } from 'vitest';

import {
	getApiError,
	getApiErrorMessage,
	parseValidationDetails,
} from './api-error';

const REQUEST_ID = 'a71c09f4-5b7e-4f7a-9d1e-2c3b4a5d6e7f';

describe('getApiError', () => {
	it('WHEN the body has a top-level requestId THEN it is read from there', () => {
		const result = getApiError({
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
		});

		expect(result).toStrictEqual({
			success: false,
			error: {
				code: 'VALIDATION_FAILED',
				message: 'Request validation failed',
				details: ['email: Invalid email address'],
			},
			requestId: REQUEST_ID,
		});
	});

	it('WHEN the error carries no details THEN details is absent', () => {
		const result = getApiError({
			status: 404,
			data: {
				success: false,
				error: { code: 'JOB_NOT_FOUND', message: 'Job not found' },
				requestId: REQUEST_ID,
			},
		});

		expect(result?.error).toStrictEqual({
			code: 'JOB_NOT_FOUND',
			message: 'Job not found',
		});
	});

	it.each([
		['an HTML page', { status: 'PARSING_ERROR', data: '<html>502</html>' }],
		[
			'a success envelope',
			{ status: 200, data: { success: true, data: {}, requestId: REQUEST_ID } },
		],
		['a body without error', { status: 500, data: { success: false } }],
		[
			'an error without a code',
			{ status: 500, data: { success: false, error: { message: 'Oops' } } },
		],
		['an empty body', { status: 401, data: undefined }],
		['a network failure', { status: 'FETCH_ERROR', error: 'TypeError' }],
		['a thrown Error', new Error('boom')],
		['null', null],
	])('WHEN the body is %s THEN null', (_label, error) => {
		expect(getApiError(error)).toBeNull();
	});
});

describe('getApiErrorMessage', () => {
	it("WHEN the body is Relay's envelope THEN error.message", () => {
		const message =
			'At most 3 import.csv jobs can be unfinished at once; send this one when one of them finishes';
		const error = {
			status: 429,
			data: {
				success: false,
				error: { code: 'TOO_MANY_UNFINISHED_JOBS', message },
				requestId: REQUEST_ID,
			},
		};

		expect(getApiErrorMessage(error)).toBe(message);
	});

	it("WHEN the body isn't an envelope THEN the fallback", () => {
		const error = { status: 'PARSING_ERROR', data: '<html></html>' };

		expect(getApiErrorMessage(error, { fallbackMessage: 'Failed' })).toBe(
			'Failed',
		);
	});

	it('WHEN the request got no answer THEN an empty string', () => {
		expect(getApiErrorMessage({ status: 'FETCH_ERROR', error: 'x' })).toBe('');
	});
});

describe('parseValidationDetails', () => {
	it('WHEN details is ["payload.skus: Too big", "Invalid UUID"] THEN one field error and one form-level error', () => {
		expect(
			parseValidationDetails(['payload.skus: Too big', 'Invalid UUID']),
		).toStrictEqual({
			fieldErrors: [{ field: 'payload.skus', message: 'Too big' }],
			formErrors: ['Invalid UUID'],
		});
	});

	it('WHEN a message holds ": " after a field path THEN only the first one splits', () => {
		expect(
			parseValidationDetails([
				'payload: Unrecognized key: "extra"',
				'payload.skus.0: Too small: expected string to have >=1 characters',
			]).fieldErrors,
		).toStrictEqual([
			{ field: 'payload', message: 'Unrecognized key: "extra"' },
			{
				field: 'payload.skus.0',
				message: 'Too small: expected string to have >=1 characters',
			},
		]);
	});

	it('WHEN the text before ": " is not a field path THEN the detail is form-level', () => {
		expect(
			parseValidationDetails([
				'Unrecognized key: "extra"',
				'At least one filter is required',
			]),
		).toStrictEqual({
			fieldErrors: [],
			formErrors: [
				'Unrecognized key: "extra"',
				'At least one filter is required',
			],
		});
	});

	it('WHEN there are no details THEN nothing to map', () => {
		expect(parseValidationDetails(undefined)).toStrictEqual({
			fieldErrors: [],
			formErrors: [],
		});
	});
});
