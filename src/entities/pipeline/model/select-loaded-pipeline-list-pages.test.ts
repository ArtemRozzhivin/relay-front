import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl, ok, page, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { pipeline } from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import type { GetPipelinesFilters } from './get-pipelines';
import { selectLoadedPipelineListPages } from './select-loaded-pipeline-list-pages';
import { useGetPipeline } from './use-get-pipeline';
import { useGetPipelines } from './use-get-pipelines';

type Store = ReturnType<typeof renderHookWithProviders>['store'];

function answerPagesOfOne(pageCount: number) {
	server.use(
		http.get(`${apiUrl}${API_ROUTES.PIPELINES.LIST}`, ({ request }) => {
			const index = Number(
				new URL(request.url).searchParams.get('cursor') ?? 0,
			);
			const next = index + 1 < pageCount ? String(index + 1) : null;
			return ok(page([pipeline()], next));
		}),
	);
}

async function loadPages(
	store: Store,
	pageCount: number,
	filters: GetPipelinesFilters = {},
) {
	answerPagesOfOne(pageCount);
	const { result } = renderHookWithProviders(() => useGetPipelines(filters), {
		store,
	});
	await waitFor(() => expect(result.current.items).toHaveLength(1));
	for (let loaded = 2; loaded <= pageCount; loaded += 1) {
		act(() => result.current.loadMore());
		await waitFor(() => expect(result.current.items).toHaveLength(loaded));
	}
}

describe('selectLoadedPipelineListPages', () => {
	it('WHEN no pipelines list is cached THEN it is 0', () => {
		const { store } = renderHookWithProviders(() => null);

		expect(selectLoadedPipelineListPages(store.getState())).toBe(0);
	});

	it('WHEN two lists are loaded under different statuses THEN it adds up their loaded pages', async () => {
		const { store } = renderHookWithProviders(() => null);
		await loadPages(store, 3);
		await loadPages(store, 2, { status: 'COMPLETED' });

		expect(selectLoadedPipelineListPages(store.getState())).toBe(5);
	});

	it('WHEN only a single pipeline is cached THEN it counts for nothing', async () => {
		const cached = pipeline();
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(cached.id)}`, () =>
				ok(cached),
			),
		);
		const { store, result } = renderHookWithProviders(() =>
			useGetPipeline(cached.id),
		);
		await waitFor(() => expect(result.current.pipeline).toStrictEqual(cached));

		expect(selectLoadedPipelineListPages(store.getState())).toBe(0);
	});
});
