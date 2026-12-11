'use client';

import { useState } from 'react';

import { useRetryAfterCountdown } from './use-retry-after-countdown';

export function useRetryAfterWait(
	retryAfterSeconds: number | null | undefined,
	answerId: string | null | undefined,
): number {
	const { remaining, start, reset } = useRetryAfterCountdown();
	// Keyed by the answer alone: the seconds left shrink between renders, a new 429 has a new id.
	const waitKey =
		retryAfterSeconds != null && retryAfterSeconds > 0
			? (answerId ?? '')
			: null;
	const [startedFor, setStartedFor] = useState<string | null>(null);

	// Started while rendering, not in an effect, so the first paint already shows the wait.
	if (startedFor !== waitKey) {
		setStartedFor(waitKey);
		if (waitKey === null) reset();
		else start(retryAfterSeconds);
	}

	return waitKey === null ? 0 : remaining;
}
