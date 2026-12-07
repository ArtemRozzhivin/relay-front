import { describe, expect, it } from 'vitest';

import { adminViewer, fakeAccessToken } from '@/__tests__/fixtures';

import { viewerFromToken } from './viewer-from-token';

describe('viewerFromToken', () => {
	it('WHEN the token names a user THEN id from sub, email and role', () => {
		const admin = adminViewer();

		expect(
			viewerFromToken(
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
		expect(viewerFromToken(token)).toBeNull();
	});
});
