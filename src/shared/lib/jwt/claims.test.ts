import { describe, expect, it } from 'vitest';

import { adminViewer, fakeAccessToken } from '@/__tests__/fixtures';

import { authUserFromToken, readNumericClaim } from './claims';

describe('authUserFromToken', () => {
	it('WHEN the token names a user THEN id from sub, email and role', () => {
		const admin = adminViewer();

		expect(
			authUserFromToken(
				fakeAccessToken({ sub: admin.id, email: admin.email, role: 'ADMIN' }),
			),
		).toStrictEqual({ id: admin.id, email: admin.email, role: 'ADMIN' });
	});

	it.each([
		['not a JWT', 'not-a-jwt'],
		['no sub', fakeAccessToken({ sub: '' })],
		['no email', fakeAccessToken({ email: '' })],
		[
			'a role Relay has no such thing as',
			fakeAccessToken({ role: 'OWNER' as 'ADMIN' }),
		],
	])('WHEN the token has %s THEN null', (_label, token) => {
		expect(authUserFromToken(token)).toBeNull();
	});
});

describe('readNumericClaim', () => {
	it('WHEN the claim is a finite number THEN it is read', () => {
		expect(readNumericClaim({ exp: 1_796_000_900 }, 'exp')).toBe(1_796_000_900);
	});

	it.each([
		['missing', {}],
		['a numeric string', { exp: '1796000900' }],
		['not finite', { exp: Number.POSITIVE_INFINITY }],
		['NaN', { exp: Number.NaN }],
	])('WHEN the claim is %s THEN null', (_label, claims) => {
		expect(readNumericClaim(claims, 'exp')).toBeNull();
	});
});
