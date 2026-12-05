import { configureStore, type UnknownAction } from '@reduxjs/toolkit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
	deriveSocketStatus,
	selectSocketStatus,
	selectSocketStatusSince,
	socketClosed,
	type SocketConditions,
	socketConnected,
	socketCreated,
	socketDisconnected,
	socketReconnectFailed,
	type SocketStatus,
	socketStatusRederived,
	socketStatusReducer,
	type SocketStatusState,
} from './socket-status.slice';

const T0 = Date.UTC(2026, 11, 4, 12, 0, 0);
const EARLIER = T0 - 60_000;

const at = (status: SocketStatus): SocketStatusState => ({
	status,
	since: status === 'idle' ? null : EARLIER,
});

const reduce = (state: SocketStatusState, action: UnknownAction) =>
	socketStatusReducer(state, action);

// The conditions of the common cases.
const firstTry: SocketConditions = {
	online: true,
	wasLive: false,
	offlineMarkPassed: false,
};
const retrying: SocketConditions = { ...firstTry, wasLive: true };
const browserOffline: SocketConditions = { ...retrying, online: false };
const markPassed: SocketConditions = { ...retrying, offlineMarkPassed: true };

beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime(T0);
});

afterEach(() => {
	vi.useRealTimers();
});

describe('deriveSocketStatus', () => {
	it.each([
		[{ online: true, wasLive: false, offlineMarkPassed: false }, 'connecting'],
		[{ online: true, wasLive: true, offlineMarkPassed: false }, 'reconnecting'],
		[{ online: false, wasLive: false, offlineMarkPassed: false }, 'offline'],
		[{ online: false, wasLive: true, offlineMarkPassed: false }, 'offline'],
		[{ online: true, wasLive: false, offlineMarkPassed: true }, 'offline'],
		[{ online: true, wasLive: true, offlineMarkPassed: true }, 'offline'],
	] as const)('WHEN %o THEN %s', (conditions, expected) => {
		expect(deriveSocketStatus(conditions)).toBe(expected);
	});
});

