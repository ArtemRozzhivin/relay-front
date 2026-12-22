import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { deferred } from '@/__tests__/async';
import { deadLetterCounts } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import type {
	DeadLetterCounts,
	DeadLetterCountsFilter,
} from './get-dead-letter-counts';
import { useDeadLetterCounts } from './use-dead-letter-counts';

const COUNTS_URL = `${apiUrl}${API_ROUTES.JOBS.DEAD_LETTER_COUNTS}`;

type Answer = DeadLetterCounts | (() => Response | Promise<Response>);

function answerCounts(answers: Answer[]): URLSearchParams[] {
	const asked: URLSearchParams[] = [];
	server.use(
		http.get(COUNTS_URL, ({ request }) => {
			asked.push(new URL(request.url).searchParams);
			const answer = answers[Math.min(asked.length, answers.length) - 1];
			return typeof answer === 'function' ? answer() : ok(answer);
		}),
	);
	return asked;
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('useDeadLetterCounts', () => {
	it('WHEN the filter changes THEN the previous filter’s counts are not shown while the new ones load', async () => {
		const held = deferred();
		answerCounts([
			deadLetterCounts({ TERMINAL_FAILURE: 5 }),
			async () => {
				await held.promise;
				return ok(deadLetterCounts({ TERMINAL_FAILURE: 1 }));
			},
		]);
		const { result, rerender } = renderHookWithProviders(
			(filter: DeadLetterCountsFilter) => useDeadLetterCounts(filter),
			{ initialProps: {} },
		);
		await waitFor(() => expect(result.current.counts?.total).toBe(5));

		rerender({ type: 'import.csv' });

		expect(result.current.counts).toBeUndefined();
		expect(result.current.isLoading).toBe(true);
		held.resolve();
		await waitFor(() => expect(result.current.counts?.total).toBe(1));
	});

	it('WHEN a refresh fails THEN the counts already read stay, beside the error', async () => {
		answerCounts([
			deadLetterCounts({ ATTEMPTS_EXHAUSTED: 4 }),
			() => fail(500, 'INTERNAL_ERROR', 'Internal server error'),
		]);
		const { result } = renderHookWithProviders(() => useDeadLetterCounts());
		await waitFor(() => expect(result.current.counts?.total).toBe(4));

		act(() => result.current.refetch());

		await waitFor(() =>
			expect(result.current.error?.code).toBe('INTERNAL_ERROR'),
		);
		expect(result.current.counts?.byErrorCode.ATTEMPTS_EXHAUSTED).toBe(4);
		expect(result.current.isLoading).toBe(false);
	});
});
