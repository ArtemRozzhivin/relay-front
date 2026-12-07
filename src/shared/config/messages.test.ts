import { describe, expect, it } from 'vitest';

import {
	formatRetryAfter,
	RATE_LIMIT_FALLBACK_MESSAGE,
	rateLimitMessage,
	referenceErrorMessage,
	referenceLabel,
	UNKNOWN_ERROR_MESSAGE,
} from './messages';

describe('formatRetryAfter', () => {
	it('WHEN the wait is 59 s THEN it reads "59 s"', () => {
		expect(formatRetryAfter(59)).toBe('59 s');
	});

	it('WHEN the wait is 3600 s THEN it reads "60 min"', () => {
		expect(formatRetryAfter(3600)).toBe('60 min');
	});

	it('WHEN the wait crosses 120 s THEN seconds turn into whole minutes', () => {
		expect(formatRetryAfter(119)).toBe('119 s');
		expect(formatRetryAfter(120)).toBe('2 min');
	});

	it('WHEN the wait is not a whole unit THEN it rounds up, never shorter than asked', () => {
		expect(formatRetryAfter(7.2)).toBe('8 s');
		expect(formatRetryAfter(121)).toBe('3 min');
		expect(formatRetryAfter(3599)).toBe('60 min');
	});

	it('WHEN the wait is negative or not a number THEN it reads "0 s"', () => {
		expect(formatRetryAfter(-5)).toBe('0 s');
		expect(formatRetryAfter(Number.NaN)).toBe('0 s');
	});
});

describe('rateLimitMessage', () => {
	it('WHEN Retry-After is 7 THEN the copy names 7 s', () => {
		expect(rateLimitMessage(7)).toBe('Too many requests — try again in 7 s.');
	});

	it('WHEN Retry-After is an hour THEN the copy names minutes', () => {
		expect(rateLimitMessage(3600)).toBe(
			'Too many requests — try again in 60 min.',
		);
	});

	it('WHEN there is no usable Retry-After THEN the copy has no number', () => {
		expect(rateLimitMessage(undefined)).toBe(RATE_LIMIT_FALLBACK_MESSAGE);
		expect(rateLimitMessage(null)).toBe(RATE_LIMIT_FALLBACK_MESSAGE);
		expect(rateLimitMessage(0)).toBe(RATE_LIMIT_FALLBACK_MESSAGE);
		expect(rateLimitMessage(Number.NaN)).toBe(RATE_LIMIT_FALLBACK_MESSAGE);
	});
});

describe('referenceErrorMessage', () => {
	it('WHEN a requestId is given THEN the copy carries it as the reference', () => {
		expect(referenceErrorMessage('a71c09f4')).toBe(
			'Something went wrong. Reference: a71c09f4',
		);
		expect(referenceLabel('a71c09f4')).toBe('Reference: a71c09f4');
	});

	it('WHEN the requestId is missing or blank THEN the retry copy is used', () => {
		expect(referenceErrorMessage()).toBe(UNKNOWN_ERROR_MESSAGE);
		expect(referenceErrorMessage('  ')).toBe(UNKNOWN_ERROR_MESSAGE);
	});
});
