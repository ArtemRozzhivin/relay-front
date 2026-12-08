import type { AppStore, RootState } from '@/app/store';

import { selectSessionStatus, selectViewer } from '@/entities/session';

import {
	openRealtimeConnection,
	type RealtimeConnection,
} from './realtime-connection';

// The room is picked from the token at the handshake, so each account needs its own socket.
function socketOwner(state: RootState): string | null {
	if (selectSessionStatus(state) !== 'signed-in') return null;

	return selectViewer(state)?.id ?? null;
}

export function startRealtimeRuntime(store: AppStore): () => void {
	let owner: string | null = null;
	let connection: RealtimeConnection | null = null;

	// A store subscriber, not an effect: the socket goes within the dispatch that ends the session.
	function follow(): void {
		const next = socketOwner(store.getState());
		if (next === owner) return;

		// Set first: closing and opening dispatch, which calls this again.
		owner = next;
		connection?.close();
		connection = next === null ? null : openRealtimeConnection(store);
	}

	const unsubscribe = store.subscribe(follow);
	follow();

	return () => {
		unsubscribe();
		owner = null;
		connection?.close();
		connection = null;
	};
}
