'use client';

import { useCallback, useMemo, useRef } from 'react';

export type IdempotencyKey = {
	get: () => string;
	reset: () => void;
};

const byteToHex = (byte: number): string => byte.toString(16).padStart(2, '0');

// crypto.randomUUID needs a secure context, which a dev build on a LAN address isn't: build a v4 UUID by hand.
function randomUuid(): string {
	if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();

	const bytes = crypto.getRandomValues(new Uint8Array(16));
	bytes[6] = (bytes[6] & 0x0f) | 0x40;
	bytes[8] = (bytes[8] & 0x3f) | 0x80;
	const hex = Array.from(bytes, byteToHex).join('');

	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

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
