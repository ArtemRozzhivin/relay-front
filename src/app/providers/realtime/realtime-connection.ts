import type { AppStore } from '@/app/store';

import {
	noteProductJobEvent,
	recheckSentProductJobs,
} from '@/features/process-products';

import { refreshBillingOnJobEvent } from '@/entities/billing';
import {
	applyJobEvent,
	forgetEarlyJobEvents,
	JOB_UPDATED_EVENT,
	type JobUpdatedEvent,
	selectCachedJobType,
} from '@/entities/job';
import {
	refreshPipelineListOnJobEvent,
	refreshUnfinishedPipelines,
} from '@/entities/pipeline';
import { refreshProductsOnJobEvent } from '@/entities/product';

import {
	countJobEvent,
	countSocketConnect,
	createInvalidationBatcher,
	createRelaySocket,
	endSessionHere,
	getAccessToken,
	refreshSession,
	socketClosed,
	type SocketConditions,
	socketConnected,
	socketCreated,
	socketDisconnected,
	socketReconnectFailed,
	socketStatusRederived,
} from '@/shared/api';
import {
	OFFLINE_AFTER_MS,
	REFRESH_RETRY_MS,
	SOCKET_RETRY_FACTOR,
	SOCKET_RETRY_MAX_MS,
	SOCKET_STABLE_AFTER_MS,
	SOCKET_UNAVAILABLE_RETRY_MS,
} from '@/shared/config';

import { invalidationWindowFor } from './invalidation-window';

type RelayServerEvents = {
	[JOB_UPDATED_EVENT]: (event: JobUpdatedEvent) => void;
};

export type RealtimeConnection = { close: () => void };

const CONNECT_TAGS = ['Job', 'Pipeline', 'Product', 'Billing'] as const;

const UNAUTHORIZED = 'unauthorized';

