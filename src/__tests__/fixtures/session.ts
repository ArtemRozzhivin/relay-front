import type { Viewer } from '@/entities/session';

import type { AuthUser, SignedIn } from '@/shared/types';

import { FIXTURE_EMAIL, FIXTURE_TIMES, FIXTURE_USER_ID } from './ids';

export type RelayUser = AuthUser & { createdAt: string; updatedAt: string };

export type RelayLogin = {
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

	return [
		base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' })),
		base64Url(JSON.stringify(payload)),
		'fake-signature',
	].join('.');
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

export function relayLogin(user: RelayUser = relayUser()): RelayLogin {
	return {
		user,
		accessToken: fakeAccessToken({
			sub: user.id,
			email: user.email,
			role: user.role,
		}),
		refreshToken: `${base64Url('{"alg":"HS256","typ":"JWT"}')}.${base64Url(
			JSON.stringify({ sub: user.id, jti: 'fake-refresh' }),
		)}.fake-signature`,
	};
}
