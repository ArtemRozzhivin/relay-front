import { describe, expect, it } from 'vitest';

import { createApiKeySchema } from './create-api-key.schema';

function messagesFor(values: unknown): Record<string, string[]> {
	const result = createApiKeySchema.safeParse(values);
	if (result.success) return {};

	const messages: Record<string, string[]> = {};
	for (const issue of result.error.issues) {
		const path = issue.path.join('.');
		(messages[path] ??= []).push(issue.message);
	}
	return messages;
}

describe('createApiKeySchema', () => {
	it('WHEN the name has spaces around it THEN it is trimmed', () => {
		expect(
			createApiKeySchema.parse({ name: '  Shop sync  ', scopes: ['read'] }),
		).toStrictEqual({ name: 'Shop sync', scopes: ['read'] });
	});

	it.each([[''], ['   ']])(
		'WHEN the name is %j THEN "Enter a name."',
		(name) => {
			expect(messagesFor({ name, scopes: ['read'] })).toStrictEqual({
				name: ['Enter a name.'],
			});
		},
	);

	it('WHEN the name is 100 characters after trimming THEN it passes', () => {
		const name = 'a'.repeat(100);

		expect(
			createApiKeySchema.parse({ name: ` ${name} `, scopes: ['write'] }),
		).toStrictEqual({ name, scopes: ['write'] });
	});

	it('WHEN the name is 101 characters THEN "Use 100 characters or fewer."', () => {
		expect(
			messagesFor({ name: 'a'.repeat(101), scopes: ['read'] }),
		).toStrictEqual({ name: ['Use 100 characters or fewer.'] });
	});

	it('WHEN no scope is chosen THEN "Choose at least one scope."', () => {
		expect(messagesFor({ name: 'Shop sync', scopes: [] })).toStrictEqual({
			scopes: ['Choose at least one scope.'],
		});
	});

	it('WHEN a scope is not read or write THEN it is refused', () => {
		expect(
			createApiKeySchema.safeParse({ name: 'Shop sync', scopes: ['admin'] })
				.success,
		).toBe(false);
	});
});
