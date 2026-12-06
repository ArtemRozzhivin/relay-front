// Session fixtures: the viewer, a fake access token, the session handlers'
// answer, and the data of the API's own login and register answers, shaped
// like the answers captured at F0.6 (`login.json`, `register.json`). Every
// address is `example.com`, every token is made up and unsigned. Types only,
// so this file loads no app code.
import type { Viewer } from '@/entities/session';

import type { AuthUser, SignedIn } from '@/shared/types';

import { FIXTURE_EMAIL, FIXTURE_TIMES, FIXTURE_USER_ID } from './ids';

/**
 * The API's `User`: the `data` of `POST /auth/register` and the `user` of
 * `POST /auth/login`. No entity names it yet (F2.1, F2.2): typed here from
 * C1's `AuthUser` plus the two timestamps the API sends.
 */
export type RelayUser = AuthUser & { createdAt: string; updatedAt: string };

/** The `data` of the API's `POST /auth/login`: the refresh token included. */
export type RelayLogin = {
	user: RelayUser;
	accessToken: string;
	refreshToken: string;
};

/** The claims of Relay's access token (`sub`, `email`, `role`, `iat`, `exp`). */
export type FakeTokenClaims = {
	sub: string;
	email: string;
	role: AuthUser['role'];
	/** Seconds since the epoch. */
	iat: number;
	/** Seconds since the epoch. */
	exp: number;
};

// The API's default access-token lifetime: 15 minutes.
const ACCESS_TOKEN_SECONDS = 900;

const base64Url = (text: string): string =>
	btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/**
 * The signed-in viewer as a reload or a refresh knows it: `{ id, email,
 * role }` from the token, no `createdAt` (M7). Add `createdAt` for the state
 * right after a sign-in.
 *
 * @param fixture - Any field to set; set fields win.
 */
export function viewer(fixture: Partial<Viewer> = {}): Viewer {
	return {
		id: FIXTURE_USER_ID,
		email: FIXTURE_EMAIL,
		role: 'USER',
		...fixture,
	};
}

/** An operator: `viewer({ role: 'ADMIN' })` with its own address. */
export function adminViewer(fixture: Partial<Viewer> = {}): Viewer {
	return viewer({ email: 'operator@example.com', role: 'ADMIN', ...fixture });
}

/**
 * A JWT-shaped access token whose payload `decodeJwtPayload` reads, with a
 * fake signature nothing checks. `iat` is now and `exp` 15 minutes later
 * unless given, so it follows fake timers.
 *
 * @param claims - Claims to set; `sub`, `email` and `role` default to the
 *   fixture viewer's.
 */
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

/**
 * What the session handlers (`/api/session/login`, `/refresh`) answer on
 * success, bare (L6): a token for `user` and the user.
 *
 * @param user - The viewer to sign in; the fixture viewer by default. Give a
 *   `createdAt` for a sign-in's answer, none for a refresh's.
 */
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

/**
 * The API's `User` (`POST /auth/register`'s `data`).
 *
 * @param fixture - Any field to set; set fields win.
 */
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

/**
 * The API's `POST /auth/login` `data`: the user, an access token for it and
 * a refresh token (made up), for the session handlers' tests (F2.1).
 *
 * @param user - The account signing in.
 */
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
