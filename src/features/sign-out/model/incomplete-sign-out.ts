'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';

import { readSessionJson, writeSessionJson } from '@/shared/lib';

export type IncompleteSignOut = 'cookie' | 'revocation';

// Outlives the full page load Next falls back to when its server is unreachable; no credential.
export const INCOMPLETE_SIGN_OUT_KEY = 'relay.incomplete-sign-out';

const isIncompleteSignOut = (value: unknown): value is IncompleteSignOut =>
	value === 'cookie' || value === 'revocation';

// The build before JSON storage wrote the kind as plain text, and a deploy can land before it shows.
function readPlainText(): string | null {
	try {
		return window.sessionStorage.getItem(INCOMPLETE_SIGN_OUT_KEY);
	} catch {
		return null;
	}
}

function readStored(): IncompleteSignOut | null {
	const stored = readSessionJson(INCOMPLETE_SIGN_OUT_KEY) ?? readPlainText();
	return isIncompleteSignOut(stored) ? stored : null;
}

let pending: IncompleteSignOut | null = readStored();
const listeners = new Set<() => void>();

function setPending(value: IncompleteSignOut | null): void {
	writeSessionJson(INCOMPLETE_SIGN_OUT_KEY, value);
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
