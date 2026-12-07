import { configureStore, type UnknownAction } from '@reduxjs/toolkit';
import { describe, expect, it } from 'vitest';

import { sessionEnded } from '@/shared/api';

import type { Viewer } from './session';
import {
	emailRemembered,
	initialSessionState,
	selectIsSignedIn,
	selectRememberedEmail,
	selectSession,
	selectSessionEndReason,
	selectSessionStatus,
	selectViewer,
	sessionReducer,
	type SessionState,
	signedIn,
	signedOut,
	startupUnavailable,
} from './session.slice';

const USER_ID = '0f6b9a2e-6c1d-4e8f-9a0b-1c2d3e4f5a6b';
const OTHER_ID = '9d1c3b7a-2e4f-4a6b-8c0d-1e2f3a4b5c6d';

const FROM_TOKEN: Viewer = {
	id: USER_ID,
	email: 'seller@example.com',
	role: 'USER',
};

const SIGN_IN_USER = {
	...FROM_TOKEN,
	createdAt: '2026-11-20T08:15:00.000Z',
	updatedAt: '2026-11-20T08:15:00.000Z',
};

function run(...actions: UnknownAction[]): SessionState {
	return actions.reduce<SessionState>(
		(state, action) => sessionReducer(state, action),
		initialSessionState,
	);
}

function state(overrides: Partial<SessionState>): SessionState {
	return { ...initialSessionState, ...overrides };
}

const SIGNED_IN = state({
	status: 'signed-in',
	viewer: { ...FROM_TOKEN, createdAt: SIGN_IN_USER.createdAt },
});

