'use client';

import { useCallback, useEffect, useState } from 'react';

export type RetryAfterCountdown = {
	/** Whole seconds left before the action may be tried again; `0` when free. */
	remaining: number;
	/** True while `remaining > 0`: keep the action that hit the `429` disabled. */
	isBlocked: boolean;
	/**
	 * Starts (or restarts) the wait from a `429`'s `Retry-After`. A missing,
	 * zero, negative or non-finite value does nothing: without a wait there is
	 * nothing to count down (a cap, `isCap`, is never retried on a timer).
	 */
	start: (seconds: number | null | undefined) => void;
};

const SECOND_MS = 1000;

// Checks four times a second so the shown number turns within 250 ms of the
// real second even when timers drift; React skips the render when the number
// hasn't changed.
const TICK_MS = 250;

/**
 * Counts down a `429 TOO_MANY_REQUESTS`'s `Retry-After`, so the form or
 * button that hit it stays disabled and shows the wait (X-429-01, AUTH-04):
 * `start(error.retryAfterSeconds)`, then disable while `isBlocked` and show
 * `formatRetryAfter(remaining)` (`@/shared/config`). It never resubmits.
 *
 * The wait is kept as a deadline on the clock, not a counter, so a tab whose
 * timers the browser slowed in the background still frees the action on
 * time. A wait can last an hour (`docs/relay/api.md` §1, AD1).
 *
 * @returns `{ remaining, isBlocked, start }`; `start` is stable.
 */
export function useRetryAfterCountdown(): RetryAfterCountdown {
	const [deadline, setDeadline] = useState<number | null>(null);
	const [remaining, setRemaining] = useState(0);

	const start = useCallback((seconds: number | null | undefined): void => {
		if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return;

		const whole = Math.ceil(seconds);
		setDeadline(Date.now() + whole * SECOND_MS);
		setRemaining(whole);
	}, []);

	useEffect(() => {
		if (deadline === null) return;

		const timer = setInterval(() => {
			const left = Math.max(0, Math.ceil((deadline - Date.now()) / SECOND_MS));
			setRemaining(left);
			if (left === 0) setDeadline(null);
		}, TICK_MS);

		return () => clearInterval(timer);
	}, [deadline]);

	return { remaining, isBlocked: remaining > 0, start };
}
