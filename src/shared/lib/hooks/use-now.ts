'use client';

import { useSyncExternalStore } from 'react';

type Clock = {
	now: number;
	listeners: Set<() => void>;
	timer: ReturnType<typeof setInterval> | null;
	subscribe: (listener: () => void) => () => void;
	read: () => number;
};

// One timer per interval, shared by every reader of it: a table's rows don't each start their own.
const clocks = new Map<number, Clock>();

function clockFor(intervalMs: number): Clock {
	const known = clocks.get(intervalMs);
	if (known) return known;

	const clock: Clock = {
		now: Date.now(),
		listeners: new Set(),
		timer: null,
		subscribe: (listener) => {
			clock.listeners.add(listener);
			clock.timer ??= setInterval(() => {
				clock.now = Date.now();
				clock.listeners.forEach((notify) => notify());
			}, intervalMs);

			return () => {
				clock.listeners.delete(listener);
				if (clock.listeners.size > 0 || clock.timer === null) return;
				clearInterval(clock.timer);
				clock.timer = null;
			};
		},
		read: () => {
			// Nothing ticks while no one reads, so the first reader after a pause catches it up.
			if (
				clock.timer === null &&
				Math.abs(Date.now() - clock.now) >= intervalMs
			) {
				clock.now = Date.now();
			}
			return clock.now;
		},
	};
	clocks.set(intervalMs, clock);
	return clock;
}

export function useNow(intervalMs: number): number {
	const clock = clockFor(intervalMs);

	return useSyncExternalStore(clock.subscribe, clock.read, clock.read);
}
