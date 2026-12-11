import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export type SocketStatus =
	'idle' | 'connecting' | 'live' | 'reconnecting' | 'offline';

export type SocketStatusState = { status: SocketStatus };

export type SocketConditions = {
	online: boolean;
	wasLive: boolean;
	offlineMarkPassed: boolean;
};

const initialState: SocketStatusState = { status: 'idle' };

export function deriveSocketStatus(
	conditions: SocketConditions,
): Exclude<SocketStatus, 'idle' | 'live'> {
	if (!conditions.online || conditions.offlineMarkPassed) return 'offline';

	return conditions.wasLive ? 'reconnecting' : 'connecting';
}

// Only socketCreated leaves idle, so a late event from a disposed socket changes nothing.
const socketStatusSlice = createSlice({
	name: 'socketStatus',
	initialState,
	reducers: {
		socketCreated(state) {
			state.status = 'connecting';
		},
		socketConnected(state) {
			if (state.status === 'idle') return;

			state.status = 'live';
		},
		socketDisconnected(state, action: PayloadAction<SocketConditions>) {
			if (state.status === 'idle') return;

			state.status = deriveSocketStatus(action.payload);
		},
		socketStatusRederived(state, action: PayloadAction<SocketConditions>) {
			if (state.status === 'idle' || state.status === 'live') return;

			state.status = deriveSocketStatus(action.payload);
		},
		socketReconnectFailed(state) {
			if (state.status === 'idle' || state.status === 'live') return;

			state.status = 'offline';
		},
		socketClosed(state) {
			state.status = 'idle';
		},
	},
});

export const {
	socketCreated,
	socketConnected,
	socketDisconnected,
	socketStatusRederived,
	socketReconnectFailed,
	socketClosed,
} = socketStatusSlice.actions;

export const socketStatusReducer = socketStatusSlice.reducer;

export type SocketStatusRootState = { socketStatus: SocketStatusState };

export const selectSocketStatus = (
	state: SocketStatusRootState,
): SocketStatus => state.socketStatus.status;
