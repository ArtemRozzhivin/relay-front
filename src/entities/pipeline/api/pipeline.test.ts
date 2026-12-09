import { waitFor } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { makeStore } from '@/app/store';

import { apiUrl, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import {
	fakeUuid,
	FIXTURE_TIMES,
	job,
	jobUpdatedEvent,
	pipelineSummary,
	startedPipeline,
	uploadSlip,
} from '@/__tests__/fixtures';

import type { Pipeline } from '../model/pipeline';
import { refreshUnfinishedPipelines } from '../model/refresh-unfinished-pipelines';
import { pipelineApi } from './pipeline';

type Store = ReturnType<typeof makeStore>;

const settle = () => new Promise((done) => setTimeout(done, 50));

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
	const importDied = jobUpdatedEvent(
		job({
			type: 'import.csv',
			status: 'DEAD_LETTERED',
			pipelineId: answered.id,
			id: answered.importJobId,
		}),
	);
	return {
		answer: { ...answered, replayed: false },
		answered,
		failed,
		importDied,
	};
}

describe('startPipeline: job events and the answer', () => {
	it('WHEN a job event lands while the start is on its way THEN getPipeline holds the answer at once and one GET brings the pipeline as it now is', async () => {
		const store = makeStore();
		const { answer, answered, failed, importDied } = failedImport();
		const post = holdRequests('post', API_ROUTES.PIPELINES.CREATE, answer);
		const read = holdRequests(
			'get',
			API_ROUTES.PIPELINES.BY_ID(answered.id),
			failed,
		);

		const started = start(store);
		await waitFor(() => expect(post.seen).toHaveLength(1));
		store.dispatch(refreshUnfinishedPipelines(importDied));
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
		const { answer, answered, importDied } = failedImport();
		const post = holdRequests('post', API_ROUTES.PIPELINES.CREATE, answer);
		const read = holdRequests(
			'get',
			API_ROUTES.PIPELINES.BY_ID(answered.id),
			answered,
		);
		store.dispatch(refreshUnfinishedPipelines(importDied));

		const started = start(store);
		post.release();
		await started;
		await settle();

		expect(cachedPipeline(store, answered.id)).toStrictEqual(answered);
		expect(read.seen).toHaveLength(0);
	});
});
