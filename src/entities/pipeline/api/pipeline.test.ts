import { configureStore, type Middleware } from '@reduxjs/toolkit';
import { waitFor } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { makeStore } from '@/app/store';

import {
	api,
	clearAccessToken,
	countJobEvent,
	countSocketConnect,
	setAccessToken,
} from '@/shared/api';
import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { deferred, settle } from '@/__tests__/async';
import {
	fakeAccessToken,
	fakeUuid,
	FIXTURE_TIMES,
	pipeline,
	pipelineSummary,
	startedPipeline,
	uploadSlip,
} from '@/__tests__/fixtures';

import type { Pipeline } from '../model/pipeline';
import { pipelineApi } from './pipeline';

type Store = ReturnType<typeof makeStore>;

function holdRequests(method: 'get' | 'post', path: string, answer: unknown) {
	const seen: string[] = [];
	let release: () => void = () => {};
	const held = new Promise<void>((resolve) => {
		release = resolve;
	});
	server.use(
		http[method](`${apiUrl}${path}`, async ({ request }) => {
			seen.push(request.url);
			await held;
			return ok(answer, { status: method === 'post' ? 202 : 200 });
		}),
	);
	return { seen, release };
}

const cachedPipeline = (store: Store, id: string) =>
	pipelineApi.endpoints.getPipeline.select(id)(store.getState()).data;

const start = (store: Store) =>
	store.dispatch(
		pipelineApi.endpoints.startPipeline.initiate({
			key: uploadSlip().key,
			idempotencyKey: fakeUuid(),
		}),
	);

function failedImport() {
	const { replayed: _replayed, ...answered } = startedPipeline();
	const failed: Pipeline = {
		...answered,
		status: 'FAILED',
		jobs: {
			'import.csv': { DEAD_LETTERED: 1 },
			'pipeline.finalize': { SUCCEEDED: 1 },
		},
		summary: pipelineSummary('FAILED'),
		finishedAt: FIXTURE_TIMES.finished,
	};
	return { answer: { ...answered, replayed: false }, answered, failed };
}

const MISSING = 'missing';

