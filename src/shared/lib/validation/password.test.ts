import { describe, expect, it } from 'vitest';

import { passwordSchema } from './password';

const messages = (value: string) =>
	passwordSchema.safeParse(value).error?.issues.map((issue) => issue.message);

describe('passwordSchema', () => {
	it('WHEN the password has 8 characters THEN it passes unchanged, spaces included', () => {
		expect(passwordSchema.parse(' pass wd')).toBe(' pass wd');
	});

	it('WHEN the password is empty THEN "Enter your password." first', () => {
		expect(messages('')?.[0]).toBe('Enter your password.');
	});

	it('WHEN the password has 7 characters THEN the 8-character rule', () => {
		expect(messages('1234567')).toStrictEqual([
			'Passwords have at least 8 characters.',
		]);
	});
});
