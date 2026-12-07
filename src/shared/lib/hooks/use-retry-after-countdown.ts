'use client';

import { useCallback, useEffect, useState } from 'react';

export type RetryAfterCountdown = {
	remaining: number;
	isBlocked: boolean;
	start: (seconds: number | null | undefined) => void;
	reset: () => void;
};

const SECOND_MS = 1000;

// Under a second, so the shown number turns on time even when timers drift.
const TICK_MS = 250;

export function useRetryAfterCountdown(): RetryAfterCountdown {
	const [deadline, setDeadline] = useState<number | null>(null);
	const [remaining, setRemaining] = useState(0);

	const start = useCallback((seconds: number | null | undefined): void => {
		if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return;

		const whole = Math.ceil(seconds);
		setDeadline(Date.now() + whole * SECOND_MS);
		setRemaining(whole);
	}, []);

	const reset = useCallback((): void => {
		setDeadline(null);
		setRemaining(0);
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

	return { remaining, isBlocked: remaining > 0, start, reset };
}
