import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import { sessionEnded, type SessionEndReason } from '@/shared/api';

import type { SessionStatus, Viewer } from './session';

/**
 * The session as the store holds it (`docs/specs/session.md` → States &
 * transitions). Never the access token: that lives only in the token holder
 * of `@/shared/api` (SESSION-01).
 */
export type SessionState = {
	status: SessionStatus;
	/** Set exactly while `signed-in`. */
	viewer: Viewer | null;
	/**
	 * Why the session ended on its own; `null` after any sign-out by the user,
	 * after a start-up that found no session, and while signed in. Once signed
	 * out, a later end event keeps the first reason; a sign-out clears it.
	 * `expired` makes the sign-in page say "Your session has ended. Please sign
	 * in again."
	 */
	endReason: SessionEndReason | null;
	/**
	 * The email a registration just used, for the sign-in form to prefill when
	 * the automatic sign-in after it failed. In memory only; the next sign-in
	 * clears it.
	 */
	rememberedEmail: string | null;
};

export const initialSessionState: SessionState = {
	status: 'unknown',
	viewer: null,
	endReason: null,
	rememberedEmail: null,
};

// Only the viewer's own fields: a sign-in's `User` also carries `updatedAt`,
// which nothing reads, and an absent `createdAt` stays absent, not `undefined`.
function toViewer(
	{ id, email, role }: Viewer,
	createdAt: string | undefined,
): Viewer {
	return createdAt === undefined
		? { id, email, role }
		: { id, email, role, createdAt };
}

// Every way into `signed-out`. The first reason stays: once signed out, a later
// end event (a broadcast landing after the refresh's 401, or the other way
// round) changes nothing (`docs/specs/session.md` → Failure & edge cases).
function endSession(state: SessionState, reason: SessionEndReason | null) {
	if (state.status === 'signed-out') return;

	state.status = 'signed-out';
	state.viewer = null;
	state.endReason = reason;
}

/**
 * The tab's session status, viewer, end reason and remembered email (C7, L11).
 * Registered as `session` in the root reducer (F1.10); read it with the
 * selectors below.
 */
export const sessionSlice = createSlice({
	name: 'session',
	initialState: initialSessionState,
	reducers: {
		/**
		 * A session: the start-up refresh, Retry, any later refresh (the gate
		 * hears every new token), or a sign-in with the API's full `User`. For
		 * the same user id `email` and `role` follow the payload and `createdAt`
		 * is kept unless the payload brings one; another id replaces the viewer
		 * whole. Clears `endReason` and `rememberedEmail`.
		 */
		signedIn(state, action: PayloadAction<Viewer>) {
			const viewer = action.payload;
			const kept =
				state.viewer?.id === viewer.id ? state.viewer.createdAt : undefined;

			state.status = 'signed-in';
			state.viewer = toViewer(viewer, viewer.createdAt ?? kept);
			state.endReason = null;
			state.rememberedEmail = null;
		},
		/**
		 * No session, with no message: the start-up refresh answered
		 * `'signed-out'`, or the user signed out here. Already signed out: only
		 * the reason is cleared.
		 */
		signedOut(state) {
			endSession(state, null);
			// The user asked for this: an end event that landed just before (a
			// refresh's 401 inside the same lock) must not show "session ended".
			state.endReason = null;
		},
		/**
		 * The start-up refresh, or its Retry, got no usable answer. Only from
		 * `unknown` or `unavailable`: a signed-in tab stays signed in when a
		 * refresh fails (SESSION-17), and a signed-out one stays signed out.
		 */
		startupUnavailable(state) {
			if (state.status !== 'unknown' && state.status !== 'unavailable') return;

			state.status = 'unavailable';
		},
		/** Register succeeded: the sign-in form prefills this if the sign-in after it fails. */
		emailRemembered(state, action: PayloadAction<string>) {
			state.rememberedEmail = action.payload;
		},
	},
	extraReducers: (builder) => {
		// A session that ended on its own (`@/shared/api` can't import this
		// slice, so the base query and the gate dispatch the shared action).
		builder.addCase(sessionEnded, (state, action) => {
			endSession(state, action.payload.reason);
		});
	},
});

export const { signedIn, signedOut, startupUnavailable, emailRemembered } =
	sessionSlice.actions;

export const sessionReducer = sessionSlice.reducer;

/**
 * The part of the root state these selectors read, typed by the slice's own
 * shape: `entities` can't import `RootState` from `app`. The key must match
 * the one in `src/app/store/root-reducer.ts` (`session`).
 */
export type WithSessionState = { session: SessionState };

export const selectSession = (state: WithSessionState): SessionState =>
	state.session;

export const selectSessionStatus = (state: WithSessionState): SessionStatus =>
	state.session.status;

export const selectIsSignedIn = (state: WithSessionState): boolean =>
	state.session.status === 'signed-in';

export const selectViewer = (state: WithSessionState): Viewer | null =>
	state.session.viewer;

export const selectSessionEndReason = (
	state: WithSessionState,
): SessionEndReason | null => state.session.endReason;

export const selectRememberedEmail = (state: WithSessionState): string | null =>
	state.session.rememberedEmail;
