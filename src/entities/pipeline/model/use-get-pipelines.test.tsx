import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { api, LIST_TAG_ID } from '@/shared/api';
import {
	apiUrl,
	fail,
	ok,
	page,
	server,
	TEST_REQUEST_ID,
} from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import {
	fakeUuid,
	pipeline,
	startedPipeline,
	uploadSlip,
} from '@/__tests__/fixtures';
import { renderHookWithProviders, signedInState } from '@/__tests__/test-utils';

import { pipelineApi } from '../api/pipeline';
import type { GetPipelinesFilters } from './get-pipelines';
import type { Pipeline } from './pipeline';
import { useGetPipelines } from './use-get-pipelines';

function answerPipelines(
	pages: Record<string, { items: Pipeline[]; next: string | null }>,
): string[] {
	const searches: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.PIPELINES.LIST}`, ({ request }) => {
			const url = new URL(request.url);
			searches.push(url.search);
			const answer = pages[url.searchParams.get('cursor') ?? 'first'];
			return ok(page(answer.items, answer.next));
		}),
	);
	return searches;
}

describe('useGetPipelines', () => {
	it('WHEN no filter is given THEN GET /pipelines is sent with no parameter and its pipelines come back in order', async () => {
		const [newest, older] = [
			pipeline({ status: 'RUNNING' }),
			pipeline({ status: 'COMPLETED' }),
		];
		const searches = answerPipelines({
			first: { items: [newest, older], next: null },
		});

		const { result } = renderHookWithProviders(() => useGetPipelines());

		await waitFor(() =>
			expect(result.current.items).toStrictEqual([newest, older]),
		);
		expect(searches).toStrictEqual(['']);
		expect(result.current.hasMore).toBe(false);
	});

	it('WHEN a status and a limit are given THEN exactly those are sent, and an undefined status is not', async () => {
		const searches = answerPipelines({ first: { items: [], next: null } });

		const { result } = renderHookWithProviders(() => {
			useGetPipelines({ status: undefined });
			return useGetPipelines({ status: 'COMPLETED_WITH_ERRORS' }, { limit: 5 });
		});

		await waitFor(() => expect(result.current.isLoading).toBe(false));
		expect([...searches].sort()).toStrictEqual([
			'',
			'?status=COMPLETED_WITH_ERRORS&limit=5',
		]);
	});

	it('WHEN loadMore is called THEN the next page is asked with the cursor and the same status, and its rows append', async () => {
		const [newest, oldest] = [
			pipeline({ status: 'FAILED' }),
			pipeline({ status: 'FAILED' }),
		];
		const searches = answerPipelines({
			first: { items: [newest], next: 'c1' },
			c1: { items: [oldest], next: null },
		});
		const { result } = renderHookWithProviders(() =>
			useGetPipelines({ status: 'FAILED' }),
		);
		await waitFor(() => expect(result.current.items).toHaveLength(1));
		expect(result.current.hasMore).toBe(true);

		act(() => {
			result.current.loadMore();
		});

		await waitFor(() =>
			expect(result.current.items).toStrictEqual([newest, oldest]),
		);
		expect(result.current.hasMore).toBe(false);
		expect(searches).toStrictEqual([
			'?status=FAILED',
			'?status=FAILED&cursor=c1',
		]);
	});

	it("WHEN the status changes THEN the list starts over without a cursor and the old status's rows don't show", async () => {
		const running = pipeline({ status: 'RUNNING' });
		const searches: string[] = [];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PIPELINES.LIST}`, ({ request }) => {
				const url = new URL(request.url);
				searches.push(url.search);
				if (url.searchParams.get('status') === 'RUNNING') {
					return ok(page([running]));
				}
				return url.searchParams.has('cursor')
					? ok(page([pipeline({ status: 'COMPLETED' })]))
					: ok(page([pipeline({ status: 'COMPLETED' })], 'c1'));
			}),
		);
		const { result, rerender } = renderHookWithProviders(
			({ filters }: { filters: GetPipelinesFilters }) =>
				useGetPipelines(filters),
			{ initialProps: { filters: {} } },
		);
		await waitFor(() => expect(result.current.items).toHaveLength(1));
		act(() => {
			result.current.loadMore();
		});
		await waitFor(() => expect(result.current.items).toHaveLength(2));

		rerender({ filters: { status: 'RUNNING' } });

		expect(result.current.items).toStrictEqual([]);
		expect(result.current.isLoading).toBe(true);
		await waitFor(() => expect(result.current.items).toStrictEqual([running]));
		expect(searches).toStrictEqual(['', '?cursor=c1', '?status=RUNNING']);
	});

	it('WHEN the list fails THEN error is a RelayError with the requestId and there are no rows', async () => {
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PIPELINES.LIST}`, () =>
				fail(500, 'INTERNAL_ERROR', 'Internal server error'),
			),
		);

		const { result } = renderHookWithProviders(() => useGetPipelines());

		await waitFor(() => expect(result.current.error).not.toBeNull());
		expect(result.current.error).toMatchObject({
			kind: 'api',
			status: 500,
			code: 'INTERNAL_ERROR',
			requestId: TEST_REQUEST_ID,
		});
		expect(result.current.items).toStrictEqual([]);
		expect(result.current.isLoading).toBe(false);
	});

	it('WHEN { Pipeline, LIST } is invalidated THEN every loaded page is asked again, and a single pipeline tag asks for none', async () => {
		const searches = answerPipelines({
			first: { items: [pipeline()], next: 'c1' },
			c1: { items: [pipeline()], next: null },
		});
		const { result, store } = renderHookWithProviders(() => useGetPipelines());
		await waitFor(() => expect(result.current.items).toHaveLength(1));
		act(() => {
			result.current.loadMore();
		});
		await waitFor(() => expect(result.current.items).toHaveLength(2));

		act(() => {
			store.dispatch(
				api.util.invalidateTags([{ type: 'Pipeline', id: fakeUuid() }]),
			);
		});
		await waitFor(() => expect(result.current.isRefreshing).toBe(false));
		expect(searches).toStrictEqual(['', '?cursor=c1']);

		act(() => {
			store.dispatch(
				api.util.invalidateTags([{ type: 'Pipeline', id: LIST_TAG_ID }]),
			);
		});

		await waitFor(() => expect(searches).toHaveLength(4));
		expect(searches.slice(2)).toStrictEqual(['', '?cursor=c1']);
	});

	it('WHEN a pipeline is started THEN a loaded pipelines list is asked again', async () => {
		const searches = answerPipelines({ first: { items: [], next: null } });
		server.use(
			http.post(`${apiUrl}${API_ROUTES.PIPELINES.CREATE}`, () =>
				ok(startedPipeline(), { status: 202 }),
			),
		);
		const { result, store } = renderHookWithProviders(() => useGetPipelines(), {
			preloadedState: signedInState(),
		});
		await waitFor(() => expect(result.current.isLoading).toBe(false));

		await act(() =>
			store.dispatch(
				pipelineApi.endpoints.startPipeline.initiate({
					key: uploadSlip().key,
					idempotencyKey: fakeUuid(),
				}),
			),
		);

		await waitFor(() => expect(searches).toStrictEqual(['', '']));
	});
});
