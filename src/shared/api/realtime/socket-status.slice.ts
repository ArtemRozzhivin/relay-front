import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

/** The five connection states, in the order a socket usually meets them. */
export const SOCKET_STATUSES = [
	'idle',
	'connecting',
	'live',
	'reconnecting',
	'offline',
] as const;

/**
 * The tab's socket connection (`docs/specs/realtime.md` §2, SHELL-02). The
 * header's badge shows **Live**, **Reconnecting…** and **Offline**, and
 * nothing for `idle` (no socket) or `connecting` (its first connection).
 */
export type SocketStatus = (typeof SOCKET_STATUSES)[number];

export type SocketStatusState = {
	status: SocketStatus;
	/**
	 * When `status` last changed, in ms since the epoch on the browser's
	 * clock; `null` until the first change.
	 */
	since: number | null;
};

/**
 * What a status that isn't `live` is derived from. Reducers can't read
 * `navigator` or a clock, so the realtime provider (F3.4), which holds the
 * socket and the timer, reads these and sends them.
 */
export type SocketConditions = {
	/** `navigator.onLine` now. */
	online: boolean;
	/** This socket has been live at least once (its `connect` fired). */
	wasLive: boolean;
	/**
	 * `OFFLINE_AFTER_MS` (30 s) have passed since the socket was last live,
	 * or since it was created if it never was. The provider starts this timer
	 * on creation and on every `disconnect`, and clears it on `connect`.
	 */
	offlineMarkPassed: boolean;
};

type Stamped<T = object> = T & { at: number };

const initialState: SocketStatusState = { status: 'idle', since: null };

/**
 * The status while the socket isn't live: derived from the conditions, never
 * stacked on the previous status (`docs/specs/realtime.md` §2).
 *
 * @returns `offline` when the browser is offline or the 30 s mark has passed;
 *   else `reconnecting` if the socket has been live before, `connecting` if
 *   not.
 */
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
	// `since` dates the status, not the event: an event that leaves it as it
	// is keeps the moment it was entered.
	if (state.status === status) return;

	state.status = status;
	state.since = at;
}

// Reducers stay pure: the moment comes in the payload, stamped by `prepare`.
const stamp = () => ({ payload: { at: Date.now() } });
const stampWith = (conditions: SocketConditions) => ({
	payload: { ...conditions, at: Date.now() },
});

/**
 * The connection status slice, registered as `socketStatus` (F1.10). Its
 * actions are the rows of the state table in `docs/specs/realtime.md`
 * (States & transitions); the realtime provider (F3.4) dispatches them and
 * the badge (F2.6) reads `selectSocketStatus`.
 *
 * - `socketCreated()` — a socket was created: the session became
 *   `signed-in`, or a refresh answered another user id. Any → `connecting`.
 * - `socketConnected()` — the socket's `connect`. `connecting`,
 *   `reconnecting`, `offline` → `live`.
 * - `socketDisconnected(conditions)` — the socket's `disconnect`, whatever
 *   the reason. `live` → derived: `reconnecting`, or `offline` when the
 *   browser is. After our own `disconnect()` the status is already `idle`
 *   and stays so.
 * - `socketStatusRederived(conditions)` — any `connect_error`, the
 *   Manager's `reconnect_attempt` and `reconnect_error`, the window's
 *   `online` and `offline`, the 30 s mark. `connecting`, `reconnecting`,
 *   `offline` → derived ({@link deriveSocketStatus}); `live` and `idle`
 *   unchanged.
 * - `socketReconnectFailed()` — the Manager's `reconnect_failed`, a fallback:
 *   attempts are unlimited by default. `connecting`, `reconnecting` →
 *   `offline`.
 * - `socketClosed()` — the session left `signed-in` and the provider
 *   disposed the socket. Any → `idle`.
 *
 * `live` comes only from `socketConnected`, and only `socketDisconnected`
 * leaves it. Only `socketCreated` leaves `idle`, so a late event from a
 * disposed socket changes nothing.
 */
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

/**
 * The part of the root state these selectors read. Typed here so `shared`
 * never imports the app's `RootState`.
 */
export type SocketStatusRootState = { socketStatus: SocketStatusState };

/** The tab's connection status; `idle` while signed out. */
export const selectSocketStatus = (
	state: SocketStatusRootState,
): SocketStatus => state.socketStatus.status;

/** When the status last changed (ms since the epoch), or `null`. */
export const selectSocketStatusSince = (
	state: SocketStatusRootState,
): number | null => state.socketStatus.since;
