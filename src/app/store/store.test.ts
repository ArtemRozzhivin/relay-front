import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	initialSessionState,
	selectSessionStatus,
	selectViewer,
	signedIn,
} from '@/entities/session';

import {
	api,
	selectSocketStatus,
	sessionEnded,
	type SocketStatusState,
} from '@/shared/api';
import { NETWORK_ERROR_MESSAGE } from '@/shared/config';
import { toast } from '@/shared/ui';

import { viewer } from '@/__tests__/fixtures';
import { signedInState } from '@/__tests__/test-utils';

import { makeStore } from './store';

const VIEWER = viewer();

const SIGNED_IN = signedInState(VIEWER);

const LIVE: SocketStatusState = { status: 'live' };

const INITIAL_SOCKET_STATUS: SocketStatusState = { status: 'idle' };

const probeApi = api.injectEndpoints({
	endpoints: (build) => ({
		storeProbeUnreachable: build.mutation<unknown, void>({
			queryFn: () => ({
				error: {
					status: 'FETCH_ERROR',
					error: 'TypeError: Failed to fetch',
					requestId: null,
					retryAfterSeconds: null,
					receivedAt: Date.now(),
				},
			}),
		}),
	}),
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('makeStore — the root reducer', () => {
	it('WHEN the store is made THEN it holds exactly the api, session and socketStatus reducers', () => {
		const store = makeStore();

		expect(Object.keys(store.getState()).sort()).toStrictEqual([
			'api',
			'session',
			'socketStatus',
		]);
	});

	it('WHEN the store is made with no preloaded state THEN each reducer starts from its initial state', () => {
		const state = makeStore().getState();

		expect(state.api).toStrictEqual(api.reducer(undefined, { type: '@@INIT' }));
		expect(state.session).toStrictEqual(initialSessionState);
		expect(state.socketStatus).toStrictEqual(INITIAL_SOCKET_STATUS);
	});

	it("WHEN the slices' own selectors read the store THEN they find their keys", () => {
		const store = makeStore();

		expect(selectSessionStatus(store.getState())).toBe('unknown');
		expect(selectViewer(store.getState())).toBeNull();
		expect(selectSocketStatus(store.getState())).toBe('idle');
	});

	it('WHEN a session action is dispatched THEN the session reducer handles it', () => {
		const store = makeStore();

		store.dispatch(signedIn(VIEWER));
		expect(selectSessionStatus(store.getState())).toBe('signed-in');

		store.dispatch(sessionEnded({ reason: 'expired' }));
		expect(store.getState().session).toMatchObject({
			status: 'signed-out',
			endReason: 'expired',
		});
	});
});

describe('makeStore — preloaded state', () => {
	it('WHEN a preloaded state is passed THEN the store starts from it', () => {
		const state = makeStore({ ...SIGNED_IN, socketStatus: LIVE }).getState();

		expect(state.session).toStrictEqual(SIGNED_IN.session);
		expect(state.socketStatus).toStrictEqual(LIVE);
		expect(state.api).toStrictEqual(api.reducer(undefined, { type: '@@INIT' }));
	});

	it('WHEN only the session is preloaded THEN the other reducers start from their initial states', () => {
		const state = makeStore(SIGNED_IN).getState();

		expect(state.session).toStrictEqual(SIGNED_IN.session);
		expect(state.socketStatus).toStrictEqual(INITIAL_SOCKET_STATUS);
	});

	it('WHEN two stores are made THEN a change in one leaves the other alone', () => {
		const first = makeStore();
		const second = makeStore();

		first.dispatch(signedIn(VIEWER));

		expect(selectSessionStatus(first.getState())).toBe('signed-in');
		expect(selectSessionStatus(second.getState())).toBe('unknown');
	});
});

describe('makeStore — middleware', () => {
	it('WHEN the first action passes THEN the RTK Query middleware registers itself', () => {
		const store = makeStore();

		store.dispatch({ type: 'probe/anything' });

		expect(store.getState().api.config.middlewareRegistered).toBe(true);
	});

	it('WHEN a mutation gets no answer THEN the network toast is shown', async () => {
		const toastError = vi.spyOn(toast, 'error').mockReturnValue('toast-id');
		const store = makeStore();

		await store.dispatch(probeApi.endpoints.storeProbeUnreachable.initiate());

		expect(toastError).toHaveBeenCalledExactlyOnceWith(NETWORK_ERROR_MESSAGE, {
			id: 'relay-network-error',
		});
	});
});
