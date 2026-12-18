'use client';

import { useCallback, useMemo, useRef } from 'react';

import { randomUuid } from '../validation';

export type IdempotencyKey = {
	get: () => string;
	reset: () => void;
};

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
