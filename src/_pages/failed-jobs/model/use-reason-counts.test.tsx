import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { deadLetterCounts } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import { useReasonCounts } from './use-reason-counts';

type Limit = { retryAfter?: number; requestId: string } | null;

function answerCounts(limitOf: () => Limit): { asked: number } {
	const seen = { asked: 0 };
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTER_COUNTS}`, () => {
			seen.asked += 1;
			const limit = limitOf();
			if (limit === null) {
				return ok(
					deadLetterCounts({ TERMINAL_FAILURE: 3, ATTEMPTS_EXHAUSTED: 1 }),
				);
			}
			return fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
				headers:
					limit.retryAfter === undefined
						? {}
						: { 'Retry-After': String(limit.retryAfter) },
				requestId: limit.requestId,
			});
		}),
	);
	return seen;
}

// Date alone: a frozen clock holds each wait, and waitFor still polls on a real interval.
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
});

afterEach(() => {
	vi.useRealTimers();
});

describe('useReasonCounts', () => {
	it("WHEN the counts come THEN each reason reads its code's count and the total is Relay's", async () => {
		answerCounts(() => null);

		const { result } = renderHookWithProviders(() => useReasonCounts({}));

		await waitFor(() => expect(result.current.total).toBe(4));
		expect(result.current.counts).toStrictEqual({
			TERMINAL_FAILURE: { count: 3, isLoading: false },
			ATTEMPTS_EXHAUSTED: { count: 1, isLoading: false },
			DELIVERY_ABANDONED: { count: 0, isLoading: false },
		});
	});

	it('WHEN rate-limited counts load on a later fetch THEN the wait clears', async () => {
		let limit: Limit = { retryAfter: 40, requestId: 'first-429' };
		answerCounts(() => limit);
		const { result } = renderHookWithProviders(() => useReasonCounts({}));
		await waitFor(() => expect(result.current.waitSeconds).toBe(40));
		expect(result.current.error).toBeNull();
		limit = null;

		act(() => result.current.refresh());

		await waitFor(() => {
			expect(result.current.counts.TERMINAL_FAILURE.count).toBe(3);
			expect(result.current.waitSeconds).toBe(0);
		});
	});

	it('WHEN the counts are rate limited without a Retry-After THEN there is no wait, only the error', async () => {
		answerCounts(() => ({ requestId: 'no-wait-429' }));

		const { result } = renderHookWithProviders(() => useReasonCounts({}));

		await waitFor(() =>
			expect(result.current.error?.code).toBe('TOO_MANY_REQUESTS'),
		);
		expect(result.current.waitSeconds).toBe(0);
	});

	it("WHEN the page opens again 30 s into a cached 429's 40 s wait THEN the 10 s left show, and the next 429 starts its own wait", async () => {
		let limit: Limit = { retryAfter: 40, requestId: 'first-429' };
		const seen = answerCounts(() => limit);
		const first = renderHookWithProviders(() => useReasonCounts({}));
		await waitFor(() => expect(first.result.current.waitSeconds).toBe(40));
		first.unmount();
		vi.setSystemTime(Date.now() + 30_000);
		limit = { retryAfter: 15, requestId: 'second-429' };

		const { result } = renderHookWithProviders(() => useReasonCounts({}), {
			store: first.store,
		});

		expect(result.current.waitSeconds).toBe(10);
		await waitFor(() => expect(result.current.waitSeconds).toBe(15));
		expect(seen.asked).toBe(2);
	});
});
