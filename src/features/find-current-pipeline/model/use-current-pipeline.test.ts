import { waitFor } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import type { Job } from '@/entities/job';
import type { Pipeline, PipelineStatus } from '@/entities/pipeline';

import { api } from '@/shared/api';
import {
	apiUrl,
	expectOffContractAnswer,
	fail,
	ok,
	page,
	server,
	TEST_REQUEST_ID,
} from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { deferred } from '@/__tests__/async';
import { job, pipeline } from '@/__tests__/fixtures';
import { type Answer, inSequence } from '@/__tests__/sequence';
import { renderHookWithProviders, signedInState } from '@/__tests__/test-utils';

import { useCurrentPipeline } from './use-current-pipeline';

function serve(path: string, ...answers: Answer[]): string[] {
	const searches: string[] = [];
	const next = inSequence(answers);
	server.use(
		http.get(`${apiUrl}${path}`, ({ request }) => {
			searches.push(new URL(request.url).search);
			return next()();
		}),
	);
	return searches;
}

function serveImports(...lists: Job[][]): string[] {
	return serve(
		API_ROUTES.JOBS.LIST,
		...lists.map((items) => () => ok(page(items))),
	);
}

function servePipeline(...answers: Pipeline[]): string[] {
	return serve(
		API_ROUTES.PIPELINES.BY_ID(answers[0].id),
		...answers.map((answer) => () => ok(answer)),
	);
}

function importOf(run: Pipeline | null): Job {
	return job({
		type: 'import.csv',
		status: 'SUCCEEDED',
		pipelineId: run?.id ?? null,
	});
}

function renderCurrentPipeline() {
	const renders: ReturnType<typeof useCurrentPipeline>[] = [];
	const rendered = renderHookWithProviders(
		() => {
			const current = useCurrentPipeline();
			renders.push(current);
			return current;
		},
		{ preloadedState: signedInState() },
	);
	return { ...rendered, renders };
}

