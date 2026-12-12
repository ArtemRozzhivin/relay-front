'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';

export interface DebouncedCallback<TArgs extends unknown[]> {
	run: (...args: TArgs) => void;
	flush: () => void;
	cancel: () => void;
}

/**
 * Calls `callback` once `delayMs` has passed without another `run`, with the last arguments.
 * `flush` makes a pending call now, `cancel` drops it; unmounting drops it too.
 */
export function useDebouncedCallback<TArgs extends unknown[]>(
	callback: (...args: TArgs) => void,
	delayMs: number,
): DebouncedCallback<TArgs> {
	const latest = useRef(callback);
	const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const pending = useRef<{ args: TArgs } | null>(null);

	useLayoutEffect(() => {
		latest.current = callback;
	});

	const debounced = useMemo<DebouncedCallback<TArgs>>(() => {
		const cancel = (): void => {
			if (timer.current !== null) clearTimeout(timer.current);
			timer.current = null;
			pending.current = null;
		};
		const flush = (): void => {
			const call = pending.current;
			cancel();
			if (call !== null) latest.current(...call.args);
		};
		const run = (...args: TArgs): void => {
			if (timer.current !== null) clearTimeout(timer.current);
			pending.current = { args };
			timer.current = setTimeout(flush, delayMs);
		};
		return { run, flush, cancel };
	}, [delayMs]);

	// A call still pending when its component goes would act on a page that is gone.
	useEffect(() => debounced.cancel, [debounced]);

	return debounced;
}
