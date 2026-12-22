import { waitFor } from '@testing-library/react';
import { http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { makeStore } from '@/app/store';

import {
	api,
	clearAccessToken,
	countSocketConnect,
	setAccessToken,
} from '@/shared/api';
import { apiUrl, fail, ok, page, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { settle } from '@/__tests__/async';
import {
	deadLetterCounts,
	fakeAccessToken,
	FIXTURE_TIMES,
	job,
	jobError,
	jobUpdatedEvent,
	pipeline,
	submittedJob,
} from '@/__tests__/fixtures';

import { applyJobEvent } from '../model/apply-job-event';
import type { DeadLetterFilter } from '../model/dead-letter-filter';
import type { Job } from '../model/job';
import type { JobUpdatedEvent } from '../model/job-updated-event';
import { jobApi } from './job';
import { DEAD_LETTERS_TAG } from './job-tags';

const probeApi = api.injectEndpoints({
	endpoints: (build) => ({
		probePipeline: build.query<unknown, string>({
			query: (id) => API_ROUTES.PIPELINES.BY_ID(id),
			providesTags: (_result, _error, id) => [{ type: 'Pipeline', id }],
		}),
	}),
});

function countRequests(method: 'get' | 'post', path: string, answer: unknown) {
	const seen: Request[] = [];
	server.use(
		http[method](`${apiUrl}${path}`, ({ request }) => {
			seen.push(request.clone());
			return ok(answer, { status: method === 'post' ? 202 : 200 });
		}),
	);
	return seen;
}

function holdRequests(method: 'get' | 'post', path: string, answer: unknown) {
	const seen: Request[] = [];
	let release: () => void = () => {};
	const held = new Promise<void>((resolve) => {
		release = resolve;
	});
	server.use(
		http[method](`${apiUrl}${path}`, async ({ request }) => {
			seen.push(request.clone());
			await held;
			return ok(answer, { status: method === 'post' ? 202 : 200 });
		}),
	);
	return { seen, release };
}

type Store = ReturnType<typeof makeStore>;

const cachedJob = (store: Store, id: string) =>
	jobApi.endpoints.getJob.select(id)(store.getState()).data;

async function answerAfter(
	route: string,
	answer: Job,
	meanwhile: () => void,
	send: () => PromiseLike<unknown>,
) {
	const held = holdRequests('post', route, answer);
	const sent = send();
	await waitFor(() => expect(held.seen).toHaveLength(1));
	meanwhile();
	held.release();
	await sent;
	await settle();
}

function answerAfterEvent(
	store: Store,
	route: string,
	answer: Job,
	event: JobUpdatedEvent,
	send: () => PromiseLike<unknown>,
) {
	return answerAfter(
		route,
		answer,
		() => store.dispatch(applyJobEvent(event)),
		send,
	);
}

function submitAfterEvent(store: Store, answer: Job, event: JobUpdatedEvent) {
	return answerAfterEvent(store, API_ROUTES.JOBS.CREATE, answer, event, () =>
		store.dispatch(
			jobApi.endpoints.submitJob.initiate({
				idempotencyKey: 'key-1',
				type: 'MOCK',
				payload: {},
			}),
		),
	);
}

describe('submitJob', () => {
	it('WHEN a job is submitted THEN the key goes in the Idempotency-Key header and not in the body (X-IDEM-01)', async () => {
		const store = makeStore();
		const answer = submittedJob();
		const seen = countRequests('post', API_ROUTES.JOBS.CREATE, answer);

		await store
			.dispatch(
				jobApi.endpoints.submitJob.initiate({
					idempotencyKey: 'key-1',
					type: 'MOCK',
					payload: { durationMs: 5000, steps: 10 },
				}),
			)
			.unwrap();

		expect(seen).toHaveLength(1);
		expect(seen[0].headers.get('Idempotency-Key')).toBe('key-1');
		await expect(seen[0].json()).resolves.toStrictEqual({
			type: 'MOCK',
			payload: { durationMs: 5000, steps: 10 },
		});
	});

	it('WHEN the answer is a replay THEN it resolves as success and getJob holds the job without `replayed` (X-IDEM-02)', async () => {
		const store = makeStore();
		const answer = submittedJob({ replayed: true });
		countRequests('post', API_ROUTES.JOBS.CREATE, answer);

		const data = await store
			.dispatch(
				jobApi.endpoints.submitJob.initiate({
					idempotencyKey: 'key-1',
					type: 'MOCK',
					payload: {},
				}),
			)
			.unwrap();

		const { replayed: _replayed, ...stored } = answer;
		expect(data.replayed).toBe(true);
		await waitFor(() =>
			expect(
				jobApi.endpoints.getJob.select(answer.id)(store.getState()).data,
			).toStrictEqual(stored),
		);
	});

	it('WHEN a submit succeeds THEN the job lists refetch', async () => {
		const store = makeStore();
		const lists = countRequests('get', API_ROUTES.JOBS.LIST, page([]));
		countRequests('post', API_ROUTES.JOBS.CREATE, submittedJob());
		await store.dispatch(jobApi.endpoints.getJobs.initiate({}));

		await store.dispatch(
			jobApi.endpoints.submitJob.initiate({
				idempotencyKey: 'key-1',
				type: 'MOCK',
				payload: {},
			}),
		);

		await waitFor(() => expect(lists).toHaveLength(2));
	});

	it('WHEN a submit is refused THEN no list refetches', async () => {
		const store = makeStore();
		const lists = countRequests('get', API_ROUTES.JOBS.LIST, page([]));
		server.use(
			http.post(`${apiUrl}${API_ROUTES.JOBS.CREATE}`, () =>
				fail(429, 'TOO_MANY_UNFINISHED_JOBS', 'You have 100 unfinished jobs'),
			),
		);
		await store.dispatch(jobApi.endpoints.getJobs.initiate({}));

		await store.dispatch(
			jobApi.endpoints.submitJob.initiate({
				idempotencyKey: 'key-1',
				type: 'MOCK',
				payload: {},
			}),
		);
		await settle();

		expect(lists).toHaveLength(1);
	});
});

describe('cancelJob and retryJob', () => {
	it('WHEN a cancel succeeds THEN getJob holds the answer and no GET /jobs/:id is sent (X-STATE-04)', async () => {
		const store = makeStore();
		const running = job({ status: 'RUNNING' });
		const answer = {
			...running,
			cancelRequested: true,
			updatedAt: '2026-12-01T09:00:03.000Z',
		};
		const reads = countRequests(
			'get',
			API_ROUTES.JOBS.BY_ID(running.id),
			running,
		);
		countRequests('post', API_ROUTES.JOBS.CANCEL(running.id), answer);
		await store.dispatch(jobApi.endpoints.getJob.initiate(running.id));

		await store.dispatch(jobApi.endpoints.cancelJob.initiate(running.id));
		await settle();

		expect(
			jobApi.endpoints.getJob.select(running.id)(store.getState()).data,
		).toStrictEqual(answer);
		expect(reads).toHaveLength(1);
	});

	it('WHEN a retry succeeds THEN getJob takes the reset job from the answer, cancelRequested cleared too (JOB-08)', async () => {
		const store = makeStore();
		const dead = job({ status: 'DEAD_LETTERED', cancelRequested: true });
		const answer = job({
			id: dead.id,
			status: 'QUEUED',
			attempts: 0,
			createdAt: dead.createdAt,
			updatedAt: '2026-12-01T09:10:00.000Z',
		});
		const reads = countRequests('get', API_ROUTES.JOBS.BY_ID(dead.id), dead);
		countRequests('post', API_ROUTES.JOBS.RETRY(dead.id), answer);
		await store.dispatch(jobApi.endpoints.getJob.initiate(dead.id));

		await store.dispatch(jobApi.endpoints.retryJob.initiate({ id: dead.id }));
		await settle();

		expect(
			jobApi.endpoints.getJob.select(dead.id)(store.getState()).data,
		).toMatchObject({
			status: 'QUEUED',
			attempts: 0,
			error: null,
			result: null,
			progress: null,
			cancelRequested: false,
			startedAt: null,
			finishedAt: null,
		});
		expect(reads).toHaveLength(1);
	});

	it('WHEN a retry starts over THEN the request carries from=start, and a resume carries no query (JOB-08)', async () => {
		const store = makeStore();
		const dead = job({ status: 'DEAD_LETTERED', type: 'import.csv' });
		const seen = countRequests(
			'post',
			API_ROUTES.JOBS.RETRY(dead.id),
			job({ id: dead.id, type: 'import.csv' }),
		);

		await store.dispatch(
			jobApi.endpoints.retryJob.initiate({ id: dead.id, from: 'start' }),
		);
		await store.dispatch(jobApi.endpoints.retryJob.initiate({ id: dead.id }));

		expect(seen.map((request) => new URL(request.url).search)).toStrictEqual([
			'?from=start',
			'',
		]);
		expect(
			seen.every((request) => !request.headers.has('Idempotency-Key')),
		).toBe(true);
	});

	it('WHEN the cached job is newer than the answer THEN the cached copy is kept', async () => {
		const store = makeStore();
		const running = job({ status: 'RUNNING' });
		const cancelled = {
			...running,
			status: 'CANCELLED' as const,
			cancelRequested: true,
			updatedAt: '2026-12-01T09:00:09.000Z',
		};
		const answer = {
			...running,
			cancelRequested: true,
			updatedAt: '2026-12-01T09:00:03.000Z',
		};
		countRequests('get', API_ROUTES.JOBS.BY_ID(running.id), cancelled);
		countRequests('post', API_ROUTES.JOBS.CANCEL(running.id), answer);
		await store.dispatch(jobApi.endpoints.getJob.initiate(running.id));

		await store.dispatch(jobApi.endpoints.cancelJob.initiate(running.id));
		await settle();

		expect(
			jobApi.endpoints.getJob.select(running.id)(store.getState()).data,
		).toStrictEqual(cancelled);
	});

	it('WHEN the cached job is final and the answer shares its updatedAt THEN the cached copy is kept', async () => {
		const store = makeStore();
		const cancelled = job({ status: 'CANCELLED' });
		const answer = {
			...cancelled,
			status: 'RUNNING',
			cancelRequested: true,
		} as Job;
		countRequests('get', API_ROUTES.JOBS.BY_ID(cancelled.id), cancelled);
		countRequests('post', API_ROUTES.JOBS.CANCEL(cancelled.id), answer);
		await store.dispatch(jobApi.endpoints.getJob.initiate(cancelled.id));

		await store.dispatch(jobApi.endpoints.cancelJob.initiate(cancelled.id));
		await settle();

		expect(cachedJob(store, cancelled.id)).toStrictEqual(cancelled);
	});

	it('WHEN a pipeline job is cancelled THEN the job lists and that pipeline refetch, the job itself does not', async () => {
		const store = makeStore();
		const pipelineId = crypto.randomUUID();
		const batch = job({ type: 'ai.enrich', status: 'QUEUED', pipelineId });
		const lists = countRequests('get', API_ROUTES.JOBS.LIST, page([batch]));
		const pipelines = countRequests(
			'get',
			API_ROUTES.PIPELINES.BY_ID(pipelineId),
			pipeline({ id: pipelineId }),
		);
		const reads = countRequests('get', API_ROUTES.JOBS.BY_ID(batch.id), batch);
		countRequests('post', API_ROUTES.JOBS.CANCEL(batch.id), {
			...batch,
			status: 'CANCELLED',
		});
		await store.dispatch(jobApi.endpoints.getJobs.initiate({}));
		await store.dispatch(probeApi.endpoints.probePipeline.initiate(pipelineId));
		await store.dispatch(jobApi.endpoints.getJob.initiate(batch.id));

		await store.dispatch(jobApi.endpoints.cancelJob.initiate(batch.id));

		await waitFor(() => expect(lists).toHaveLength(2));
		await waitFor(() => expect(pipelines).toHaveLength(2));
		expect(reads).toHaveLength(1);
	});

	it.each([
		[
			'a retry',
			(store: Store, id: string) =>
				store.dispatch(jobApi.endpoints.retryJob.initiate({ id })),
			2,
		],
		[
			'a cancel',
			(store: Store, id: string) =>
				store.dispatch(jobApi.endpoints.cancelJob.initiate(id)),
			1,
		],
		[
			'a submit',
			(store: Store) =>
				store.dispatch(
					jobApi.endpoints.submitJob.initiate({
						idempotencyKey: 'key-1',
						type: 'MOCK',
						payload: {},
					}),
				),
			1,
		],
	] as const)(
		'WHEN %s succeeds THEN the job lists refetch, and the dead letters only after a retry',
		async (_action, send, deadLetterReads) => {
			const store = makeStore();
			const subject = job({ status: 'DEAD_LETTERED' });
			const lists = countRequests('get', API_ROUTES.JOBS.LIST, page([]));
			const deadLetters = countRequests(
				'get',
				API_ROUTES.JOBS.DEAD_LETTERS,
				page([subject]),
			);
			const answer = { ...subject, status: 'QUEUED', attempts: 0 };
			countRequests('post', API_ROUTES.JOBS.RETRY(subject.id), answer);
			countRequests('post', API_ROUTES.JOBS.CANCEL(subject.id), answer);
			countRequests('post', API_ROUTES.JOBS.CREATE, submittedJob());
			await store.dispatch(jobApi.endpoints.getJobs.initiate({}));
			await store.dispatch(jobApi.endpoints.getDeadLetters.initiate({}));

			await send(store, subject.id);

			await waitFor(() => expect(lists).toHaveLength(2));
			await settle();
			expect(deadLetters).toHaveLength(deadLetterReads);
		},
	);

	it('WHEN a cancel is refused THEN nothing refetches', async () => {
		const store = makeStore();
		const done = job({ status: 'SUCCEEDED' });
		const lists = countRequests('get', API_ROUTES.JOBS.LIST, page([done]));
		server.use(
			http.post(`${apiUrl}${API_ROUTES.JOBS.CANCEL(done.id)}`, () =>
				fail(409, 'JOB_ALREADY_FINISHED', 'The job has already finished'),
			),
		);
		await store.dispatch(jobApi.endpoints.getJobs.initiate({}));

		await store.dispatch(jobApi.endpoints.cancelJob.initiate(done.id));
		await settle();

		expect(lists).toHaveLength(1);
	});
});

describe('a read of the job that is out when the answer lands', () => {
	const LATER = '2026-12-01T09:10:00.000Z';

	// The first read is held and answers `first`; every later read answers `later` at once.
	function holdFirstRead(id: string, first: Job, later: Job) {
		const seen: Request[] = [];
		let release: () => void = () => {};
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.BY_ID(id)}`, async ({ request }) => {
				seen.push(request.clone());
				if (seen.length > 1) return ok(later);
				await held;
				return ok(first);
			}),
		);
		return { seen, release };
	}

	it('WHEN the first read lands after a retry answer THEN getJob keeps the answer, from one more read', async () => {
		const store = makeStore();
		const dead = job({ status: 'DEAD_LETTERED' });
		const answer = job({
			id: dead.id,
			status: 'QUEUED',
			attempts: 0,
			createdAt: dead.createdAt,
			updatedAt: LATER,
		});
		const reads = holdFirstRead(dead.id, dead, answer);
		countRequests('post', API_ROUTES.JOBS.RETRY(dead.id), answer);
		store.dispatch(jobApi.endpoints.getJob.initiate(dead.id));
		await waitFor(() => expect(reads.seen).toHaveLength(1));

		await store.dispatch(jobApi.endpoints.retryJob.initiate({ id: dead.id }));
		await settle();
		reads.release();
		await settle();

		expect(cachedJob(store, dead.id)).toStrictEqual(answer);
		expect(reads.seen).toHaveLength(2);
	});

	it('WHEN a refetch lands after a cancel answer THEN getJob keeps the cancelled job, from one more read', async () => {
		const store = makeStore();
		const queued = job({ status: 'QUEUED' });
		const cancelled = job({
			id: queued.id,
			status: 'CANCELLED',
			createdAt: queued.createdAt,
			updatedAt: LATER,
		});
		await store.dispatch(
			jobApi.util.upsertQueryData('getJob', queued.id, queued),
		);
		const reads = holdFirstRead(queued.id, queued, cancelled);
		countRequests('post', API_ROUTES.JOBS.CANCEL(queued.id), cancelled);
		store.dispatch(
			jobApi.endpoints.getJob.initiate(queued.id, { forceRefetch: true }),
		);
		await waitFor(() => expect(reads.seen).toHaveLength(1));

		await store.dispatch(jobApi.endpoints.cancelJob.initiate(queued.id));
		await settle();
		reads.release();
		await settle();

		expect(cachedJob(store, queued.id)).toStrictEqual(cancelled);
		expect(reads.seen).toHaveLength(2);
	});
});

describe('a job event that lands before the answer', () => {
	const LATER = '2026-12-01T09:00:09.000Z';

	it('WHEN the job dead-letters before the submit answer is handled THEN getJob holds the dead-lettered job at once, and one read brings what the event lacks', async () => {
		const store = makeStore();
		const answer = submittedJob();
		const { replayed: _replayed, ...queued } = answer;
		const dead: Job = {
			...queued,
			status: 'DEAD_LETTERED',
			attempts: 1,
			error: jobError('TERMINAL_FAILURE'),
			startedAt: FIXTURE_TIMES.started,
			finishedAt: FIXTURE_TIMES.finished,
			updatedAt: FIXTURE_TIMES.finished,
		};
		const read = holdRequests('get', API_ROUTES.JOBS.BY_ID(answer.id), dead);

		await submitAfterEvent(store, answer, jobUpdatedEvent(dead));

		expect(cachedJob(store, answer.id)).toStrictEqual({
			...dead,
			startedAt: null,
			finishedAt: null,
		});
		expect(read.seen).toHaveLength(1);
		read.release();
		await waitFor(() =>
			expect(cachedJob(store, answer.id)).toStrictEqual(dead),
		);
	});

	it('WHEN the job starts running before the submit answer is handled THEN getJob holds the running job and nothing is read', async () => {
		const store = makeStore();
		const answer = submittedJob();
		const { replayed: _replayed, ...queued } = answer;
		const progress = { processed: 1, total: 3 };
		const reads = countRequests(
			'get',
			API_ROUTES.JOBS.BY_ID(answer.id),
			queued,
		);

		await submitAfterEvent(
			store,
			answer,
			jobUpdatedEvent(queued, {
				status: 'RUNNING',
				attempts: 1,
				progress,
				updatedAt: FIXTURE_TIMES.progressed,
			}),
		);

		expect(cachedJob(store, answer.id)).toStrictEqual({
			...queued,
			status: 'RUNNING',
			attempts: 1,
			progress,
			updatedAt: FIXTURE_TIMES.progressed,
		});
		expect(reads).toHaveLength(0);
	});

	it('WHEN an event older than a retry answer lands first THEN getJob holds the answer', async () => {
		const store = makeStore();
		const dead = job({ status: 'DEAD_LETTERED' });
		const retried: Job = {
			...dead,
			status: 'QUEUED',
			attempts: 0,
			error: null,
			progress: null,
			startedAt: null,
			finishedAt: null,
			updatedAt: LATER,
		};
		const reads = countRequests('get', API_ROUTES.JOBS.BY_ID(dead.id), dead);

		await answerAfterEvent(
			store,
			API_ROUTES.JOBS.RETRY(dead.id),
			retried,
			jobUpdatedEvent(dead),
			() => store.dispatch(jobApi.endpoints.retryJob.initiate({ id: dead.id })),
		);

		expect(cachedJob(store, dead.id)).toStrictEqual(retried);
		expect(reads).toHaveLength(0);
	});

	it('WHEN only a dead-letter row holds the job and it runs again before the retry answer THEN getJob holds the running job', async () => {
		const store = makeStore();
		const dead = job({ status: 'DEAD_LETTERED' });
		const retried: Job = {
			...dead,
			status: 'QUEUED',
			attempts: 0,
			error: null,
			progress: null,
			startedAt: null,
			finishedAt: null,
			updatedAt: '2026-12-01T09:00:08.000Z',
		};
		countRequests('get', API_ROUTES.JOBS.DEAD_LETTERS, page([dead]));
		await store.dispatch(jobApi.endpoints.getDeadLetters.initiate({}));

		await answerAfterEvent(
			store,
			API_ROUTES.JOBS.RETRY(dead.id),
			retried,
			jobUpdatedEvent(retried, {
				status: 'RUNNING',
				attempts: 1,
				updatedAt: LATER,
			}),
			() => store.dispatch(jobApi.endpoints.retryJob.initiate({ id: dead.id })),
		);

		expect(cachedJob(store, dead.id)).toStrictEqual({
			...retried,
			status: 'RUNNING',
			attempts: 1,
			updatedAt: LATER,
		});
	});

	it('WHEN the event and a cancel answer share their updatedAt THEN the final one is kept', async () => {
		const store = makeStore();
		const running = job({ status: 'RUNNING' });
		const answer: Job = { ...running, cancelRequested: true, updatedAt: LATER };
		const cancelled: Job = {
			...answer,
			status: 'CANCELLED',
			progress: null,
			finishedAt: LATER,
		};
		const reads = countRequests(
			'get',
			API_ROUTES.JOBS.BY_ID(running.id),
			cancelled,
		);

		await answerAfterEvent(
			store,
			API_ROUTES.JOBS.CANCEL(running.id),
			answer,
			jobUpdatedEvent(cancelled),
			() => store.dispatch(jobApi.endpoints.cancelJob.initiate(running.id)),
		);

		await waitFor(() =>
			expect(cachedJob(store, running.id)).toStrictEqual(cancelled),
		);
		expect(reads).toHaveLength(1);
	});
});

describe('events the record may have missed while the answer was out', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it('WHEN the socket reconnects while a submit is out and the answer is unfinished THEN one read brings the job as it now is', async () => {
		const store = makeStore();
		const answer = submittedJob();
		const { replayed: _replayed, ...queued } = answer;
		const done: Job = {
			...queued,
			status: 'SUCCEEDED',
			attempts: 1,
			startedAt: FIXTURE_TIMES.started,
			finishedAt: FIXTURE_TIMES.finished,
			updatedAt: FIXTURE_TIMES.finished,
		};
		const reads = countRequests('get', API_ROUTES.JOBS.BY_ID(answer.id), done);

		await answerAfter(API_ROUTES.JOBS.CREATE, answer, countSocketConnect, () =>
			store.dispatch(
				jobApi.endpoints.submitJob.initiate({
					idempotencyKey: 'key-1',
					type: 'MOCK',
					payload: {},
				}),
			),
		);

		await waitFor(() =>
			expect(cachedJob(store, answer.id)).toStrictEqual(done),
		);
		expect(reads).toHaveLength(1);
	});

	it('WHEN a submit answer takes a minute and is unfinished THEN one read brings the job, as an event kept for it may have expired', async () => {
		vi.useFakeTimers({ toFake: ['performance'] });
		const store = makeStore();
		const answer = submittedJob();
		const { replayed: _replayed, ...queued } = answer;
		const reads = countRequests(
			'get',
			API_ROUTES.JOBS.BY_ID(answer.id),
			queued,
		);

		await answerAfter(
			API_ROUTES.JOBS.CREATE,
			answer,
			() => vi.advanceTimersByTime(60_000),
			() =>
				store.dispatch(
					jobApi.endpoints.submitJob.initiate({
						idempotencyKey: 'key-1',
						type: 'MOCK',
						payload: {},
					}),
				),
		);

		await waitFor(() => expect(reads).toHaveLength(1));
	});

	it('WHEN the socket reconnects while a cancel is out and the answer is final THEN nothing is read', async () => {
		const store = makeStore();
		const cancelled = job({ status: 'CANCELLED' });
		const reads = countRequests(
			'get',
			API_ROUTES.JOBS.BY_ID(cancelled.id),
			cancelled,
		);

		await answerAfter(
			API_ROUTES.JOBS.CANCEL(cancelled.id),
			cancelled,
			countSocketConnect,
			() => store.dispatch(jobApi.endpoints.cancelJob.initiate(cancelled.id)),
		);

		expect(cachedJob(store, cancelled.id)).toStrictEqual(cancelled);
		expect(reads).toHaveLength(0);
	});
});

describe('an answer that lands after the session changed', () => {
	function signOut(store: Store) {
		clearAccessToken();
		store.dispatch(api.util.resetApiState());
	}

	it('WHEN the user signs out while a cancel is out THEN its answer writes nothing and reads nothing', async () => {
		setAccessToken(fakeAccessToken());
		const store = makeStore();
		const running = job({ status: 'RUNNING' });
		const answer = { ...running, cancelRequested: true };
		const reads = countRequests(
			'get',
			API_ROUTES.JOBS.BY_ID(running.id),
			running,
		);

		await answerAfter(
			API_ROUTES.JOBS.CANCEL(running.id),
			answer,
			() => {
				countSocketConnect();
				signOut(store);
			},
			() => store.dispatch(jobApi.endpoints.cancelJob.initiate(running.id)),
		);

		expect(cachedJob(store, running.id)).toBeUndefined();
		expect(reads).toHaveLength(0);
	});

	it('WHEN another account signs in while a retry is out THEN its answer writes nothing', async () => {
		setAccessToken(fakeAccessToken());
		const store = makeStore();
		const dead = job({ status: 'DEAD_LETTERED' });
		const answer = job({ id: dead.id, status: 'QUEUED', attempts: 0 });

		await answerAfter(
			API_ROUTES.JOBS.RETRY(dead.id),
			answer,
			() => {
				signOut(store);
				setAccessToken(fakeAccessToken({ sub: 'another-user' }));
			},
			() => store.dispatch(jobApi.endpoints.retryJob.initiate({ id: dead.id })),
		);

		expect(cachedJob(store, dead.id)).toBeUndefined();
	});
});

describe('retryDeadLetters', () => {
	it('WHEN a dry run answers THEN no list and no pipeline refetches', async () => {
		const store = makeStore();
		const pipelineId = crypto.randomUUID();
		const lists = countRequests('get', API_ROUTES.JOBS.LIST, page([]));
		const deadLetters = countRequests(
			'get',
			API_ROUTES.JOBS.DEAD_LETTERS,
			page([]),
		);
		const pipelines = countRequests(
			'get',
			API_ROUTES.PIPELINES.BY_ID(pipelineId),
			pipeline({ id: pipelineId }),
		);
		const runs = countRequests('post', API_ROUTES.JOBS.BULK_RETRY, {
			redriven: 0,
			remaining: 42,
		});
		await store.dispatch(jobApi.endpoints.getJobs.initiate({}));
		await store.dispatch(jobApi.endpoints.getDeadLetters.initiate({}));
		await store.dispatch(probeApi.endpoints.probePipeline.initiate(pipelineId));

		await store.dispatch(
			jobApi.endpoints.retryDeadLetters.initiate({
				errorCode: 'ATTEMPTS_EXHAUSTED',
				dryRun: true,
			}),
		);
		await settle();

		await expect(runs[0].json()).resolves.toStrictEqual({
			errorCode: 'ATTEMPTS_EXHAUSTED',
			dryRun: true,
		});
		expect(
			[lists, deadLetters, pipelines].map((seen) => seen.length),
		).toStrictEqual([1, 1, 1]);
	});

	it('WHEN a re-drive answers THEN the job lists, the dead letters and every pipeline refetch', async () => {
		const store = makeStore();
		const pipelineId = crypto.randomUUID();
		const lists = countRequests('get', API_ROUTES.JOBS.LIST, page([]));
		const deadLetters = countRequests(
			'get',
			API_ROUTES.JOBS.DEAD_LETTERS,
			page([]),
		);
		const pipelines = countRequests(
			'get',
			API_ROUTES.PIPELINES.BY_ID(pipelineId),
			pipeline({ id: pipelineId }),
		);
		const runs = countRequests('post', API_ROUTES.JOBS.BULK_RETRY, {
			redriven: 42,
			remaining: 0,
		});
		await store.dispatch(jobApi.endpoints.getJobs.initiate({}));
		await store.dispatch(jobApi.endpoints.getDeadLetters.initiate({}));
		await store.dispatch(probeApi.endpoints.probePipeline.initiate(pipelineId));

		await store.dispatch(
			jobApi.endpoints.retryDeadLetters.initiate({
				type: 'ai.enrich',
				deadLetteredTo: '2026-12-01T10:00:00.000Z',
				limit: 500,
				dryRun: false,
			}),
		);

		await waitFor(() =>
			expect(
				[lists, deadLetters, pipelines].map((seen) => seen.length),
			).toStrictEqual([2, 2, 2]),
		);
		await expect(runs[0].json()).resolves.toStrictEqual({
			type: 'ai.enrich',
			deadLetteredTo: '2026-12-01T10:00:00.000Z',
			limit: 500,
			dryRun: false,
		});
	});
});

describe('getDeadLetterCounts', () => {
	it('WHEN the counts are asked with a type and a window THEN one GET carries exactly those three, `+` sent as %2B, and answers every code with settledBefore', async () => {
		const store = makeStore();
		const answer = deadLetterCounts({
			TERMINAL_FAILURE: 3,
			ATTEMPTS_EXHAUSTED: 7,
		});
		const seen = countRequests(
			'get',
			API_ROUTES.JOBS.DEAD_LETTER_COUNTS,
			answer,
		);

		const { data } = await store.dispatch(
			jobApi.endpoints.getDeadLetterCounts.initiate({
				type: 'image.process',
				deadLetteredFrom: '2026-12-01T10:00:00+02:00',
				deadLetteredTo: '2026-12-02T10:00:00+02:00',
			}),
		);

		expect(data).toStrictEqual(answer);
		expect(seen).toHaveLength(1);
		const url = new URL(seen[0].url);
		expect(url.search).not.toContain('+');
		expect(Object.fromEntries(url.searchParams)).toStrictEqual({
			type: 'image.process',
			deadLetteredFrom: '2026-12-01T10:00:00+02:00',
			deadLetteredTo: '2026-12-02T10:00:00+02:00',
		});
	});

	it('WHEN the filter handed over still holds an errorCode THEN it is not sent, since Relay refuses it, and the request carries no query at all without other filters', async () => {
		const store = makeStore();
		const seen = countRequests(
			'get',
			API_ROUTES.JOBS.DEAD_LETTER_COUNTS,
			deadLetterCounts(),
		);
		const tabFilter: DeadLetterFilter = { errorCode: 'TERMINAL_FAILURE' };

		await store.dispatch(
			jobApi.endpoints.getDeadLetterCounts.initiate(tabFilter),
		);

		expect(new URL(seen[0].url).search).toBe('');
	});

	it('WHEN two subscribers ask for one filter THEN one GET answers both', async () => {
		const store = makeStore();
		const seen = countRequests(
			'get',
			API_ROUTES.JOBS.DEAD_LETTER_COUNTS,
			deadLetterCounts({ DELIVERY_ABANDONED: 2 }),
		);

		const [first, second] = await Promise.all([
			store.dispatch(jobApi.endpoints.getDeadLetterCounts.initiate({})),
			store.dispatch(jobApi.endpoints.getDeadLetterCounts.initiate({})),
		]);

		expect([first.data?.total, second.data?.total]).toStrictEqual([2, 2]);
		expect(seen).toHaveLength(1);
	});

	it('WHEN the dead letters are invalidated THEN the counts are asked again; WHEN only the job lists are THEN they are not', async () => {
		const store = makeStore();
		const seen = countRequests(
			'get',
			API_ROUTES.JOBS.DEAD_LETTER_COUNTS,
			deadLetterCounts(),
		);
		const subscription = store.dispatch(
			jobApi.endpoints.getDeadLetterCounts.initiate({}),
		);
		await subscription;

		store.dispatch(api.util.invalidateTags([{ type: 'Job', id: 'LIST' }]));
		await settle();
		expect(seen).toHaveLength(1);

		store.dispatch(api.util.invalidateTags([DEAD_LETTERS_TAG]));
		await waitFor(() => expect(seen).toHaveLength(2));
		subscription.unsubscribe();
	});

	it('WHEN a re-drive answers THEN the counts are asked again; WHEN a dry run answers THEN they are not', async () => {
		const store = makeStore();
		const seen = countRequests(
			'get',
			API_ROUTES.JOBS.DEAD_LETTER_COUNTS,
			deadLetterCounts(),
		);
		const runs: Array<{ dryRun?: boolean }> = [];
		server.use(
			http.post(
				`${apiUrl}${API_ROUTES.JOBS.BULK_RETRY}`,
				async ({ request }) => {
					runs.push((await request.json()) as { dryRun?: boolean });
					return ok({ redriven: 0, remaining: 1 }, { status: 202 });
				},
			),
		);
		const subscription = store.dispatch(
			jobApi.endpoints.getDeadLetterCounts.initiate({}),
		);
		await subscription;
		const filter = { errorCode: 'TERMINAL_FAILURE' as const };

		await store.dispatch(
			jobApi.endpoints.retryDeadLetters.initiate({ ...filter, dryRun: true }),
		);
		await settle();
		expect(seen).toHaveLength(1);

		await store.dispatch(
			jobApi.endpoints.retryDeadLetters.initiate({ ...filter, dryRun: false }),
		);
		await waitFor(() => expect(seen).toHaveLength(2));
		expect(runs).toHaveLength(2);
		subscription.unsubscribe();
	});
});

describe('getDeadLetters', () => {
	it('WHEN the dates carry an offset THEN `+` is sent as %2B and reads back unchanged (FAIL-01)', async () => {
		const store = makeStore();
		const seen = countRequests('get', API_ROUTES.JOBS.DEAD_LETTERS, page([]));

		await store.dispatch(
			jobApi.endpoints.getDeadLetters.initiate({
				type: 'image.process',
				errorCode: 'DELIVERY_ABANDONED',
				deadLetteredFrom: '2026-12-01T10:00:00+02:00',
				deadLetteredTo: '2026-12-02T10:00:00+02:00',
			}),
		);

		const url = new URL(seen[0].url);
		expect(url.search).toContain(
			'deadLetteredFrom=2026-12-01T10%3A00%3A00%2B02%3A00',
		);
		expect(url.search).not.toContain('+');
		expect(Object.fromEntries(url.searchParams)).toStrictEqual({
			type: 'image.process',
			errorCode: 'DELIVERY_ABANDONED',
			deadLetteredFrom: '2026-12-01T10:00:00+02:00',
			deadLetteredTo: '2026-12-02T10:00:00+02:00',
		});
	});
});

describe('the cached pages', () => {
	it('WHEN a loaded row is patched with updateQueryData THEN the draft is { pages, pageParams } and every page stays (X-LIST-03)', async () => {
		const store = makeStore();
		const [first, second] = [
			job({ status: 'RUNNING' }),
			job({ status: 'QUEUED' }),
		];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) =>
				new URL(request.url).searchParams.get('cursor') === 'c1'
					? ok(page([second]))
					: ok(page([first], 'c1')),
			),
		);
		await store.dispatch(jobApi.endpoints.getJobs.initiate({}));
		await store.dispatch(
			jobApi.endpoints.getJobs.initiate({}, { direction: 'forward' }),
		);

		store.dispatch(
			jobApi.util.updateQueryData('getJobs', {}, (draft) => {
				expect(draft.pageParams).toStrictEqual([null, 'c1']);
				draft.pages[1].items[0].progress = { processed: 1, total: 3 };
			}),
		);

		const data = jobApi.endpoints.getJobs.select({})(store.getState()).data;
		expect(data?.pages.map((loaded) => loaded.items)).toStrictEqual([
			[first],
			[{ ...second, progress: { processed: 1, total: 3 } }],
		]);
	});
});
