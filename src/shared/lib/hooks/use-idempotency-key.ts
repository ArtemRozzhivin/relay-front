'use client';

import { useCallback, useMemo, useRef } from 'react';

export type IdempotencyKey = {
	/** The key of the current intent; made on the first call after a reset. */
	get: () => string;
	/** Ends the intent: the next `get()` makes a new key. */
	reset: () => void;
};

const byteToHex = (byte: number): string => byte.toString(16).padStart(2, '0');

// `crypto.randomUUID` exists only in a secure context (HTTPS or localhost);
// `getRandomValues` exists everywhere, so a dev build opened over a LAN
// address (L9, SESSION-19) still makes RFC 9562 version 4 keys.
function randomUuid(): string {
	if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();

	const bytes = crypto.getRandomValues(new Uint8Array(16));
	bytes[6] = (bytes[6] & 0x0f) | 0x40;
	bytes[8] = (bytes[8] & 0x3f) | 0x80;
	const hex = Array.from(bytes, byteToHex).join('');

	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Holds one `Idempotency-Key` per user intent, for `POST /jobs` and
 * `POST /pipelines` (X-IDEM-01; `docs/relay/api.md` §1). Call `get()` when the
 * user submits and pass the key to the mutation; a retried submit of the same
 * intent (a timeout, a double click, Retry) calls `get()` again and sends the
 * **same** key, so the API answers the original job instead of making a
 * second one. Call `reset()` once the intent is over: after a success, and
 * after `422 IDEMPOTENCY_KEY_REUSED` (X-IDEM-03).
 *
 * The key is a random UUID, so it never starts with the reserved `pipeline:`
 * (X-IDEM-04). It lives in a ref: making or dropping one never re-renders.
 *
 * @returns `{ get, reset }`, the same object for the component's lifetime.
 */
export function useIdempotencyKey(): IdempotencyKey {
	const keyRef = useRef<string | null>(null);

	const get = useCallback((): string => {
		keyRef.current ??= randomUuid();
		return keyRef.current;
	}, []);

	const reset = useCallback((): void => {
		keyRef.current = null;
	}, []);

	return useMemo(() => ({ get, reset }), [get, reset]);
}