// Each read takes the next answer, the last one repeating; `whileOut` runs while the read is out.
function answerReads(
	id: string,
	answers: (Pipeline | typeof MISSING)[],
	whileOut: () => void = () => {},
): string[] {
	const reads: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(id)}`, () => {
			const answer = answers[Math.min(reads.length, answers.length - 1)];
			reads.push(id);
			whileOut();
			return answer === MISSING
				? fail(404, 'PIPELINE_NOT_FOUND', 'Pipeline not found')
				: ok(answer);
		}),
	);
	return reads;
}

function runningAndFailed() {
	const running = pipeline({ status: 'RUNNING' });
	const failed: Pipeline = {
		...pipeline({ status: 'FAILED' }),
		id: running.id,
		importJobId: running.importJobId,
	};
	return { running, failed };
}

const read = (store: Store, id: string) =>
	store.dispatch(pipelineApi.endpoints.getPipeline.initiate(id));

// RTK skips an initiate on a pending entry and counts the skip as a request that ended.
function storeRecordingSkippedReads() {
	const skipped: unknown[] = [];
	const record: Middleware = () => (next) => (action) => {
		if (
			pipelineApi.endpoints.getPipeline.matchRejected(action) &&
			action.meta.condition
		) {
			skipped.push(action);
		}
		return next(action);
	};
	const store = configureStore({
		reducer: { [api.reducerPath]: api.reducer },
		middleware: (getDefaultMiddleware) =>
			getDefaultMiddleware().concat(api.middleware, record),
	});
	return { store, skipped };
}

function holdEach(count: number) {
	const releases: (() => void)[] = [];
	const held = Array.from(
		{ length: count },
		() =>
			new Promise<void>((resolve) => {
				releases.push(resolve);
			}),
	);
	return { held, releases };
}

describe('startPipeline: job events and the answer', () => {
	it('WHEN a job event lands while the start is on its way THEN getPipeline holds the answer at once and one GET brings the pipeline as it now is', async () => {
		const store = makeStore();
		const { answer, answered, failed } = failedImport();
		const post = holdRequests('post', API_ROUTES.PIPELINES.CREATE, answer);
		const read = holdRequests(
			'get',
			API_ROUTES.PIPELINES.BY_ID(answered.id),
			failed,
		);

		const started = start(store);
		await waitFor(() => expect(post.seen).toHaveLength(1));
		countJobEvent();
		post.release();
		await started;

		await waitFor(() => expect(read.seen).toHaveLength(1));
		expect(cachedPipeline(store, answered.id)).toStrictEqual(answered);
		read.release();
		await waitFor(() =>
			expect(cachedPipeline(store, answered.id)).toStrictEqual(failed),
		);
		expect(read.seen).toHaveLength(1);
	});

	it('WHEN the only job event landed before the start was sent THEN no GET follows the answer', async () => {
		const store = makeStore();
		const { answer, answered } = failedImport();
		const post = holdRequests('post', API_ROUTES.PIPELINES.CREATE, answer);
		const read = holdRequests(
			'get',
			API_ROUTES.PIPELINES.BY_ID(answered.id),
			answered,
		);
		countJobEvent();

		const started = start(store);
		post.release();
		await started;
		await settle();

		expect(cachedPipeline(store, answered.id)).toStrictEqual(answered);
		expect(read.seen).toHaveLength(0);
	});

	it('WHEN a read sent before a replayed answer lands after it THEN getPipeline keeps the answer, from one more read', async () => {
		const store = makeStore();
		const { answered, failed } = failedImport();
		const { releases, held } = holdEach(1);
		const reads: Pipeline[] = [];
		server.use(
			http.get(
				`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(answered.id)}`,
				async () => {
					const answer = reads.length === 0 ? answered : failed;
					reads.push(answer);
					if (answer === answered) await held[0];
					return ok(answer);
				},
			),
		);
		holdRequests('post', API_ROUTES.PIPELINES.CREATE, {
			...failed,
			replayed: true,
		}).release();
		read(store, answered.id);
		await waitFor(() => expect(reads).toHaveLength(1));

		await start(store);
		await settle();
		releases[0]();
		await settle();

		expect(cachedPipeline(store, answered.id)).toStrictEqual(failed);
		expect(reads).toStrictEqual([answered, failed]);
	});

	// The read that was out answers first in each; the rest answer in order, the last repeating.
	function answerAfterAReadOut(id: string, answers: Pipeline[]) {
		const firstRead = deferred();
		const reads: Pipeline[] = [];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(id)}`, async () => {
				const answer = answers[Math.min(reads.length, answers.length - 1)];
				reads.push(answer);
				if (reads.length === 1) await firstRead.promise;
				else countJobEvent();
				return ok(answer);
			}),
		);
		return { reads, releaseFirstRead: firstRead.resolve };
	}

	it('WHEN a read was out as a final answer landed and events overtook the forced read THEN it is read once more', async () => {
		const store = makeStore();
		const done = pipeline({ status: 'COMPLETED_WITH_ERRORS' });
		const retried: Pipeline = {
			...done,
			jobs: { ...done.jobs, 'ai.enrich': { SUCCEEDED: 5, QUEUED: 1 } },
		};
		const { reads, releaseFirstRead } = answerAfterAReadOut(done.id, [
			done,
			retried,
			done,
		]);
		holdRequests('post', API_ROUTES.PIPELINES.CREATE, {
			...done,
			replayed: true,
		}).release();
		read(store, done.id);
		await waitFor(() => expect(reads).toHaveLength(1));

		await start(store);
		await waitFor(() => expect(reads).toHaveLength(3));
		releaseFirstRead();
		await settle();

		expect(reads).toStrictEqual([done, retried, done]);
		expect(cachedPipeline(store, done.id)).toStrictEqual(done);
	});

	it('WHEN a read was out as an unfinished answer landed THEN events during the forced read add no read', async () => {
		const store = makeStore();
		const { running, failed } = runningAndFailed();
		const { reads, releaseFirstRead } = answerAfterAReadOut(running.id, [
			failed,
			running,
		]);
		holdRequests('post', API_ROUTES.PIPELINES.CREATE, {
			...running,
			replayed: true,
		}).release();
		read(store, running.id);
		await waitFor(() => expect(reads).toHaveLength(1));

		await start(store);
		await waitFor(() => expect(reads).toHaveLength(2));
		await settle();
		releaseFirstRead();
		await settle();

		expect(reads).toHaveLength(2);
	});
});

