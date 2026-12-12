'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface SingleFlight<TKey extends string> {
	pending: TKey | null;
	run: <T>(key: TKey, task: () => Promise<T>) => Promise<T | undefined>;
	isInFlight: () => boolean;
	isMounted: () => boolean;
}

/**
 * Runs one task at a time for a control that stays pressable while busy (`aria-disabled`, not
 * `disabled`). `run` ignores a call while a task runs or while `isBlocked`, resolving `undefined`;
 * `pending` holds the key of the task under way, a render after `isInFlight()` already says so.
 * `isMounted()` turns false once the component unmounts or React hides it, so a task still
 * awaiting can drop its answer.
 */
export function useSingleFlight<TKey extends string>(
	isBlocked = false,
): SingleFlight<TKey> {
	const inFlight = useRef(false);
	const mounted = useRef(false);
	const [pending, setPending] = useState<TKey | null>(null);

	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
		};
	}, []);

	const run = useCallback(
		async <T>(key: TKey, task: () => Promise<T>): Promise<T | undefined> => {
			// pending lands a render later: a second press before then must not run the task again.
			if (inFlight.current || isBlocked) return undefined;
			inFlight.current = true;
			setPending(key);
			try {
				return await task();
			} finally {
				inFlight.current = false;
				setPending(null);
			}
		},
		[isBlocked],
	);

	const isInFlight = useCallback(() => inFlight.current, []);
	const isMounted = useCallback(() => mounted.current, []);

	return { pending, run, isInFlight, isMounted };
}
