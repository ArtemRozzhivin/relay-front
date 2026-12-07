import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import { sessionEnded, type SessionEndReason } from '@/shared/api';

import type { SessionStatus, Viewer } from './session';

export type SessionState = {
	status: SessionStatus;
	viewer: Viewer | null;
	endReason: SessionEndReason | null;
	rememberedEmail: string | null;
};

export const initialSessionState: SessionState = {
	status: 'unknown',
	viewer: null,
	endReason: null,
	rememberedEmail: null,
};

function toViewer(
	{ id, email, role }: Viewer,
	createdAt: string | undefined,
): Viewer {
	return createdAt === undefined
		? { id, email, role }
		: { id, email, role, createdAt };
}

// The first reason stays: a broadcast and a refresh's 401 can land in either order.
function endSession(state: SessionState, reason: SessionEndReason | null) {
	if (state.status === 'signed-out') return;

	state.status = 'signed-out';
	state.viewer = null;
	state.endReason = reason;
}

export const sessionSlice = createSlice({
	name: 'session',
	initialState: initialSessionState,
	reducers: {
		signedIn(state, action: PayloadAction<Viewer>) {
			const viewer = action.payload;
			const kept =
				state.viewer?.id === viewer.id ? state.viewer.createdAt : undefined;

			state.status = 'signed-in';
			state.viewer = toViewer(viewer, viewer.createdAt ?? kept);
			state.endReason = null;
			state.rememberedEmail = null;
		},
		signedOut(state) {
			endSession(state, null);
			// An end event that landed just before (a refresh's 401) must not show "session ended".
			state.endReason = null;
		},
		startupUnavailable(state) {
			if (state.status !== 'unknown' && state.status !== 'unavailable') return;

			state.status = 'unavailable';
		},
		emailRemembered(state, action: PayloadAction<string>) {
			state.rememberedEmail = action.payload;
			// /login would show "Your session has ended" beside "Your account is ready".
			state.endReason = null;
		},
	},
	extraReducers: (builder) => {
		builder.addCase(sessionEnded, (state, action) => {
			endSession(state, action.payload.reason);
		});
	},
});

export const { signedIn, signedOut, startupUnavailable, emailRemembered } =
	sessionSlice.actions;

export const sessionReducer = sessionSlice.reducer;

// `entities` can't import `RootState`; the key must match the root reducer's.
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
