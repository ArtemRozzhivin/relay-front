import type { AppStore } from '@/app/store';

import {
	selectSessionStatus,
	selectViewer,
	signedIn,
} from '@/entities/session';

import {
	api,
	clearAccessToken,
	endSessionHere,
	getAccessToken,
	getAccessTokenLifetimeMs,
	refreshSession,
	subscribeAccessToken,
	subscribeSignedOutBroadcast,
} from '@/shared/api';
import { REFRESH_RETRY_MS } from '@/shared/config';
import { authUserFromToken } from '@/shared/lib';

import { proactiveRefreshDelay } from './proactive-refresh-delay';

export type SessionRuntime = {
	adoptHeldToken: () => void;
	stop: () => void;
};

export function startSessionRuntime(store: AppStore): SessionRuntime {
	let stopped = false;
	let adopted: string | null = null;
	// The viewer stays in the store past an unreadable token, so it can't tell whose data was cached.
	let lastTokenUnattributed = false;
	let timer: ReturnType<typeof setTimeout> | null = null;
	// This browser's clock from the token's receipt, never exp: exp is on the API's clock.
	let dueAt = Number.POSITIVE_INFINITY;
	let validUntil = 0;

	function cancelRefresh(): void {
		if (timer !== null) clearTimeout(timer);
		timer = null;
		dueAt = Number.POSITIVE_INFINITY;
	}

	function scheduleRefresh(delayMs: number): void {
		cancelRefresh();
		dueAt = Date.now() + delayMs;
		timer = setTimeout(() => void refreshNow(), delayMs);
	}

	async function refreshNow(): Promise<void> {
		cancelRefresh();
		const outcome = await refreshSession();
		if (stopped) return;

		if (outcome === 'signed-out') {
			endSessionHere(store.dispatch, 'expired');
			return;
		}
		if (
			outcome === 'unavailable' &&
			timer === null &&
			getAccessToken() !== null &&
			Date.now() + REFRESH_RETRY_MS < validUntil
		) {
			scheduleRefresh(REFRESH_RETRY_MS);
		}
	}

	function adopt(token: string | null): void {
		if (stopped || token === adopted) return;
		adopted = token;
		cancelRefresh();
		if (token === null) {
			// Every cleared token comes with a move to signed-out, and that resets the cache.
			lastTokenUnattributed = false;
			return;
		}

		const viewer = authUserFromToken(token);
		const current = selectViewer(store.getState());
		// A token we can't attribute may be another account's: its cache must not stay beside it.
		if (
			current !== null &&
			(viewer?.id !== current.id || lastTokenUnattributed)
		) {
			store.dispatch(api.util.resetApiState());
		}
		lastTokenUnattributed = viewer === null;
		if (viewer) store.dispatch(signedIn(viewer));

		const lifetimeMs = getAccessTokenLifetimeMs();
		if (lifetimeMs === null) return;

		validUntil = Date.now() + lifetimeMs;
		scheduleRefresh(proactiveRefreshDelay(lifetimeMs));
	}

	// Hidden tabs throttle timers, so a refresh may be overdue when the tab comes back.
	function onVisibilityChange(): void {
		if (document.visibilityState !== 'visible') return;
		if (timer !== null && Date.now() >= dueAt) void refreshNow();
	}

	// A page restored from the back/forward cache may hold a token from before a sign-out elsewhere.
	function onPageShow(event: PageTransitionEvent): void {
		const signedInNow = selectSessionStatus(store.getState()) === 'signed-in';
		if (event.persisted && signedInNow) void refreshNow();
	}

	let status = selectSessionStatus(store.getState());
	// The only cache reset for endings from the base query, the socket and a broadcast; it runs before React renders.
	const stopStatus = store.subscribe(() => {
		const next = selectSessionStatus(store.getState());
		if (next === status) return;

		status = next;
		if (next !== 'signed-out') return;
		clearAccessToken();
		store.dispatch(api.util.resetApiState());
	});

	const stopToken = subscribeAccessToken(adopt);

	const stopBroadcast = subscribeSignedOutBroadcast(() => {
		endSessionHere(store.dispatch, 'signed-out-elsewhere');
	});

	document.addEventListener('visibilitychange', onVisibilityChange);
	window.addEventListener('pageshow', onPageShow);

	// A gate mounted after the token arrived never heard it from the holder.
	adopt(getAccessToken());

	return {
		adoptHeldToken: () => adopt(getAccessToken()),
		stop: () => {
			stopped = true;
			cancelRefresh();
			stopStatus();
			stopToken();
			stopBroadcast();
			document.removeEventListener('visibilitychange', onVisibilityChange);
			window.removeEventListener('pageshow', onPageShow);
		},
	};
}
