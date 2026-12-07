import { describe, expect, it } from 'vitest';

import { PROACTIVE_REFRESH_LEAD_MS } from '@/shared/config';

import { proactiveRefreshDelay } from './proactive-refresh-delay';

describe('proactiveRefreshDelay', () => {
	it("WHEN the lifetime is the API's default 15 minutes THEN 60 s before it ends", () => {
		expect(proactiveRefreshDelay(900_000)).toBe(
			900_000 - PROACTIVE_REFRESH_LEAD_MS,
		);
	});

	it.each([
		[120_000, 60_000],
		[100_000, 50_000],
		[30_000, 15_000],
	])(
		'WHEN the lifetime is %i ms, two minutes or less THEN half of it: %i ms',
		(lifetimeMs, delayMs) => {
			expect(proactiveRefreshDelay(lifetimeMs)).toBe(delayMs);
		},
	);

	it('WHEN the lifetime is longer than a timer can wait THEN the longest wait a timer takes, never one that fires at once', () => {
		const thirtyDaysMs = 30 * 24 * 60 * 60_000;

		expect(proactiveRefreshDelay(thirtyDaysMs)).toBe(2 ** 31 - 1);
	});
});
