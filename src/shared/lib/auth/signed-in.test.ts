import { describe, expect, it } from 'vitest';

import { readSignedIn } from './signed-in';

const USER = {
	id: '0f6b9a2e-6c1d-4e8f-9a0b-1c2d3e4f5a6b',
	email: 'seller@example.com',
	role: 'USER',
} as const;

describe('readSignedIn', () => {
	it('WHEN the body holds an access token and a user with a known role THEN both are read', () => {
		expect(readSignedIn({ accessToken: 'a.b.c', user: USER })).toStrictEqual({
			accessToken: 'a.b.c',
			user: USER,
		});
	});

	it('WHEN the user carries createdAt and fields the type leaves out THEN the user comes back as sent', () => {
		const user = {
			...USER,
			role: 'ADMIN',
			createdAt: '2026-11-20T08:15:00.000Z',
			updatedAt: '2026-11-21T08:15:00.000Z',
		};

		expect(readSignedIn({ accessToken: 'a.b.c', user })?.user).toStrictEqual(
			user,
		);
	});

	it.each([
		['not an object', null],
		['an array', [USER]],
		['no access token', { user: USER }],
		['an empty access token', { accessToken: '', user: USER }],
		['no user', { accessToken: 'a.b.c' }],
		['a user that is not an object', { accessToken: 'a.b.c', user: 'USER' }],
		['an empty id', { accessToken: 'a.b.c', user: { ...USER, id: '' } }],
		['no email', { accessToken: 'a.b.c', user: { ...USER, email: undefined } }],
		[
			'a role Relay has no such thing as',
			{ accessToken: 'a.b.c', user: { ...USER, role: 'OWNER' } },
		],
		['no role', { accessToken: 'a.b.c', user: { id: USER.id, email: 'y' } }],
		[
			'a createdAt that is not text',
			{ accessToken: 'a.b.c', user: { ...USER, createdAt: 1_764_892_800 } },
		],
	])('WHEN the body has %s THEN null', (_label, body) => {
		expect(readSignedIn(body)).toBeNull();
	});
});
