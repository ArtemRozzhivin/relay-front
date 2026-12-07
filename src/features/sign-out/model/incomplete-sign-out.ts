'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';

export type IncompleteSignOut = 'cookie' | 'revocation';

// Tab memory, not the URL: a reload or a copied link must not replay the warning.
let pending: IncompleteSignOut | null = null;
const listeners = new Set<() => void>();

function setPending(value: IncompleteSignOut | null): void {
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

	// Latched here: the effect below takes the value, so the next visit to the page starts clean.
	if (current !== null && current !== shown) setShown(current);

	useEffect(() => {
		if (current !== null) setPending(null);
	}, [current]);

	return current ?? shown;
}
