import { act, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { api } from '@/shared/api';
import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';
import type { Result } from '@/shared/types';
import { toast } from '@/shared/ui';

import { deferred, settle } from '@/__tests__/async';
import { deadLetterCounts } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import { jobApi } from '../api/job';
import { DEAD_LETTERS_TAG } from '../api/job-tags';
import type { DeadLetterFilter } from './dead-letter-filter';
import type {
	DeadLetterCounts,
	DeadLetterCountsFilter,
} from './get-dead-letter-counts';
import { useDeadLetterCounts } from './use-dead-letter-counts';
import { useFetchDeadLetterCounts } from './use-fetch-dead-letter-counts';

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

describe('useFetchDeadLetterCounts', () => {
	it('WHEN counts are fetched while the page holds some THEN a new GET goes, its answer comes back, and the page shows it too', async () => {
		const fresh = deadLetterCounts(
			{ TERMINAL_FAILURE: 9 },
			'2026-12-22T10:00:00.000Z',
		);
		const asked = answerCounts([
			deadLetterCounts({ TERMINAL_FAILURE: 2 }),
			fresh,
		]);
		const { result } = renderHookWithProviders(() => ({
			page: useDeadLetterCounts({ type: 'ai.enrich' }),
			fetch: useFetchDeadLetterCounts(),
		}));
		await waitFor(() => expect(result.current.page.counts?.total).toBe(2));

		let fetched: Result<DeadLetterCounts> | undefined;
		await act(async () => {
			fetched = await result.current.fetch.fetchDeadLetterCounts({
				type: 'ai.enrich',
			});
		});

		expect(fetched).toStrictEqual({ ok: true, data: fresh });
		expect(asked).toHaveLength(2);
		await waitFor(() =>
			expect(result.current.page.counts).toStrictEqual(fresh),
		);
	});

	it('WHEN counts are fetched while the page’s read of them is on its way THEN that read’s answer comes back, with no second GET, and a change meanwhile still reads them again once it lands', async () => {
		const held = deferred();
		const answer = deadLetterCounts({ ATTEMPTS_EXHAUSTED: 6 });
		const asked = answerCounts([
			async () => {
				await held.promise;
				return ok(answer);
			},
			deadLetterCounts({ ATTEMPTS_EXHAUSTED: 7 }),
		]);
		const { result, store } = renderHookWithProviders(() => ({
			page: useDeadLetterCounts({}),
			fetch: useFetchDeadLetterCounts(),
		}));
		await waitFor(() => expect(asked).toHaveLength(1));
		act(() => {
			store.dispatch(api.util.invalidateTags([DEAD_LETTERS_TAG]));
		});

		let fetched: Promise<Result<DeadLetterCounts>> | undefined;
		act(() => {
			fetched = result.current.fetch.fetchDeadLetterCounts({});
		});
		await act(settle);
		expect(asked).toHaveLength(1);
		held.resolve();

		await expect(fetched).resolves.toStrictEqual({ ok: true, data: answer });
		await waitFor(() => expect(result.current.page.counts?.total).toBe(7));
		expect(asked).toHaveLength(2);
	});

	it('WHEN the dead letters are invalidated while a read no one else holds is out THEN it still answers its counts, and holds the entry no longer once answered', async () => {
		const held = deferred();
		const answer = deadLetterCounts({ ATTEMPTS_EXHAUSTED: 4 });
		const asked = answerCounts([
			async () => {
				await held.promise;
				return ok(answer);
			},
			deadLetterCounts({ ATTEMPTS_EXHAUSTED: 3 }),
		]);
		const { result, store } = renderHookWithProviders(() =>
			useFetchDeadLetterCounts(),
		);
		const window: DeadLetterCountsFilter = {
			deadLetteredTo: '2026-12-22T09:59:52.000Z',
		};

		let fetched: Promise<Result<DeadLetterCounts>> | undefined;
		act(() => {
			fetched = result.current.fetchDeadLetterCounts(window);
		});
		await waitFor(() => expect(asked).toHaveLength(1));
		act(() => {
			store.dispatch(api.util.invalidateTags([DEAD_LETTERS_TAG]));
		});
		held.resolve();

		await expect(fetched).resolves.toStrictEqual({ ok: true, data: answer });
		await act(settle);
		const reads = asked.length;
		act(() => {
			store.dispatch(api.util.invalidateTags([DEAD_LETTERS_TAG]));
		});
		await act(settle);
		expect(asked).toHaveLength(reads);
	});

	it('WHEN it joins a read that holds no subscription and the entry is removed meanwhile THEN it answers a failure, not nothing', async () => {
		const held = deferred();
		answerCounts([
			async () => {
				await held.promise;
				return ok(deadLetterCounts({ ATTEMPTS_EXHAUSTED: 4 }));
			},
		]);
		const { result, store } = renderHookWithProviders(() =>
			useFetchDeadLetterCounts(),
		);
		const window: DeadLetterCountsFilter = {
			deadLetteredTo: '2026-12-22T09:59:52.000Z',
		};
		act(() => {
			store.dispatch(
				jobApi.endpoints.getDeadLetterCounts.initiate(window, {
					subscribe: false,
				}),
			);
		});

		let fetched: Promise<Result<DeadLetterCounts>> | undefined;
		act(() => {
			fetched = result.current.fetchDeadLetterCounts(window);
		});
		act(() => {
			store.dispatch(api.util.invalidateTags([DEAD_LETTERS_TAG]));
		});
		held.resolve();

		await expect(fetched).resolves.toMatchObject({ ok: false });
	});

	it('WHEN the caller says its failure is shown elsewhere THEN nothing is toasted', async () => {
		const error = vi.spyOn(toast, 'error');
		answerCounts([() => fail(500, 'INTERNAL_ERROR', 'Internal server error')]);
		const { result } = renderHookWithProviders(() =>
			useFetchDeadLetterCounts(),
		);

		const failed = await act(() =>
			result.current.fetchDeadLetterCounts({}, { toastFailure: false }),
		);

		expect(failed).toMatchObject({
			ok: false,
			error: { code: 'INTERNAL_ERROR' },
		});
		expect(error).not.toHaveBeenCalled();
	});

	it('WHEN the filter handed over holds an errorCode THEN it is not sent, and the entry refreshed is the one without it', async () => {
		const asked = answerCounts([
			deadLetterCounts({ DELIVERY_ABANDONED: 1 }),
			deadLetterCounts({ DELIVERY_ABANDONED: 3 }),
		]);
		const { result } = renderHookWithProviders(() => ({
			page: useDeadLetterCounts({}),
			fetch: useFetchDeadLetterCounts(),
		}));
		await waitFor(() => expect(result.current.page.counts?.total).toBe(1));
		const tabFilter: DeadLetterFilter = { errorCode: 'DELIVERY_ABANDONED' };

		await act(() => result.current.fetch.fetchDeadLetterCounts(tabFilter));

		expect(asked.map((params) => params.toString())).toStrictEqual(['', '']);
		await waitFor(() => expect(result.current.page.counts?.total).toBe(3));
	});

	it('WHEN the caller handles the failure’s code THEN nothing is toasted; WHEN Relay can’t be reached THEN the toast says so', async () => {
		const error = vi.spyOn(toast, 'error');
		answerCounts([
			() => fail(429, 'TOO_MANY_REQUESTS', 'Too many requests'),
			() => HttpResponse.error(),
		]);
		const { result } = renderHookWithProviders(() =>
			useFetchDeadLetterCounts({ handledCodes: ['TOO_MANY_REQUESTS'] }),
		);

		const limited = await act(() => result.current.fetchDeadLetterCounts({}));
		expect(limited).toMatchObject({
			ok: false,
			error: { code: 'TOO_MANY_REQUESTS' },
		});
		expect(error).not.toHaveBeenCalled();

		const unreachable = await act(() =>
			result.current.fetchDeadLetterCounts({}),
		);
		expect(unreachable.ok).toBe(false);
		expect(error).toHaveBeenCalledExactlyOnceWith(
			"Can't reach Relay. Check your connection.",
		);
	});
});
