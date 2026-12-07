import { waitFor } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { api } from '@/shared/api';
import { apiUrl, fail, ok, server, TEST_REQUEST_ID } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { pipeline } from '@/__tests__/fixtures';
import { renderHookWithProviders, signedInState } from '@/__tests__/test-utils';

import { useGetPipeline } from './use-get-pipeline';

function answer(cached: ReturnType<typeof pipeline>) {
	const gets: string[] = [];
	server.use(
		http.get(
			`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(cached.id)}`,
			({ request }) => {
				gets.push(new URL(request.url).pathname);
				return ok(cached);
			},
		),
	);
	return gets;
}

describe('useGetPipeline', () => {
	it('WHEN given an id THEN it GETs /pipelines/:id and returns the pipeline without the envelope', async () => {
		const running = pipeline({ status: 'RUNNING' });
		const gets = answer(running);

		const { result } = renderHookWithProviders(
			() => useGetPipeline(running.id),
			{ preloadedState: signedInState() },
		);

		expect(result.current.isLoading).toBe(true);
		await waitFor(() => expect(result.current.pipeline).toStrictEqual(running));
		expect(result.current).toMatchObject({ isLoading: false, error: null });
		expect(gets).toStrictEqual([API_ROUTES.PIPELINES.BY_ID(running.id)]);
	});

	it.each([null, undefined, ''])(
		'WHEN the id is %j THEN it sends no request',
		async (id) => {
			const { result } = renderHookWithProviders(() => useGetPipeline(id), {
				preloadedState: signedInState(),
			});

			await new Promise((resolve) => setTimeout(resolve, 50));
			expect(result.current).toMatchObject({
				pipeline: undefined,
				isLoading: false,
				error: null,
			});
		},
	);

	it('WHEN the API answers PIPELINE_NOT_FOUND THEN error carries the code and the requestId', async () => {
		const missing = pipeline();
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(missing.id)}`, () =>
				fail(404, 'PIPELINE_NOT_FOUND', 'Pipeline not found'),
			),
		);

		const { result } = renderHookWithProviders(
			() => useGetPipeline(missing.id),
			{ preloadedState: signedInState() },
		);

		await waitFor(() => expect(result.current.error).not.toBeNull());
		expect(result.current.error).toMatchObject({
			kind: 'api',
			status: 404,
			code: 'PIPELINE_NOT_FOUND',
			requestId: TEST_REQUEST_ID,
		});
		expect(result.current.pipeline).toBeUndefined();
	});

	it('WHEN {Pipeline,id} is invalidated THEN the mounted pipeline refetches, and another id’s tag leaves it alone', async () => {
		const running = pipeline({ status: 'RUNNING' });
		const gets = answer(running);
		const { result, store } = renderHookWithProviders(
			() => useGetPipeline(running.id),
			{ preloadedState: signedInState() },
		);
		await waitFor(() => expect(result.current.pipeline).toBeDefined());

		store.dispatch(
			api.util.invalidateTags([{ type: 'Pipeline', id: pipeline().id }]),
		);
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(gets).toHaveLength(1);

		store.dispatch(
			api.util.invalidateTags([{ type: 'Pipeline', id: running.id }]),
		);
		await waitFor(() => expect(gets).toHaveLength(2));
	});

	it('WHEN the id changes THEN the previous pipeline never shows as the new one', async () => {
		const first = pipeline({ status: 'RUNNING' });
		const second = pipeline({ status: 'COMPLETED' });
		answer(first);
		answer(second);

		const { result, rerender } = renderHookWithProviders(
			({ id }: { id: string }) => useGetPipeline(id),
			{ preloadedState: signedInState(), initialProps: { id: first.id } },
		);
		await waitFor(() => expect(result.current.pipeline).toStrictEqual(first));

		rerender({ id: second.id });
		expect(result.current.pipeline).toBeUndefined();
		expect(result.current.isLoading).toBe(true);
		await waitFor(() => expect(result.current.pipeline).toStrictEqual(second));
	});

	it('WHEN refetch is called THEN the pipeline is fetched again', async () => {
		const running = pipeline({ status: 'RUNNING' });
		const gets = answer(running);
		const { result } = renderHookWithProviders(
			() => useGetPipeline(running.id),
			{ preloadedState: signedInState() },
		);
		await waitFor(() => expect(result.current.pipeline).toBeDefined());

		result.current.refetch();

		await waitFor(() => expect(gets).toHaveLength(2));
	});
});