describe('getPipeline: job events and a first read', () => {
	it('WHEN events land while the first read is out and it lands unfinished THEN it is read once more', async () => {
		const store = makeStore();
		const { running, failed } = runningAndFailed();
		const reads = answerReads(running.id, [running, failed], countJobEvent);

		read(store, running.id);

		await waitFor(() =>
			expect(cachedPipeline(store, running.id)).toStrictEqual(failed),
		);
		expect(reads).toHaveLength(2);
	});

	it('WHEN events land while the first read is out and it lands final THEN it is not read again', async () => {
		const store = makeStore();
		const { running, failed } = runningAndFailed();
		const reads = answerReads(running.id, [failed, running], countJobEvent);

		read(store, running.id);
		await waitFor(() =>
			expect(cachedPipeline(store, running.id)).toStrictEqual(failed),
		);
		await settle();

		expect(reads).toHaveLength(1);
	});

	it('WHEN the first read fails while events land THEN it is not read again', async () => {
		const store = makeStore();
		const { running } = runningAndFailed();
		const reads = answerReads(running.id, [MISSING], countJobEvent);

		read(store, running.id);
		await waitFor(() =>
			expect(
				pipelineApi.endpoints.getPipeline.select(running.id)(store.getState())
					.isError,
			).toBe(true),
		);
		await settle();

		expect(reads).toHaveLength(1);
	});

	it('WHEN events land during every read and the pipeline stays unfinished THEN one read follows the first, no more', async () => {
		const store = makeStore();
		const { running } = runningAndFailed();
		const reads = answerReads(running.id, [running], countJobEvent);

		read(store, running.id);
		await waitFor(() => expect(reads).toHaveLength(2));
		await settle();

		expect(reads).toHaveLength(2);
	});

	it('WHEN the entry already holds a copy THEN events during its refetch add no read', async () => {
		const store = makeStore();
		const { running } = runningAndFailed();
		const reads = answerReads(running.id, [running], countJobEvent);
		await store.dispatch(
			pipelineApi.util.upsertQueryData('getPipeline', running.id, running),
		);

		await read(store, running.id).refetch();
		await settle();

		expect(reads).toHaveLength(1);
	});

	it('WHEN events land while a final copy is refetched and the refetch lands unfinished THEN it is read once more', async () => {
		const store = makeStore();
		const done = pipeline({ status: 'COMPLETED_WITH_ERRORS' });
		const retried: Pipeline = {
			...done,
			jobs: { ...done.jobs, 'ai.enrich': { SUCCEEDED: 5, QUEUED: 1 } },
		};
		const settled: Pipeline = {
			...done,
			jobs: { ...done.jobs, 'ai.enrich': { SUCCEEDED: 6 } },
		};
		const refetch = deferred();
		const reads: Pipeline[] = [];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(done.id)}`, async () => {
				const answer = [done, retried][reads.length] ?? settled;
				reads.push(answer);
				if (answer === retried) await refetch.promise;
				return ok(answer);
			}),
		);
		await read(store, done.id);

		store.dispatch(
			api.util.invalidateTags([{ type: 'Pipeline', id: done.id }]),
		);
		await waitFor(() => expect(reads).toHaveLength(2));
		countJobEvent();
		refetch.resolve();

		await waitFor(() =>
			expect(cachedPipeline(store, done.id)).toStrictEqual(settled),
		);
		await settle();
		expect(reads).toStrictEqual([done, retried, settled]);
	});

	it('WHEN a final copy is refetched and lands final while events land THEN it is not read again', async () => {
		const store = makeStore();
		const done = pipeline({ status: 'COMPLETED' });
		const reads = answerReads(done.id, [done]);
		await read(store, done.id);

		const refetched = store.dispatch(
			pipelineApi.endpoints.getPipeline.initiate(done.id, {
				subscribe: false,
				forceRefetch: true,
			}),
		);
		countJobEvent();
		await refetched;
		await settle();

		expect(reads).toHaveLength(2);
	});

	it('WHEN a connect’s refetch is already out as an overtaken first read lands THEN no read is started on it, and the last event during that refetch still reads it again', async () => {
		const { store, skipped } = storeRecordingSkippedReads();
		const { running, failed } = runningAndFailed();
		const { held, releases } = holdEach(2);
		const reads: Pipeline[] = [];
		server.use(
			http.get(
				`${apiUrl}${API_ROUTES.PIPELINES.BY_ID(running.id)}`,
				async () => {
					const index = reads.length;
					const answer = index < held.length ? running : failed;
					reads.push(answer);
					await held[index];
					return ok(answer);
				},
			),
		);
		const cached = () =>
			pipelineApi.endpoints.getPipeline.select(running.id)(store.getState())
				.data;

		store.dispatch(pipelineApi.endpoints.getPipeline.initiate(running.id));
		await waitFor(() => expect(reads).toHaveLength(1));
		countSocketConnect();
		store.dispatch(api.util.invalidateTags(['Pipeline']));
		releases[0]();
		await waitFor(() => expect(reads).toHaveLength(2));
		store.dispatch(
			api.util.invalidateTags([{ type: 'Pipeline', id: running.id }]),
		);
		releases[1]();

		await waitFor(() => expect(cached()).toStrictEqual(failed));
		expect(reads).toStrictEqual([running, running, failed]);
		expect(skipped).toStrictEqual([]);
	});
});

describe('an answer that lands after the session changed', () => {
	function signOut(store: Store) {
		clearAccessToken();
		store.dispatch(api.util.resetApiState());
	}

	it('WHEN the user signs out while a start is out THEN its answer writes nothing and reads nothing', async () => {
		setAccessToken(fakeAccessToken());
		const store = makeStore();
		const { answer, answered } = failedImport();
		const post = holdRequests('post', API_ROUTES.PIPELINES.CREATE, answer);
		const reads = answerReads(answered.id, [answered]);

		const started = start(store);
		await waitFor(() => expect(post.seen).toHaveLength(1));
		countJobEvent();
		signOut(store);
		post.release();
		await started;
		await settle();

		expect(cachedPipeline(store, answered.id)).toBeUndefined();
		expect(reads).toHaveLength(0);
	});

	it('WHEN the user signs out while an overtaken first read is out THEN no read follows it', async () => {
		setAccessToken(fakeAccessToken());
		const store = makeStore();
		const { running } = runningAndFailed();
		const reads = answerReads(running.id, [running], () => {
			countJobEvent();
			signOut(store);
		});

		read(store, running.id);
		await waitFor(() => expect(reads).toHaveLength(1));
		await settle();

		expect(reads).toHaveLength(1);
		expect(cachedPipeline(store, running.id)).toBeUndefined();
	});
});
