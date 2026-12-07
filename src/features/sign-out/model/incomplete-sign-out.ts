'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';

export type IncompleteSignOut = 'cookie' | 'revocation';

// Outlives the full page load Next falls back to when its server is unreachable; no credential.
export const INCOMPLETE_SIGN_OUT_KEY = 'relay.incomplete-sign-out';

const isIncompleteSignOut = (value: unknown): value is IncompleteSignOut =>
	value === 'cookie' || value === 'revocation';

function readStored(): IncompleteSignOut | null {
	try {
		const stored = window.sessionStorage.getItem(INCOMPLETE_SIGN_OUT_KEY);
		return isIncompleteSignOut(stored) ? stored : null;
	} catch {
		return null;
	}
}

function writeStored(value: IncompleteSignOut | null): void {
	try {
		if (value === null) {
			window.sessionStorage.removeItem(INCOMPLETE_SIGN_OUT_KEY);
		} else {
			window.sessionStorage.setItem(INCOMPLETE_SIGN_OUT_KEY, value);
		}
	} catch {
		// Private mode or a full quota: the warning lives in this page's memory alone.
	}
}

let pending: IncompleteSignOut | null = readStored();
const listeners = new Set<() => void>();

function setPending(value: IncompleteSignOut | null): void {
	writeStored(value);
	if (pending === value) return;

	pending = value;
	for (const listener of listeners) listener();
}

export function recordSignOutOutcome({
	cookieCleared,
	revoked,
}: {
	cookieCleared: boolean;
	revoked: boolean;
}): void {
	if (!cookieCleared) setPending('cookie');
	else setPending(revoked ? null : 'revocation');
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

const getSnapshot = (): IncompleteSignOut | null => pending;
const getServerSnapshot = (): IncompleteSignOut | null => null;

export function useIncompleteSignOut(): IncompleteSignOut | null {
	const current = useSyncExternalStore(
		subscribe,
		getSnapshot,
		getServerSnapshot,
	);
	const [shown, setShown] = useState<IncompleteSignOut | null>(null);

	// Latched here: the effect below takes the value, so whichever notice mounts first shows it, once.
	if (current !== null && current !== shown) setShown(current);

	useEffect(() => {
		if (current !== null) setPending(null);
	}, [current]);

	return current ?? shown;
}
