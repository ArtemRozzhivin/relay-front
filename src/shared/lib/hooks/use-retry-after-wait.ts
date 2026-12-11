'use client';

import { useState } from 'react';

import { useRetryAfterCountdown } from './use-retry-after-countdown';

export function useRetryAfterWait(
	retryAfterSeconds: number | null | undefined,
	answerId: string | null | undefined,
): number {
	const { remaining, start, reset } = useRetryAfterCountdown();
	const waitSeconds =
		retryAfterSeconds != null && retryAfterSeconds > 0
			? Math.ceil(retryAfterSeconds)
			: null;
	// Keyed by the answer alone: the seconds left shrink between renders, a new 429 has a new id.
	const waitKey = waitSeconds === null ? null : (answerId ?? '');
	const [startedFor, setStartedFor] = useState<string | null>(null);

	// Started while rendering, not in an effect, so the first paint already shows the wait.
	if (startedFor !== waitKey) {
		setStartedFor(waitKey);
		if (waitSeconds === null) {
			reset();
			return 0;
		}
		start(waitSeconds);
		// The countdown's state lands on the next pass; a caller acting on the wait during render needs it now.
		return waitSeconds;
	}

	return waitKey === null ? 0 : remaining;
}
