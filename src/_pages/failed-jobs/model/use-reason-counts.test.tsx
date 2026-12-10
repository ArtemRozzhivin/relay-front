import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { renderHookWithProviders } from '@/__tests__/test-utils';

import { useReasonCounts } from './use-reason-counts';

type Limit = { retryAfter: number; requestId: string } | null;

function answerCounts(limitOf: (errorCode: string) => Limit): string[] {
	const asked: string[] = [];
	server.use(
		http.post(`${apiUrl}${API_ROUTES.JOBS.BULK_RETRY}`, async ({ request }) => {
			const { errorCode } = (await request.json()) as { errorCode: string };
			asked.push(errorCode);
			const limit = limitOf(errorCode);
			return limit
				? fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
						headers: { 'Retry-After': String(limit.retryAfter) },
						requestId: limit.requestId,
					})
				: ok({ redriven: 0, remaining: 3 }, { status: 202 });
		}),
	);
	return asked;
}

const timesAsked = (asked: string[], errorCode: string): number =>
	asked.filter((code) => code === errorCode).length;

const settle = () => new Promise((done) => setTimeout(done, 50));

// Date alone: a frozen clock holds each wait, and waitFor still polls on a real interval.
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
});

afterEach(() => {
	vi.useRealTimers();
});

describe('useReasonCounts', () => {
	it('WHEN a rate-limited count loads on a later fetch THEN its wait clears', async () => {
		let limit: Limit = { retryAfter: 40, requestId: 'first-429' };
		answerCounts((errorCode) =>
			errorCode === 'TERMINAL_FAILURE' ? limit : null,
		);
		const { result } = renderHookWithProviders(() => useReasonCounts());
		await waitFor(() => expect(result.current.waitSeconds).toBe(40));
		limit = null;

		act(() => result.current.refresh('TERMINAL_FAILURE'));

		// The wait resets in an effect after the render that brings the count.
		await waitFor(() => {
			expect(result.current.counts.TERMINAL_FAILURE.count).toBe(3);
			expect(result.current.waitSeconds).toBe(0);
		});
	});

	it("WHEN another count loads during a count's wait THEN that wait stays", async () => {
		const asked = answerCounts((errorCode) =>
			errorCode === 'TERMINAL_FAILURE'
				? { retryAfter: 40, requestId: 'first-429' }
				: null,
		);
		const { result } = renderHookWithProviders(() => useReasonCounts());
		await waitFor(() => expect(result.current.waitSeconds).toBe(40));

		act(() => result.current.refresh('ATTEMPTS_EXHAUSTED'));
		await waitFor(() =>
			expect(timesAsked(asked, 'ATTEMPTS_EXHAUSTED')).toBe(2),
		);
		await act(settle);

		expect(result.current.isRefreshing).toBe(false);
		expect(result.current.waitSeconds).toBe(40);
	});

	it('WHEN the page opens again on a cached 429 and the count is rate limited again THEN the new answer starts its own wait', async () => {
		let limit: Limit = { retryAfter: 40, requestId: 'first-429' };
		const asked = answerCounts((errorCode) =>
			errorCode === 'TERMINAL_FAILURE' ? limit : null,
		);
		const first = renderHookWithProviders(() => useReasonCounts());
		await waitFor(() => expect(first.result.current.waitSeconds).toBe(40));
		first.unmount();
		limit = { retryAfter: 15, requestId: 'second-429' };

		const { result } = renderHookWithProviders(() => useReasonCounts(), {
			store: first.store,
		});

		expect(result.current.waitSeconds).toBe(0);
		await waitFor(() => expect(result.current.waitSeconds).toBe(15));
		expect(timesAsked(asked, 'TERMINAL_FAILURE')).toBe(2);
	});
});
