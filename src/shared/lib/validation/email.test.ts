import { describe, expect, it } from 'vitest';

import { emailSchema } from './email';

describe('emailSchema', () => {
	it('WHEN the email has spaces and capitals THEN it is trimmed and lower-cased (M6)', () => {
		expect(emailSchema.parse('  Bob.Smith@Example.COM ')).toBe(
			'bob.smith@example.com',
		);
	});

	it('WHEN the email is empty or blank THEN "Enter your email address."', () => {
		const result = emailSchema.safeParse('   ');

		expect(result.success).toBe(false);
		expect(result.error?.issues.map((issue) => issue.message)).toStrictEqual([
			'Enter your email address.',
		]);
	});

	it('WHEN the email is not valid THEN "Enter a valid email address."', () => {
		const result = emailSchema.safeParse('bob');

		expect(result.success).toBe(false);
		expect(result.error?.issues.map((issue) => issue.message)).toStrictEqual([
			'Enter a valid email address.',
		]);
	});
});