describe('useCurrentPipeline', () => {
	it('WHEN it looks THEN it asks for the 5 newest imports and GETs only the newest pipeline (OVER-01, M1)', async () => {
		const [running, older] = [pipeline(), pipeline({ status: 'COMPLETED' })];
		const searches = serveImports([importOf(running), importOf(older)]);
		const gets = servePipeline(running);

		const { result } = renderCurrentPipeline();

		await waitFor(() => expect(result.current.pipeline).toStrictEqual(running));
		expect(result.current).toMatchObject({ isLoading: false, error: null });
		expect(searches).toStrictEqual(['?type=import.csv&limit=5']);
		expect(gets).toHaveLength(1);
	});

	it('WHEN the newest import has no pipelineId THEN it is skipped for the next one that has (IMPORT-14)', async () => {
		const running = pipeline();
		serveImports([importOf(null), importOf(running), importOf(pipeline())]);
		servePipeline(running);

		const { result } = renderCurrentPipeline();

		await waitFor(() => expect(result.current.pipeline).toStrictEqual(running));
		expect(result.current.isRunning).toBe(true);
	});

	it("WHEN it follows an import's pipelineId THEN importJob is that import, not a newer one without a pipeline (OVER-01)", async () => {
		const running = pipeline();
		const followed = importOf(running);
		serveImports([importOf(null), followed, importOf(pipeline())]);
		servePipeline(running);

		const { result } = renderCurrentPipeline();

		await waitFor(() => expect(result.current.pipeline).toStrictEqual(running));
		expect(result.current.importJob).toStrictEqual(followed);
	});

	it.each([
		['no imports', []],
		['only imports without a pipeline', [importOf(null), importOf(null)]],
	])(
		'WHEN the list holds %s THEN pipeline and importJob are null, isRunning is false and no pipeline is fetched',
		async (_case, imports) => {
			serveImports(imports);

			const { result } = renderCurrentPipeline();

			await waitFor(() => expect(result.current.isLoading).toBe(false));
			expect(result.current).toMatchObject({
				pipeline: null,
				importJob: null,
				isRunning: false,
				error: null,
			});
		},
	);

	it.each<[PipelineStatus, boolean]>([
		['RUNNING', true],
		['COMPLETED', false],
		['COMPLETED_WITH_ERRORS', false],
		['FAILED', false],
	])(
		'WHEN the pipeline is %s THEN isRunning is %s (IMPORT-14, PROD-15)',
		async (status, isRunning) => {
			const current = pipeline({ status });
			serveImports([importOf(current)]);
			servePipeline(current);

			const { result } = renderCurrentPipeline();

			await waitFor(() => expect(result.current.pipeline).not.toBeNull());
			expect(result.current.isRunning).toBe(isRunning);
		},
	);

	it("WHEN the pipeline has a status this build doesn't know THEN isRunning is false, as the API blocks a start only on RUNNING", async () => {
		expectOffContractAnswer('a pipeline status a later API may add');
		const current = {
			...pipeline({ status: 'COMPLETED' }),
			status: 'CANCELLED' as PipelineStatus,
		};
		serveImports([importOf(current)]);
		servePipeline(current);

		const { result } = renderCurrentPipeline();

		await waitFor(() => expect(result.current.pipeline).not.toBeNull());
		expect(result.current.isRunning).toBe(false);
	});

	it('WHEN the list or the pipeline is still loading THEN it never reports "no pipeline"', async () => {
		const running = pipeline();
		const list = deferred();
		serve(API_ROUTES.JOBS.LIST, async () => {
			await list.promise;
			return ok(page([importOf(running)]));
		});
		servePipeline(running);

		const { result, renders } = renderCurrentPipeline();

		expect(result.current).toMatchObject({
			pipeline: null,
			isRunning: false,
			isLoading: true,
			error: null,
		});
		list.resolve();
		await waitFor(() => expect(result.current.pipeline).toStrictEqual(running));
		const unknown = renders.filter((render) => render.pipeline === null);
		expect(unknown.length).toBeGreaterThan(0);
		expect(unknown.every((render) => render.isLoading)).toBe(true);
	});

	it('WHEN a newer import with a pipeline appears THEN the hook follows it and the old pipeline never passes for the new one', async () => {
		const [finished, started] = [
			pipeline({ status: 'COMPLETED' }),
			pipeline({ status: 'RUNNING' }),
		];
		serveImports([importOf(finished)], [importOf(started), importOf(finished)]);
		servePipeline(finished);
		const answer = deferred();
		serve(API_ROUTES.PIPELINES.BY_ID(started.id), async () => {
			await answer.promise;
			return ok(started);
		});
		const { result, store } = renderCurrentPipeline();
		await waitFor(() =>
			expect(result.current.pipeline).toStrictEqual(finished),
		);

		store.dispatch(api.util.invalidateTags([{ type: 'Job', id: 'LIST' }]));

		await waitFor(() => expect(result.current.isLoading).toBe(true));
		expect(result.current).toMatchObject({ pipeline: null, isRunning: false });
		answer.resolve();
		await waitFor(() => expect(result.current.pipeline).toStrictEqual(started));
		expect(result.current.isRunning).toBe(true);
	});

	it('WHEN the running pipeline finishes and its tag is invalidated THEN isRunning turns false without a new list request', async () => {
		const running = pipeline();
		const searches = serveImports([importOf(running)]);
		servePipeline(running, { ...running, status: 'COMPLETED' });
		const { result, store } = renderCurrentPipeline();
		await waitFor(() => expect(result.current.isRunning).toBe(true));

		store.dispatch(
			api.util.invalidateTags([{ type: 'Pipeline', id: running.id }]),
		);

		await waitFor(() => expect(result.current.isRunning).toBe(false));
		expect(result.current.pipeline?.status).toBe('COMPLETED');
		expect(searches).toHaveLength(1);
	});

	it('WHEN the list fails THEN error is a RelayError and no pipeline is fetched', async () => {
		serve(API_ROUTES.JOBS.LIST, () =>
			fail(500, 'INTERNAL_ERROR', 'Internal server error'),
		);

		const { result } = renderCurrentPipeline();

		await waitFor(() => expect(result.current.error).not.toBeNull());
		expect(result.current.error).toMatchObject({
			kind: 'api',
			status: 500,
			code: 'INTERNAL_ERROR',
			requestId: TEST_REQUEST_ID,
		});
		expect(result.current).toMatchObject({
			pipeline: null,
			isRunning: false,
			isLoading: false,
		});
	});

	it('WHEN the pipeline answers PIPELINE_NOT_FOUND THEN error is a RelayError and nothing passes for the pipeline', async () => {
		const missing = pipeline();
		serveImports([importOf(missing)]);
		serve(API_ROUTES.PIPELINES.BY_ID(missing.id), () =>
			fail(404, 'PIPELINE_NOT_FOUND', 'Pipeline not found'),
		);

		const { result } = renderCurrentPipeline();

		await waitFor(() => expect(result.current.error).not.toBeNull());
		expect(result.current.error).toMatchObject({
			kind: 'api',
			status: 404,
			code: 'PIPELINE_NOT_FOUND',
			requestId: TEST_REQUEST_ID,
		});
		expect(result.current).toMatchObject({
			pipeline: null,
			isRunning: false,
			isLoading: false,
		});
	});

	it('WHEN a later list request fails THEN the error shows next to the pipeline the last answer named', async () => {
		const running = pipeline();
		serve(
			API_ROUTES.JOBS.LIST,
			() => ok(page([importOf(running)])),
			() => fail(500, 'INTERNAL_ERROR', 'Internal server error'),
		);
		servePipeline(running);
		const { result, store } = renderCurrentPipeline();
		await waitFor(() => expect(result.current.pipeline).toStrictEqual(running));

		store.dispatch(api.util.invalidateTags([{ type: 'Job', id: 'LIST' }]));

		await waitFor(() => expect(result.current.error).not.toBeNull());
		expect(result.current).toMatchObject({
			pipeline: running,
			isRunning: true,
			error: { code: 'INTERNAL_ERROR' },
		});
	});

	it('WHEN retry follows a failed list THEN the list is asked again and the pipeline found', async () => {
		const running = pipeline();
		const searches = serve(
			API_ROUTES.JOBS.LIST,
			() => fail(500, 'INTERNAL_ERROR', 'Internal server error'),
			() => ok(page([importOf(running)])),
		);
		servePipeline(running);
		const { result } = renderCurrentPipeline();
		await waitFor(() => expect(result.current.error).not.toBeNull());

		result.current.retry();

		await waitFor(() => expect(result.current.pipeline).toStrictEqual(running));
		expect(result.current.error).toBeNull();
		expect(searches).toHaveLength(2);
	});

	it('WHEN retry follows a failed pipeline THEN the pipeline is asked again', async () => {
		const running = pipeline();
		serveImports([importOf(running)]);
		const gets = serve(
			API_ROUTES.PIPELINES.BY_ID(running.id),
			() => fail(500, 'INTERNAL_ERROR', 'Internal server error'),
			() => ok(running),
		);
		const { result } = renderCurrentPipeline();
		await waitFor(() => expect(result.current.error).not.toBeNull());

		result.current.retry();

		await waitFor(() => expect(result.current.pipeline).toStrictEqual(running));
		expect(result.current.error).toBeNull();
		expect(gets).toHaveLength(2);
	});

	it('WHEN refresh is called THEN the list and the pipeline are both asked again, and it is refreshing until both have answered', async () => {
		const running = pipeline();
		const finished = pipeline({ id: running.id, status: 'COMPLETED' });
		const searches = serveImports([importOf(running)], [importOf(running)]);
		const pipelineAnswer = deferred();
		const gets = serve(
			API_ROUTES.PIPELINES.BY_ID(running.id),
			() => ok(running),
			async () => {
				await pipelineAnswer.promise;
				return ok(finished);
			},
		);
		const { result } = renderCurrentPipeline();
		await waitFor(() => expect(result.current.pipeline).toStrictEqual(running));
		let isDone = false;

		const refreshing = result.current.refresh().then(() => {
			isDone = true;
		});
		await waitFor(() => expect(searches).toHaveLength(2));
		await waitFor(() => expect(gets).toHaveLength(2));
		expect(isDone).toBe(false);
		expect(result.current.isRefreshing).toBe(true);
		pipelineAnswer.resolve();
		await refreshing;

		await waitFor(() => expect(result.current.isRefreshing).toBe(false));
		await waitFor(() =>
			expect(result.current.pipeline).toStrictEqual(finished),
		);
	});
});
