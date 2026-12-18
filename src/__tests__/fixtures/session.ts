import type { Viewer } from '@/entities/session';

import type { AuthUser, SignedIn } from '@/shared/types';

import { FIXTURE_EMAIL, FIXTURE_TIMES, FIXTURE_USER_ID } from './ids';

export type RelayUser = AuthUser & { createdAt: string; updatedAt: string };

export type LoginAnswer = {
	user: RelayUser;
	accessToken: string;
	refreshToken: string;
};

export type FakeTokenClaims = {
	sub: string;
	email: string;
	role: AuthUser['role'];
	iat: number;
	exp: number;
};

const ACCESS_TOKEN_SECONDS = 900;

const base64Url = (text: string): string =>
	btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const fakeJwt = (payload: object): string =>
	[
		base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' })),
		base64Url(JSON.stringify(payload)),
		'fake-signature',
	].join('.');

export function viewer(fixture: Partial<Viewer> = {}): Viewer {
	return {
		id: FIXTURE_USER_ID,
		email: FIXTURE_EMAIL,
		role: 'USER',
		...fixture,
	};
}

export function adminViewer(fixture: Partial<Viewer> = {}): Viewer {
	return viewer({ email: 'operator@example.com', role: 'ADMIN', ...fixture });
}

export function fakeAccessToken(claims: Partial<FakeTokenClaims> = {}): string {
	const iat = claims.iat ?? Math.floor(Date.now() / 1000);
	const payload: FakeTokenClaims = {
		sub: FIXTURE_USER_ID,
		email: FIXTURE_EMAIL,
		role: 'USER',
		iat,
		exp: iat + ACCESS_TOKEN_SECONDS,
		...claims,
	};

	return fakeJwt(payload);
}

export function signedInAnswer(user: Viewer = viewer()): SignedIn {
	return {
		accessToken: fakeAccessToken({
			sub: user.id,
			email: user.email,
			role: user.role,
		}),
		user,
	};
}

export function relayUser(fixture: Partial<RelayUser> = {}): RelayUser {
	return {
		id: FIXTURE_USER_ID,
		email: FIXTURE_EMAIL,
		role: 'USER',
		createdAt: FIXTURE_TIMES.created,
		updatedAt: FIXTURE_TIMES.created,
		...fixture,
	};
}

export function loginAnswer(user: RelayUser = relayUser()): LoginAnswer {
	return {
		user,
		accessToken: fakeAccessToken({
			sub: user.id,
			email: user.email,
			role: user.role,
		}),
		refreshToken: fakeJwt({ sub: user.id, jti: 'fake-refresh' }),
	};
}

export function refreshAnswer({
	accessToken = fakeAccessToken(),
	refreshToken,
}: {
	accessToken?: string;
	refreshToken: string;
}): LoginAnswer {
	return { user: relayUser(), accessToken, refreshToken };
}