export function openRealtimeConnection(store: AppStore): RealtimeConnection {
	const socket = createRelaySocket<RelayServerEvents>();
	const manager = socket.io;
	const batcher = createInvalidationBatcher({
		dispatch: store.dispatch,
		windowFor: invalidationWindowFor(store.getState),
	});

	// Every listener is added through these, with its removal, so close() takes off exactly those.
	const removeListeners: (() => void)[] = [];

	// An explicit <Event>: inferred, TypeScript can't match socket.io's conditional listener types.
	function onSocket<Event extends Parameters<typeof socket.on>[0]>(
		event: Event,
		listener: Parameters<typeof socket.on<Event>>[1],
	): void {
		socket.on<Event>(event, listener);
		removeListeners.push(() => socket.off<Event>(event, listener));
	}

	function onManager<Event extends Parameters<typeof manager.on>[0]>(
		event: Event,
		listener: Parameters<typeof manager.on<Event>>[1],
	): void {
		manager.on<Event>(event, listener);
		removeListeners.push(() => manager.off<Event>(event, listener));
	}

	function onWindow(event: 'online' | 'offline', listener: () => void): void {
		window.addEventListener(event, listener);
		removeListeners.push(() => window.removeEventListener(event, listener));
	}

	let closed = false;
	let live = false;
	let wasLive = false;
	let offlineMarkPassed = false;
	let offlineMark: ReturnType<typeof setTimeout> | undefined;
	let retry: ReturnType<typeof setTimeout> | undefined;
	let retries = 0;
	let lastRefreshAt = Number.NEGATIVE_INFINITY;
	let connectedAt = 0;
	let sentWith: string | null = null;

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

	// An open Manager makes connect() read the token at once; otherwise its 'open' does.
	function connectNow(): void {
		sentWith = getAccessToken();
		socket.connect();
	}

	function onManagerOpen(): void {
		sentWith = getAccessToken();
	}

	function connectLater(): void {
		clearTimeout(retry);
		const delay = Math.min(
			SOCKET_UNAVAILABLE_RETRY_MS * SOCKET_RETRY_FACTOR ** retries,
			SOCKET_RETRY_MAX_MS,
		);
		retries += 1;
		retry = setTimeout(connectNow, delay);
	}

	async function reauthorize(): Promise<void> {
		clearTimeout(retry);
		lastRefreshAt = performance.now();
		const outcome = await refreshSession();
		// Closed meanwhile by a sign-out or another account's session: the answer is no longer ours.
		if (closed) return;

		if (outcome === 'signed-out') {
			endSessionHere(store.dispatch, 'expired');
		} else if (outcome === 'unavailable') {
			connectLater();
		} else {
			connectNow();
		}
	}

	function onUnauthorized(): void {
		// A refresh landed after this handshake read the token, so the next one carries the new token.
		if (getAccessToken() !== sentWith) {
			connectNow();
			return;
		}
		// At most one refresh per REFRESH_RETRY_MS: a refusal that a new token doesn't fix would loop.
		if (performance.now() - lastRefreshAt < REFRESH_RETRY_MS) {
			connectLater();
			return;
		}
		void reauthorize();
	}

	function onConnect(): void {
		live = true;
		wasLive = true;
		connectedAt = performance.now();
		clearTimeout(offlineMark);
		offlineMarkPassed = false;
		clearTimeout(retry);
		store.dispatch(socketConnected());
		// An answer out across this connect may predate events the socket never heard.
		countSocketConnect();
		batcher.flush(CONNECT_TAGS);
		void recheckSentProductJobs(store.dispatch);
	}

	// Our own disconnect() never gets here: close() removes this listener first.
	function onDisconnect(): void {
		if (live) {
			live = false;
			if (performance.now() - connectedAt >= SOCKET_STABLE_AFTER_MS) {
				retries = 0;
				lastRefreshAt = Number.NEGATIVE_INFINITY;
			}
			startOfflineMark();
		}
		store.dispatch(socketDisconnected(conditions()));
		// Inactive only after 'io server disconnect': the Manager won't retry that one itself.
		if (!socket.active) connectLater();
	}

	function onConnectError(error: Error): void {
		rederive();
		// socket.io-client destroys a socket whose handshake was refused and never retries it.
		if (error.message === UNAUTHORIZED) onUnauthorized();
	}

	function onJobUpdated(event: JobUpdatedEvent): void {
		countJobEvent();
		// Read before applyJobEvent patches anything.
		const cachedType = selectCachedJobType(store.getState(), event.id);

		batcher.schedule([
			...store.dispatch(applyJobEvent(event)),
			...store.dispatch(refreshUnfinishedPipelines(event)),
			...refreshPipelineListOnJobEvent(event),
			...refreshProductsOnJobEvent(event, cachedType),
			...refreshBillingOnJobEvent(event, cachedType),
		]);
		noteProductJobEvent(event);
	}

	function onReconnectFailed(): void {
		store.dispatch(socketReconnectFailed());
	}

	onSocket('connect', onConnect);
	onSocket('disconnect', onDisconnect);
	onSocket('connect_error', onConnectError);
	onSocket(JOB_UPDATED_EVENT, onJobUpdated);
	onManager('open', onManagerOpen);
	// socket.io-client 4.8 emits reconnect_* on the Manager only, never on the socket.
	onManager('reconnect_attempt', rederive);
	onManager('reconnect_error', rederive);
	onManager('reconnect_failed', onReconnectFailed);
	onWindow('online', rederive);
	onWindow('offline', rederive);

	store.dispatch(socketCreated());
	rederive();
	startOfflineMark();
	connectNow();

	return {
		close() {
			if (closed) return;
			closed = true;

			batcher.dispose();
			forgetEarlyJobEvents();
			clearTimeout(offlineMark);
			clearTimeout(retry);
			for (const removeListener of removeListeners) removeListener();
			socket.disconnect();
			store.dispatch(socketClosed());
		},
	};
}
