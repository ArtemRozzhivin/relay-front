'use client';

import { useSyncExternalStore } from 'react';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(onChange: () => void): () => void {
	const query = window.matchMedia(REDUCED_MOTION_QUERY);
	query.addEventListener('change', onChange);
	return () => query.removeEventListener('change', onChange);
}

const readReduced = (): boolean =>
	window.matchMedia(REDUCED_MOTION_QUERY).matches;

// The server can't know: it renders still, and the client starts moving after hydration.
const readOnServer = (): boolean => true;

export function usePrefersReducedMotion(): boolean {
	return useSyncExternalStore(subscribe, readReduced, readOnServer);
}
