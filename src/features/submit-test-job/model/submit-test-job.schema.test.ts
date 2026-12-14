import { describe, expect, it } from 'vitest';

import {
	chargeJobDefaultValues,
	chargeJobSchema,
	mockJobDefaultValues,
	mockJobSchema,
} from './submit-test-job.schema';

const mockWith = (field: keyof typeof mockJobDefaultValues, value: string) =>
	mockJobSchema.safeParse({ ...mockJobDefaultValues, [field]: value });

const chargeWith = (
	field: keyof typeof chargeJobDefaultValues,
	value: string,
) =>
	chargeJobSchema.safeParse({
		...chargeJobDefaultValues,
		reference: 'order-1',
		[field]: value,
	});

describe('mockJobSchema', () => {
	it('WHEN the defaults are parsed THEN they become numbers', () => {
		expect(mockJobSchema.parse(mockJobDefaultValues)).toStrictEqual({
			durationMs: 5000,
			steps: 10,
			failureRate: 0,
			maxAttempts: 5,
		});
	});

	it.each<[keyof typeof mockJobDefaultValues, string, boolean]>([
		['durationMs', '0', true],
		['durationMs', '60000', true],
		['durationMs', ' 250 ', true],
		['durationMs', '-1', false],
		['durationMs', '60001', false],
		['durationMs', '1.5', false],
		['durationMs', '', false],
		['durationMs', 'abc', false],
		['steps', '1', true],
		['steps', '100', true],
		['steps', '0', false],
		['steps', '101', false],
		['failureRate', '0', true],
		['failureRate', '0.25', true],
		['failureRate', '1', true],
		['failureRate', '0,25', true],
		['failureRate', '0,2,5', false],
		['failureRate', '0.2,5', false],
		['failureRate', '-0.1', false],
		['failureRate', '1.01', false],
		['failureRate', ' ', false],
		['maxAttempts', '1', true],
		['maxAttempts', '20', true],
		['maxAttempts', '1,0', false],
		['maxAttempts', '0', false],
		['maxAttempts', '21', false],
	])('WHEN %s is %j THEN valid is %s', (field, value, valid) => {
		expect(mockWith(field, value).success).toBe(valid);
	});

	it('WHEN the failure rate is typed with a decimal comma THEN it is read as the decimal point', () => {
		expect(
			mockJobSchema.parse({ ...mockJobDefaultValues, failureRate: ' 0,3 ' })
				.failureRate,
		).toBe(0.3);
	});
});

describe('chargeJobSchema', () => {
	it('WHEN the reference has spaces around it THEN they are trimmed', () => {
		expect(
			chargeJobSchema.parse({
				...chargeJobDefaultValues,
				reference: '  order-1  ',
			}),
		).toStrictEqual({
			amountCents: 1999,
			reference: 'order-1',
			delayMs: 0,
			maxAttempts: 5,
		});
	});

	it.each<[keyof typeof chargeJobDefaultValues, string, boolean]>([
		['amountCents', '1', true],
		['amountCents', String(Number.MAX_SAFE_INTEGER), true],
		['amountCents', '0', false],
		['amountCents', '-5', false],
		['amountCents', '19.99', false],
		['amountCents', '9007199254740993', false],
		['reference', 'r'.repeat(200), true],
		['reference', 'r'.repeat(201), false],
		['reference', '', false],
		['reference', '   ', false],
		['delayMs', '0', true],
		['delayMs', '60000', true],
		['delayMs', '60001', false],
		['delayMs', '-1', false],
		['maxAttempts', '20', true],
		['maxAttempts', '21', false],
	])('WHEN %s is %j THEN valid is %s', (field, value, valid) => {
		expect(chargeWith(field, value).success).toBe(valid);
	});
});
