import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export const SOCKET_STATUSES = [
	'idle',
	'connecting',
	'live',
	'reconnecting',
	'offline',
] as const;

export type SocketStatus = (typeof SOCKET_STATUSES)[number];

export type SocketStatusState = {
	status: SocketStatus;
	since: number | null;
};

export type SocketConditions = {
	online: boolean;
	wasLive: boolean;
	offlineMarkPassed: boolean;
};

type Stamped<T = object> = T & { at: number };

const initialState: SocketStatusState = { status: 'idle', since: null };

export function deriveSocketStatus(
	conditions: SocketConditions,
): Exclude<SocketStatus, 'idle' | 'live'> {
	if (!conditions.online || conditions.offlineMarkPassed) return 'offline';

	return conditions.wasLive ? 'reconnecting' : 'connecting';
}

function moveTo(
	state: SocketStatusState,
	status: SocketStatus,
	at: number,
): void {
	if (state.status === status) return;

	state.status = status;
	state.since = at;
}

const stamp = () => ({ payload: { at: Date.now() } });
const stampWith = (conditions: SocketConditions) => ({
	payload: { ...conditions, at: Date.now() },
});

// Only socketCreated leaves idle, so a late event from a disposed socket changes nothing.
export const socketStatusSlice = createSlice({
	name: 'socketStatus',
	initialState,
	reducers: {
		socketCreated: {
			reducer(state, action: PayloadAction<Stamped>) {
				moveTo(state, 'connecting', action.payload.at);
			},
			prepare: stamp,
		},
		socketConnected: {
			reducer(state, action: PayloadAction<Stamped>) {
				if (state.status === 'idle') return;

				moveTo(state, 'live', action.payload.at);
			},
			prepare: stamp,
		},
		socketDisconnected: {
			reducer(state, action: PayloadAction<Stamped<SocketConditions>>) {
				if (state.status === 'idle') return;

				moveTo(state, deriveSocketStatus(action.payload), action.payload.at);
			},
			prepare: stampWith,
		},
		socketStatusRederived: {
			reducer(state, action: PayloadAction<Stamped<SocketConditions>>) {
				if (state.status === 'idle' || state.status === 'live') return;

				moveTo(state, deriveSocketStatus(action.payload), action.payload.at);
			},
			prepare: stampWith,
		},
		socketReconnectFailed: {
			reducer(state, action: PayloadAction<Stamped>) {
				if (state.status === 'idle' || state.status === 'live') return;

				moveTo(state, 'offline', action.payload.at);
			},
			prepare: stamp,
		},
		socketClosed: {
			reducer(state, action: PayloadAction<Stamped>) {
				moveTo(state, 'idle', action.payload.at);
			},
			prepare: stamp,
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

export const selectSocketStatusSince = (
	state: SocketStatusRootState,
): number | null => state.socketStatus.since;
