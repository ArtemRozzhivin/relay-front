'use client';

import { useCallback, useRef, useState } from 'react';

export interface SingleFlight<TKey extends string> {
	pending: TKey | null;
	run: <T>(key: TKey, task: () => Promise<T>) => Promise<T | undefined>;
}

/**
 * Runs one task at a time for a control that stays pressable while busy (`aria-disabled`, not
 * `disabled`). `run` ignores a call while a task runs or while `isBlocked`, resolving `undefined`;
 * `pending` holds the key of the task under way.
 */
export function useSingleFlight<TKey extends string>(
	isBlocked = false,
): SingleFlight<TKey> {
	const inFlight = useRef(false);
	const [pending, setPending] = useState<TKey | null>(null);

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

	return { pending, run };
}
