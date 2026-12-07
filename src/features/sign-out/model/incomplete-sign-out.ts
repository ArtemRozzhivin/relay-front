'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';

// Tab memory, not the URL: a reload or a copied link must not replay the warning.
let pending = false;
const listeners = new Set<() => void>();

function setPending(value: boolean): void {
	if (pending === value) return;

	pending = value;
	for (const listener of listeners) listener();
}

export function recordSignOutOutcome(cookieCleared: boolean): void {
	setPending(!cookieCleared);
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

const getSnapshot = (): boolean => pending;
const getServerSnapshot = (): boolean => false;

export function useIncompleteSignOut(): boolean {
	const isPending = useSyncExternalStore(
		subscribe,
		getSnapshot,
		getServerSnapshot,
	);
	const [wasShown, setWasShown] = useState(false);

	// Latched here: the effect below takes the value, so the next visit to the page starts clean.
	if (isPending && !wasShown) setWasShown(true);

	useEffect(() => {
		if (isPending) setPending(false);
	}, [isPending]);

	return isPending || wasShown;
}
