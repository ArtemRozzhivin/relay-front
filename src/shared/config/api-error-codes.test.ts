import { describe, expect, it } from 'vitest';

import {
	API_ERROR_CODES,
	CAP_ERROR_CODES,
	FRAMEWORK_ERROR_CODES,
	isApiErrorCode,
	isCapErrorCode,
} from './api-error-codes';

const API_MD_CODES = [
	'VALIDATION_FAILED',
	'BAD_REQUEST',
	'IDEMPOTENCY_KEY_REQUIRED',
	'IDEMPOTENCY_KEY_RESERVED',
	'UNAUTHORIZED',
	'INVALID_CREDENTIALS',
	'INVALID_REFRESH_TOKEN',
	'FORBIDDEN',
	'API_KEY_NOT_ALLOWED',
	'API_KEY_SCOPE_MISSING',
	'API_KEYS_DISABLED',
	'API_KEY_DISABLED',
	'NOT_FOUND',
	'JOB_NOT_FOUND',
	'PIPELINE_NOT_FOUND',
	'ERROR_REPORT_NOT_FOUND',
	'API_KEY_NOT_FOUND',
	'EMAIL_ALREADY_REGISTERED',
	'JOB_NOT_DEAD_LETTERED',
	'JOB_ALREADY_FINISHED',
	'JOB_NOT_CANCELLABLE',
	'PAYLOAD_TOO_LARGE',
	'UNSUPPORTED_MEDIA_TYPE',
	'IDEMPOTENCY_KEY_REUSED',
	'UPLOAD_NOT_FOUND',
	'TOO_MANY_REQUESTS',
	'TOO_MANY_UNFINISHED_JOBS',
	'TOO_MANY_RUNNING_PIPELINES',
	'TOO_MANY_UPLOADS',
	'TOO_MANY_API_KEYS',
	'INTERNAL_ERROR',
];

const API_MD_BILLING_CODES = [
	'ALREADY_SUBSCRIBED',
	'NO_SUBSCRIPTION',
	'BILLING_DISABLED',
];

describe('API_ERROR_CODES', () => {
	it('WHEN compared with api.md §9 and §10 THEN it holds every code plus SERVICE_UNAVAILABLE, and nothing else', () => {
		expect(Object.values(API_ERROR_CODES).sort()).toStrictEqual(
			[...API_MD_CODES, ...API_MD_BILLING_CODES, 'SERVICE_UNAVAILABLE'].sort(),
		);
	});

	it('WHEN a key is read THEN its value is the same code', () => {
		for (const [key, value] of Object.entries(API_ERROR_CODES)) {
			expect(value).toBe(key);
		}
	});

	it('WHEN a string is checked THEN only known codes pass', () => {
		expect(isApiErrorCode('JOB_NOT_FOUND')).toBe(true);
		expect(isApiErrorCode('SOMETHING_NEW')).toBe(false);
		expect(isApiErrorCode('toString')).toBe(false);
		expect(isApiErrorCode(undefined)).toBe(false);
	});
});

describe('CAP_ERROR_CODES', () => {
	it('WHEN read THEN they are the four caps on an account', () => {
		expect([...CAP_ERROR_CODES].sort()).toStrictEqual([
			'TOO_MANY_API_KEYS',
			'TOO_MANY_RUNNING_PIPELINES',
			'TOO_MANY_UNFINISHED_JOBS',
			'TOO_MANY_UPLOADS',
		]);
	});

	it('WHEN the rate limit is checked THEN it is not a cap', () => {
		expect(isCapErrorCode('TOO_MANY_UPLOADS')).toBe(true);
		expect(isCapErrorCode('TOO_MANY_REQUESTS')).toBe(false);
	});
});

describe('FRAMEWORK_ERROR_CODES', () => {
	it('WHEN read THEN every member is a known code and no cap', () => {
		for (const code of FRAMEWORK_ERROR_CODES) {
			expect(isApiErrorCode(code)).toBe(true);
			expect(isCapErrorCode(code)).toBe(false);
		}
	});
});