describe('session slice — docs/specs/session.md → States & transitions', () => {
	it('WHEN the page loads THEN the status is unknown, with no viewer, reason or email', () => {
		expect(sessionReducer(undefined, { type: '@@INIT' })).toStrictEqual({
			status: 'unknown',
			viewer: null,
			endReason: null,
			rememberedEmail: null,
		});
	});

	describe.each<[string, SessionState]>([
		['unknown', initialSessionState],
		['unavailable', state({ status: 'unavailable' })],
	])('from %s', (_, from) => {
		it('WHEN the refresh gives a session THEN signed-in with the viewer from the token, no createdAt', () => {
			expect(sessionReducer(from, signedIn(FROM_TOKEN))).toStrictEqual(
				state({ status: 'signed-in', viewer: FROM_TOKEN }),
			);
		});

		it("WHEN the refresh gives 'signed-out' THEN signed-out with no endReason (no message)", () => {
			expect(sessionReducer(from, signedOut())).toStrictEqual(
				state({ status: 'signed-out' }),
			);
		});

		it("WHEN the refresh gives 'unavailable' THEN unavailable (Can't reach Relay, never the sign-in page)", () => {
			expect(sessionReducer(from, startupUnavailable())).toStrictEqual(
				state({ status: 'unavailable' }),
			);
		});
	});

	it('WHEN a sign-in succeeds from signed-out THEN signed-in with the full User, and the reason and email cleared', () => {
		const from = state({
			status: 'signed-out',
			endReason: 'expired',
			rememberedEmail: 'seller@example.com',
		});

		expect(sessionReducer(from, signedIn(SIGN_IN_USER))).toStrictEqual(
			state({
				status: 'signed-in',
				viewer: {
					id: USER_ID,
					email: 'seller@example.com',
					role: 'USER',
					createdAt: SIGN_IN_USER.createdAt,
				},
			}),
		);
	});

	it('WHEN a refresh gives a session for the same user id THEN email and role are updated and createdAt is kept', () => {
		const next = sessionReducer(
			SIGNED_IN,
			signedIn({ id: USER_ID, email: 'renamed@example.com', role: 'ADMIN' }),
		);

		expect(next).toStrictEqual(
			state({
				status: 'signed-in',
				viewer: {
					id: USER_ID,
					email: 'renamed@example.com',
					role: 'ADMIN',
					createdAt: SIGN_IN_USER.createdAt,
				},
			}),
		);
	});

	it('WHEN a refresh gives a session for another user id THEN the viewer is replaced whole, the old createdAt dropped', () => {
		const other: Viewer = {
			id: OTHER_ID,
			email: 'other@example.com',
			role: 'USER',
		};

		expect(sessionReducer(SIGNED_IN, signedIn(other)).viewer).toStrictEqual(
			other,
		);
	});

	it("WHEN a refresh gives 'unavailable' while signed in THEN the tab stays signed in", () => {
		expect(sessionReducer(SIGNED_IN, startupUnavailable())).toStrictEqual(
			SIGNED_IN,
		);
	});

	it("WHEN a refresh gives 'signed-out' while signed in (sessionEnded expired) THEN signed-out with expired, no viewer", () => {
		expect(
			sessionReducer(SIGNED_IN, sessionEnded({ reason: 'expired' })),
		).toStrictEqual(state({ status: 'signed-out', endReason: 'expired' }));
	});

	it('WHEN the user signs out THEN signed-out with no endReason, no viewer', () => {
		expect(sessionReducer(SIGNED_IN, signedOut())).toStrictEqual(
			state({ status: 'signed-out' }),
		);
	});

	it('WHEN another tab broadcasts signed-out (sessionEnded signed-out-elsewhere) THEN signed-out with that reason', () => {
		expect(
			sessionReducer(
				SIGNED_IN,
				sessionEnded({ reason: 'signed-out-elsewhere' }),
			),
		).toStrictEqual(
			state({ status: 'signed-out', endReason: 'signed-out-elsewhere' }),
		);
	});

	it.each<[string, UnknownAction, UnknownAction, string]>([
		[
			'the broadcast lands first',
			sessionEnded({ reason: 'signed-out-elsewhere' }),
			sessionEnded({ reason: 'expired' }),
			'signed-out-elsewhere',
		],
		[
			'the refresh’s 401 lands first',
			sessionEnded({ reason: 'expired' }),
			sessionEnded({ reason: 'signed-out-elsewhere' }),
			'expired',
		],
	])(
		'WHEN two end events race and %s THEN the first reason stays',
		(_, first, second, reason) => {
			const afterFirst = sessionReducer(SIGNED_IN, first);

			expect(sessionReducer(afterFirst, second)).toStrictEqual(afterFirst);
			expect(afterFirst.endReason).toBe(reason);
		},
	);

	it('WHEN the user signs out right after the session ended THEN signed-out with no endReason', () => {
		expect(
			run(
				signedIn(FROM_TOKEN),
				sessionEnded({ reason: 'expired' }),
				signedOut(),
			),
		).toStrictEqual(state({ status: 'signed-out', endReason: null }));
	});

	it('WHEN register succeeds while signed out THEN still signed-out, with the email remembered', () => {
		expect(run(signedOut(), emailRemembered('new@example.com'))).toStrictEqual(
			state({ status: 'signed-out', rememberedEmail: 'new@example.com' }),
		);
	});

	it.each(['expired', 'signed-out-elsewhere'] as const)(
		"WHEN register's sign-in fails after the session ended (%s) THEN the email is remembered and the endReason cleared, so /login shows only the account-ready notice",
		(reason) => {
			expect(
				run(
					signedIn(FROM_TOKEN),
					sessionEnded({ reason }),
					emailRemembered('new@example.com'),
				),
			).toStrictEqual(
				state({ status: 'signed-out', rememberedEmail: 'new@example.com' }),
			);
		},
	);

	it('WHEN the start-up Retry fails again after a sign-out elsewhere THEN the tab stays signed out', () => {
		const from = state({
			status: 'signed-out',
			endReason: 'signed-out-elsewhere',
		});

		expect(sessionReducer(from, startupUnavailable())).toStrictEqual(from);
	});

	it('WHEN a session ends while the start-up page shows "Can\'t reach Relay" THEN signed-out with its reason', () => {
		expect(
			run(
				startupUnavailable(),
				sessionEnded({ reason: 'signed-out-elsewhere' }),
			),
		).toStrictEqual(
			state({ status: 'signed-out', endReason: 'signed-out-elsewhere' }),
		);
	});

	describe('the sign-in and the gate both dispatch signedIn for one new token (session.md §4)', () => {
		it('WHEN the gate’s decoded viewer comes first THEN the sign-in’s full User adds createdAt', () => {
			expect(
				run(signedOut(), signedIn(FROM_TOKEN), signedIn(SIGN_IN_USER)).viewer,
			).toStrictEqual({ ...FROM_TOKEN, createdAt: SIGN_IN_USER.createdAt });
		});

		it('WHEN the sign-in’s full User comes first THEN the decoded viewer keeps createdAt', () => {
			expect(
				run(signedOut(), signedIn(SIGN_IN_USER), signedIn(FROM_TOKEN)).viewer,
			).toStrictEqual({ ...FROM_TOKEN, createdAt: SIGN_IN_USER.createdAt });
		});
	});
});

describe('session selectors, typed on { session }', () => {
	it('WHEN the slice sits under `session` in a store THEN each selector reads its field', () => {
		const store = configureStore({ reducer: { session: sessionReducer } });

		store.dispatch(signedOut());
		store.dispatch(emailRemembered('seller@example.com'));
		store.dispatch(signedIn(SIGN_IN_USER));
		store.dispatch(sessionEnded({ reason: 'expired' }));
		const root = store.getState();

		expect(selectSession(root)).toBe(root.session);
		expect(selectSessionStatus(root)).toBe('signed-out');
		expect(selectIsSignedIn(root)).toBe(false);
		expect(selectViewer(root)).toBeNull();
		expect(selectSessionEndReason(root)).toBe('expired');
		expect(selectRememberedEmail(root)).toBeNull();
	});

	it('WHEN signed in THEN the viewer is readable and isSignedIn is true', () => {
		const root = { session: SIGNED_IN };

		expect(selectIsSignedIn(root)).toBe(true);
		expect(selectViewer(root)).toStrictEqual(SIGNED_IN.viewer);
		expect(selectSessionEndReason(root)).toBeNull();
	});
});
