import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import {
	apiUrl,
	fail,
	ok,
	page,
	server,
	TEST_REQUEST_ID,
} from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { job } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import type { GetJobsFilters } from './get-jobs';
import type { Job } from './job';
import { useJobs } from './use-jobs';

function answerJobs(
	pages: Record<string, { items: Job[]; next: string | null }>,
) {
	const searches: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
			const url = new URL(request.url);
			searches.push(url.search);
			const answer = pages[url.searchParams.get('cursor') ?? 'first'];
			return ok(page(answer.items, answer.next));
		}),
	);
	return searches;
}

describe('useJobs', () => {
	it('WHEN filters are empty or undefined THEN no empty parameter and no cursor is sent (JOBS-01)', async () => {
		const searches = answerJobs({ first: { items: [], next: null } });

		const { result } = renderHookWithProviders(() =>
			useJobs({ status: undefined, type: '' as GetJobsFilters['type'] }),
		);

		await waitFor(() => expect(result.current.isLoading).toBe(false));
		expect(searches).toStrictEqual(['']);
	});

	it('WHEN one status, one type and a limit are given THEN exactly those are sent (JOBS-01)', async () => {
		const searches = answerJobs({ first: { items: [], next: null } });

		const { result } = renderHookWithProviders(() =>
			useJobs({ status: 'DEAD_LETTERED', type: 'import.csv' }, { limit: 5 }),
		);

		await waitFor(() => expect(result.current.isLoading).toBe(false));
		expect(searches).toStrictEqual([
			'?status=DEAD_LETTERED&type=import.csv&limit=5',
		]);
	});

	it('WHEN loadMore is called THEN the next request sends the cursor and the rows append in order (X-LIST-01, X-LIST-02)', async () => {
		const [newest, older, oldest] = [job(), job(), job()];
		const searches = answerJobs({
			first: { items: [newest, older], next: 'c1' },
			c1: { items: [oldest], next: null },
		});
		const { result } = renderHookWithProviders(() => useJobs());
		await waitFor(() => expect(result.current.jobs).toHaveLength(2));
		expect(result.current.hasMore).toBe(true);

		act(() => {
			result.current.loadMore();
		});

		await waitFor(() => expect(result.current.jobs).toHaveLength(3));
		expect(result.current.jobs).toStrictEqual([newest, older, oldest]);
		expect(result.current.hasMore).toBe(false);
		expect(searches).toStrictEqual(['', '?cursor=c1']);
	});

	it('WHEN loadMore is pending THEN isLoadingMore is true and the loaded rows stay', async () => {
		const first = job();
		let releaseSecondPage!: () => void;
		const secondPage = new Promise<void>((done) => {
			releaseSecondPage = done;
		});
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, async ({ request }) => {
				if (new URL(request.url).searchParams.has('cursor')) {
					await secondPage;
					return ok(page([job()]));
				}
				return ok(page([first], 'c1'));
			}),
		);
		const { result } = renderHookWithProviders(() => useJobs());
		await waitFor(() => expect(result.current.jobs).toHaveLength(1));

		act(() => {
			result.current.loadMore();
		});

		await waitFor(() => expect(result.current.isLoadingMore).toBe(true));
		expect(result.current.isLoading).toBe(false);
		expect(result.current.jobs).toStrictEqual([first]);
		releaseSecondPage();
		await waitFor(() => expect(result.current.jobs).toHaveLength(2));
	});

	it("WHEN the filters change THEN the first request has no cursor and the old filter's rows don't show (X-LIST-01)", async () => {
		const [queued, running] = [job(), job({ status: 'RUNNING' })];
		const searches: string[] = [];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
				const url = new URL(request.url);
				searches.push(url.search);
				if (url.searchParams.get('status') === 'RUNNING') {
					return ok(page([running]));
				}
				return url.searchParams.has('cursor')
					? ok(page([job()]))
					: ok(page([queued], 'c1'));
			}),
		);
		const { result, rerender } = renderHookWithProviders(
			({ filters }: { filters: GetJobsFilters }) => useJobs(filters),
			{ initialProps: { filters: {} } },
		);
		await waitFor(() => expect(result.current.jobs).toHaveLength(1));
		act(() => {
			result.current.loadMore();
		});
		await waitFor(() => expect(result.current.jobs).toHaveLength(2));

		rerender({ filters: { status: 'RUNNING' } });

		expect(result.current.jobs).toStrictEqual([]);
		expect(result.current.isLoading).toBe(true);
		await waitFor(() => expect(result.current.jobs).toStrictEqual([running]));
		expect(searches).toStrictEqual(['', '?cursor=c1', '?status=RUNNING']);
	});

	it('WHEN the list fails THEN error is a RelayError with the requestId and there are no rows', async () => {
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () =>
				fail(500, 'INTERNAL_ERROR', 'Internal server error'),
			),
		);

		const { result } = renderHookWithProviders(() => useJobs());

		await waitFor(() => expect(result.current.error).not.toBeNull());
		expect(result.current.error).toMatchObject({
			kind: 'api',
			status: 500,
			code: 'INTERNAL_ERROR',
			requestId: TEST_REQUEST_ID,
		});
		expect(result.current.jobs).toStrictEqual([]);
		expect(result.current.hasData).toBe(false);
		expect(result.current.isLoading).toBe(false);
	});

	it('WHEN a refresh of an empty list fails THEN it still has its data: none, read before', async () => {
		let reads = 0;
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () => {
				reads += 1;
				return reads === 1
					? ok(page([]))
					: fail(500, 'INTERNAL_ERROR', 'Internal server error');
			}),
		);
		const { result } = renderHookWithProviders(() => useJobs());
		await waitFor(() => expect(result.current.hasData).toBe(true));

		act(() => result.current.refetch());

		await waitFor(() => expect(result.current.error).not.toBeNull());
		expect(result.current.hasData).toBe(true);
		expect(result.current.jobs).toStrictEqual([]);
	});
});