describe('the socket status slice: the state table of docs/specs/realtime.md', () => {
	it('WHEN the store starts THEN the status is idle with no since', () => {
		expect(socketStatusReducer(undefined, { type: '@@init' })).toEqual({
			status: 'idle',
			since: null,
		});
	});

	it('WHEN the session becomes signed-in (idle, socket created) THEN connecting, since now', () => {
		expect(reduce(at('idle'), socketCreated())).toEqual({
			status: 'connecting',
			since: T0,
		});
	});

	it.each(['connecting', 'reconnecting', 'offline'] as const)(
		'WHEN %s and the socket connects THEN live',
		(from) => {
			expect(reduce(at(from), socketConnected())).toEqual({
				status: 'live',
				since: T0,
			});
		},
	);

	it('WHEN live and the socket disconnects (socket.active, or io server disconnect) THEN reconnecting', () => {
		expect(reduce(at('live'), socketDisconnected(retrying))).toEqual({
			status: 'reconnecting',
			since: T0,
		});
	});

	it('WHEN live and the socket disconnects while the browser is offline THEN offline at once', () => {
		expect(reduce(at('live'), socketDisconnected(browserOffline)).status).toBe(
			'offline',
		);
	});

	it.each([
		['connecting', firstTry],
		['reconnecting', retrying],
	] as const)(
		'WHEN %s and a connect_error, reconnect_attempt or reconnect_error re-derives THEN unchanged, since kept',
		(from, conditions) => {
			expect(reduce(at(from), socketStatusRederived(conditions))).toEqual(
				at(from),
			);
		},
	);

	it.each([
		['connecting', 'the 30 s mark', { ...firstTry, offlineMarkPassed: true }],
		['reconnecting', 'the 30 s mark', markPassed],
		['connecting', 'the browser offline', { ...firstTry, online: false }],
		['reconnecting', 'the browser offline', browserOffline],
	] as const)('WHEN %s and %s THEN offline', (from, _when, conditions) => {
		expect(reduce(at(from), socketStatusRederived(conditions))).toEqual({
			status: 'offline',
			since: T0,
		});
	});

	it.each(['connecting', 'reconnecting'] as const)(
		'WHEN %s and the Manager gives up (reconnect_failed) THEN offline',
		(from) => {
			expect(reduce(at(from), socketReconnectFailed())).toEqual({
				status: 'offline',
				since: T0,
			});
		},
	);

	it('WHEN offline and the window comes online before the 30 s mark THEN reconnecting, or connecting if it was never live', () => {
		expect(reduce(at('offline'), socketStatusRederived(retrying)).status).toBe(
			'reconnecting',
		);
		expect(reduce(at('offline'), socketStatusRederived(firstTry)).status).toBe(
			'connecting',
		);
	});

	it('WHEN offline and the window comes online after the 30 s mark THEN still offline', () => {
		expect(reduce(at('offline'), socketStatusRederived(markPassed))).toEqual(
			at('offline'),
		);
	});

	it.each(['connecting', 'live', 'reconnecting', 'offline'] as const)(
		'WHEN %s and the session leaves signed-in THEN idle',
		(from) => {
			expect(reduce(at(from), socketClosed())).toEqual({
				status: 'idle',
				since: T0,
			});
		},
	);

	it.each(['live', 'reconnecting', 'offline'] as const)(
		'WHEN %s and a refresh answers another user id (a new socket) THEN connecting',
		(from) => {
			expect(reduce(at(from), socketCreated()).status).toBe('connecting');
		},
	);

	it('WHEN live THEN only a disconnect leaves it: re-derives and reconnect_failed change nothing', () => {
		expect(reduce(at('live'), socketStatusRederived(browserOffline))).toEqual(
			at('live'),
		);
		expect(reduce(at('live'), socketStatusRederived(markPassed))).toEqual(
			at('live'),
		);
		expect(reduce(at('live'), socketReconnectFailed())).toEqual(at('live'));
	});

	it('WHEN idle THEN a late event from a disposed socket changes nothing (our own io client disconnect included)', () => {
		const idle = at('idle');

		expect(reduce(idle, socketConnected())).toEqual(idle);
		expect(reduce(idle, socketDisconnected(retrying))).toEqual(idle);
		expect(reduce(idle, socketStatusRederived(browserOffline))).toEqual(idle);
		expect(reduce(idle, socketReconnectFailed())).toEqual(idle);
	});

	it('WHEN an action leaves the status as it is THEN since keeps the moment it was entered', () => {
		expect(reduce(at('live'), socketConnected())).toEqual(at('live'));
		expect(reduce(at('connecting'), socketCreated())).toEqual(at('connecting'));
	});

	it('WHEN the API is down for more than 30 s THEN Reconnecting…, Offline, then Live (a store walk-through)', () => {
		const store = configureStore({
			reducer: { socketStatus: socketStatusReducer },
		});
		const status = () => selectSocketStatus(store.getState());

		store.dispatch(socketCreated());
		expect(status()).toBe('connecting');
		store.dispatch(socketConnected());
		expect(status()).toBe('live');

		vi.advanceTimersByTime(5_000);
		store.dispatch(socketDisconnected(retrying));
		expect(status()).toBe('reconnecting');
		expect(selectSocketStatusSince(store.getState())).toBe(T0 + 5_000);

		store.dispatch(socketStatusRederived(retrying));
		expect(status()).toBe('reconnecting');

		vi.advanceTimersByTime(30_000);
		store.dispatch(socketStatusRederived(markPassed));
		expect(status()).toBe('offline');
		expect(selectSocketStatusSince(store.getState())).toBe(T0 + 35_000);

		store.dispatch(socketConnected());
		expect(status()).toBe('live');

		store.dispatch(socketClosed());
		expect(status()).toBe('idle');
	});
});

describe('the socket status selectors', () => {
	it('WHEN the root state holds { socketStatus } THEN the selectors read its status and since', () => {
		const state = { socketStatus: { status: 'live', since: T0 } as const };

		expect(selectSocketStatus(state)).toBe('live');
		expect(selectSocketStatusSince(state)).toBe(T0);
	});
});
