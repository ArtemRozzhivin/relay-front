import { PROACTIVE_REFRESH_LEAD_MS } from '@/shared/config';

// setTimeout fires at once above this, which would refresh in a loop.
const MAX_TIMER_DELAY_MS = 2 ** 31 - 1;

export function proactiveRefreshDelay(lifetimeMs: number): number {
	const delay = Math.max(
		lifetimeMs - PROACTIVE_REFRESH_LEAD_MS,
		lifetimeMs / 2,
	);
	return Math.min(delay, MAX_TIMER_DELAY_MS);
}
