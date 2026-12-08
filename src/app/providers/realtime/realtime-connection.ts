import type { AppStore } from '@/app/store';

import {
	applyJobEvent,
	JOB_UPDATED_EVENT,
	type JobUpdatedEvent,
	selectCachedJobType,
} from '@/entities/job';
import { refreshUnfinishedPipelines } from '@/entities/pipeline';
import { refreshProductsOnJobEvent } from '@/entities/product';

import {
	clearAccessToken,
	createInvalidationBatcher,
	createRelaySocket,
	refreshSession,
	sessionEnded,
	socketClosed,
	type SocketConditions,
	socketConnected,
	socketCreated,
	socketDisconnected,
	socketReconnectFailed,
	socketStatusRederived,
} from '@/shared/api';
import { OFFLINE_AFTER_MS, SOCKET_UNAVAILABLE_RETRY_MS } from '@/shared/config';

import { invalidationWindowFor } from './invalidation-window';

type RelayServerEvents = {
	[JOB_UPDATED_EVENT]: (event: JobUpdatedEvent) => void;
};

export type RealtimeConnection = { close: () => void };

const CONNECT_TAGS = ['Job', 'Pipeline', 'Product'] as const;

const UNAUTHORIZED = 'unauthorized';

export function openRealtimeConnection(store: AppStore): RealtimeConnection {
	const socket = createRelaySocket<RelayServerEvents>();
	const manager = socket.io;
	const batcher = createInvalidationBatcher({
		dispatch: store.dispatch,
		windowFor: invalidationWindowFor(store.getState),
	});

	let closed = false;
	let live = false;
	let wasLive = false;
	let offlineMarkPassed = false;
	let offlineMark: ReturnType<typeof setTimeout> | undefined;
	let retry: ReturnType<typeof setTimeout> | undefined;

	const conditions = (): SocketConditions => ({
		online: navigator.onLine !== false,
		wasLive,
		offlineMarkPassed,
	});

	function rederive(): void {
		store.dispatch(socketStatusRederived(conditions()));
	}

	function startOfflineMark(): void {
		clearTimeout(offlineMark);
		offlineMarkPassed = false;
		offlineMark = setTimeout(() => {
			offlineMarkPassed = true;
			rederive();
		}, OFFLINE_AFTER_MS);
	}

	function connectLater(): void {
		clearTimeout(retry);
		retry = setTimeout(() => socket.connect(), SOCKET_UNAVAILABLE_RETRY_MS);
	}

	async function reauthorize(): Promise<void> {
		clearTimeout(retry);
		const outcome = await refreshSession();
		// Closed meanwhile by a sign-out or another account's session: the answer is no longer ours.
		if (closed) return;

		if (outcome === 'signed-out') {
			clearAccessToken();
			store.dispatch(sessionEnded({ reason: 'expired' }));
		} else if (outcome === 'unavailable') {
			connectLater();
		} else {
			socket.connect();
		}
	}

	function onConnect(): void {
		live = true;
		wasLive = true;
		clearTimeout(offlineMark);
		offlineMarkPassed = false;
		clearTimeout(retry);
		store.dispatch(socketConnected());
		batcher.flush(CONNECT_TAGS);
	}

	// Our own disconnect() never gets here: close() removes this listener first.
	function onDisconnect(): void {
		if (live) {
			live = false;
			startOfflineMark();
		}
		store.dispatch(socketDisconnected(conditions()));
		// Inactive only after 'io server disconnect': the Manager won't retry that one itself.
		if (!socket.active) connectLater();
	}

	function onConnectError(error: Error): void {
		rederive();
		// socket.io-client destroys a socket whose handshake was refused and never retries it.
		if (error.message === UNAUTHORIZED) void reauthorize();
	}

	function onJobUpdated(event: JobUpdatedEvent): void {
		// Read before applyJobEvent patches anything.
		const cachedType = selectCachedJobType(store.getState(), event.id);

		batcher.schedule([
			...store.dispatch(applyJobEvent(event)),
			...store.dispatch(refreshUnfinishedPipelines(event)),
			...refreshProductsOnJobEvent(event, cachedType),
		]);
	}

	function onReconnectFailed(): void {
		store.dispatch(socketReconnectFailed());
	}

	socket.on('connect', onConnect);
	socket.on('disconnect', onDisconnect);
	socket.on('connect_error', onConnectError);
	socket.on(JOB_UPDATED_EVENT, onJobUpdated);
	// socket.io-client 4.8 emits reconnect_* on the Manager only, never on the socket.
	manager.on('reconnect_attempt', rederive);
	manager.on('reconnect_error', rederive);
	manager.on('reconnect_failed', onReconnectFailed);
	window.addEventListener('online', rederive);
	window.addEventListener('offline', rederive);

	store.dispatch(socketCreated());
	rederive();
	startOfflineMark();
	socket.connect();

	return {
		close() {
			if (closed) return;
			closed = true;

			batcher.dispose();
			clearTimeout(offlineMark);
			clearTimeout(retry);
			socket.off('connect', onConnect);
			socket.off('disconnect', onDisconnect);
			socket.off('connect_error', onConnectError);
			socket.off(JOB_UPDATED_EVENT, onJobUpdated);
			manager.off('reconnect_attempt', rederive);
			manager.off('reconnect_error', rederive);
			manager.off('reconnect_failed', onReconnectFailed);
			window.removeEventListener('online', rederive);
			window.removeEventListener('offline', rederive);
			socket.disconnect();
			store.dispatch(socketClosed());
		},
	};
}
