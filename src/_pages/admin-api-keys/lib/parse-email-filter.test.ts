import { describe, expect, it } from 'vitest';

import { parseEmailFilter } from './parse-email-filter';

describe('parseEmailFilter', () => {
	it.each([[null], [''], ['   ']])(
		'WHEN the email is %j THEN there is no email filter',
		(text) => {
			expect(parseEmailFilter(text)).toStrictEqual({ kind: 'none' });
		},
	);

	it('WHEN the email is a whole address THEN it filters by that address, trimmed and lower-cased', () => {
		expect(parseEmailFilter(' Bob@Example.com ')).toStrictEqual({
			kind: 'valid',
			email: 'bob@example.com',
		});
	});

	it.each([['bob'], ['bob@'], ['example.com']])(
		'WHEN the email is the partial address %j THEN it is invalid, with the message to show, never "no filter"',
		(text) => {
			expect(parseEmailFilter(text)).toStrictEqual({
				kind: 'invalid',
				message: 'Enter a valid email address.',
			});
		},
	);
});
