import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { api } from '@/shared/api';
import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { job, jobUpdatedEvent, pipeline } from '@/__tests__/fixtures';
import { renderHookWithProviders, signedInState } from '@/__tests__/test-utils';

import type { Pipeline, PipelineJobCounts } from './pipeline';
import { refreshUnfinishedPipelines } from './refresh-unfinished-pipelines';
import { useGetPipeline } from './use-get-pipeline';

const ANY_EVENT = jobUpdatedEvent(
	job({ type: 'ai.enrich', status: 'RUNNING' }),
);

function answerPipelines(pipelines: Pipeline[]): Map<string, number> {
	const gets = new Map<string, number>();
	server.use(
		...pipelines.map((cached) =>
			http.get(`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(cached.id)}`, () => {
				gets.set(cached.id, (gets.get(cached.id) ?? 0) + 1);
				return ok(cached);
			}),
		),
	);
	return gets;
}

async function mountPipelines(pipelines: Pipeline[]) {
	const gets = answerPipelines(pipelines);
	const { store } = renderHookWithProviders(() => null, {
		preloadedState: signedInState(),
	});
	for (const cached of pipelines) {
		const { result } = renderHookWithProviders(
			() => useGetPipeline(cached.id),
			{ store },
		);
		await waitFor(() => expect(result.current.pipeline).toBeDefined());
	}
	return { store, gets };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

describe('refreshUnfinishedPipelines', () => {
	it('WHEN a cached pipeline is RUNNING THEN any event returns its tag', async () => {
		const running = pipeline({ status: 'RUNNING' });
		const { store } = await mountPipelines([running]);

		expect(store.dispatch(refreshUnfinishedPipelines(ANY_EVENT))).toStrictEqual(
			[{ type: 'Pipeline', id: running.id }],
		);
	});

	it('WHEN a RUNNING pipeline has every batch counted SUCCEEDED (its summary step writing) THEN it still returns its tag', async () => {
		const summarising = pipeline({
			status: 'RUNNING',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 6 },
				'image.process': { SUCCEEDED: 3 },
			},
		});
		const { store } = await mountPipelines([summarising]);

		expect(store.dispatch(refreshUnfinishedPipelines(ANY_EVENT))).toStrictEqual(
			[{ type: 'Pipeline', id: summarising.id }],
		);
	});

	it.each<[string, PipelineJobCounts]>([
		[
			'an AI batch QUEUED again',
			{
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 4, QUEUED: 1 },
				'image.process': { SUCCEEDED: 3 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
		],
		[
			'an image batch RUNNING again',
			{
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 5 },
				'image.process': { SUCCEEDED: 2, RUNNING: 1 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
		],
	])(
		'WHEN a COMPLETED_WITH_ERRORS pipeline holds %s THEN any event returns its tag',
		async (_case, jobs) => {
			const retried = pipeline({ status: 'COMPLETED_WITH_ERRORS', jobs });
			const { store } = await mountPipelines([retried]);

			expect(
				store.dispatch(refreshUnfinishedPipelines(ANY_EVENT)),
			).toStrictEqual([{ type: 'Pipeline', id: retried.id }]);
		},
	);

	it('WHEN a FAILED pipeline’s import is retried (the import RUNNING) THEN any event returns its tag', async () => {
		const reimporting = pipeline({
			status: 'FAILED',
			jobs: {
				'import.csv': { RUNNING: 1 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
		});
		const { store } = await mountPipelines([reimporting]);

		expect(store.dispatch(refreshUnfinishedPipelines(ANY_EVENT))).toStrictEqual(
			[{ type: 'Pipeline', id: reimporting.id }],
		);
	});

	it('WHEN a COMPLETED_WITH_ERRORS pipeline holds only SUCCEEDED and DEAD_LETTERED counts THEN it returns nothing', async () => {
		const settled = pipeline({
			status: 'COMPLETED_WITH_ERRORS',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 4, DEAD_LETTERED: 1 },
				'image.process': { SUCCEEDED: 3 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
		});
		const { store } = await mountPipelines([settled]);

		expect(store.dispatch(refreshUnfinishedPipelines(ANY_EVENT))).toStrictEqual(
			[],
		);
	});

	it.each(['COMPLETED', 'COMPLETED_WITH_ERRORS', 'FAILED'] as const)(
		'WHEN a %s pipeline has no QUEUED or RUNNING count THEN it returns nothing',
		async (status) => {
			const final = pipeline({ status });
			const { store } = await mountPipelines([final]);

			expect(
				store.dispatch(refreshUnfinishedPipelines(ANY_EVENT)),
			).toStrictEqual([]);
		},
	);

	it('WHEN several pipelines are cached THEN only the unfinished ones’ tags come back', async () => {
		const running = pipeline({ status: 'RUNNING' });
		const done = pipeline({ status: 'COMPLETED' });
		const retried = pipeline({
			status: 'COMPLETED_WITH_ERRORS',
			jobs: { 'ai.enrich': { SUCCEEDED: 4, QUEUED: 1 } },
		});
		const { store } = await mountPipelines([running, done, retried]);

		const tags = store.dispatch(refreshUnfinishedPipelines(ANY_EVENT));

		expect(tags).toHaveLength(2);
		expect(tags).toEqual(
			expect.arrayContaining([
				{ type: 'Pipeline', id: running.id },
				{ type: 'Pipeline', id: retried.id },
			]),
		);
	});

	it('WHEN no pipeline is cached THEN it returns nothing', () => {
		const { store } = renderHookWithProviders(() => null, {
			preloadedState: signedInState(),
		});

		expect(store.dispatch(refreshUnfinishedPipelines(ANY_EVENT))).toStrictEqual(
			[],
		);
	});

	it('WHEN a cached getPipeline failed and holds no data THEN it returns nothing', async () => {
		const missing = pipeline({ status: 'RUNNING' });
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(missing.id)}`, () =>
				fail(404, 'PIPELINE_NOT_FOUND', 'Pipeline not found'),
			),
		);
		const { store, result } = renderHookWithProviders(
			() => useGetPipeline(missing.id),
			{ preloadedState: signedInState() },
		);
		await waitFor(() => expect(result.current.error).not.toBeNull());

		expect(store.dispatch(refreshUnfinishedPipelines(ANY_EVENT))).toStrictEqual(
			[],
		);
	});

	it('WHEN a pipeline’s first read is still on its way THEN any event returns its tag, and the pipeline refetches once that read lands', async () => {
		const running = pipeline({ status: 'RUNNING' });
		const failed: Pipeline = {
			...pipeline({ status: 'FAILED' }),
			id: running.id,
			importJobId: running.importJobId,
		};
		let release: () => void = () => {};
		const firstReadHeld = new Promise<void>((resolve) => {
			release = resolve;
		});
		const reads: Pipeline[] = [];
		server.use(
			http.get(
				`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(running.id)}`,
				async () => {
					const answer = reads.length === 0 ? running : failed;
					reads.push(answer);
					if (answer === running) await firstReadHeld;
					return ok(answer);
				},
			),
		);
		const { store, result } = renderHookWithProviders(
			() => useGetPipeline(running.id),
			{ preloadedState: signedInState() },
		);
		await waitFor(() => expect(reads).toHaveLength(1));

		const tags = store.dispatch(refreshUnfinishedPipelines(ANY_EVENT));
		expect(tags).toStrictEqual([{ type: 'Pipeline', id: running.id }]);

		act(() => {
			store.dispatch(api.util.invalidateTags(tags));
		});
		release();

		await waitFor(() => expect(result.current.pipeline?.status).toBe('FAILED'));
		expect(reads).toHaveLength(2);
	});

	it('WHEN it runs on a burst of events THEN it sends no request and invalidates nothing itself', async () => {
		const running = pipeline({ status: 'RUNNING' });
		const { store, gets } = await mountPipelines([running]);

		for (let i = 0; i < 200; i += 1) {
			store.dispatch(refreshUnfinishedPipelines(ANY_EVENT));
		}
		await settle();

		expect(gets.get(running.id)).toBe(1);
	});

	it('WHEN the tags it returns are invalidated THEN only the unfinished mounted pipeline refetches', async () => {
		const running = pipeline({ status: 'RUNNING' });
		const done = pipeline({ status: 'COMPLETED' });
		const { store, gets } = await mountPipelines([running, done]);

		store.dispatch(
			api.util.invalidateTags(
				store.dispatch(refreshUnfinishedPipelines(ANY_EVENT)),
			),
		);

		await waitFor(() => expect(gets.get(running.id)).toBe(2));
		await settle();
		expect(gets.get(done.id)).toBe(1);
	});

	it('WHEN the refetch answers the pipeline final THEN the next event returns nothing', async () => {
		const running = pipeline({ status: 'RUNNING' });
		const { store } = await mountPipelines([running]);
		const refetches = answerPipelines([
			{ ...pipeline({ status: 'COMPLETED' }), id: running.id },
		]);

		store.dispatch(
			api.util.invalidateTags(
				store.dispatch(refreshUnfinishedPipelines(ANY_EVENT)),
			),
		);
		await waitFor(() =>
			expect(
				store.dispatch(refreshUnfinishedPipelines(ANY_EVENT)),
			).toStrictEqual([]),
		);
		expect(refetches.get(running.id)).toBe(1);
	});
});
