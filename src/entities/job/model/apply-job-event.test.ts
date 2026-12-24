import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { api, type InvalidationTag } from '@/shared/api';
import { apiUrl, fail, ok, page, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { settle } from '@/__tests__/async';
import {
	deadLetterCounts,
	job,
	jobError,
	jobUpdatedEvent,
} from '@/__tests__/fixtures';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import { applyJobEvent } from './apply-job-event';
import type { DeadLetterFilter } from './dead-letter-filter';
import type { GetJobsFilters } from './get-jobs';
import type { Job } from './job';
import type { DeadLetterErrorCode } from './job-error-code';
import type { JobStatus } from './job-status';
import type { JobUpdatedEvent } from './job-updated-event';
import { useDeadLetterCounts } from './use-dead-letter-counts';
import { useDeadLetters } from './use-dead-letters';
import { useJob } from './use-job';
import { useJobs } from './use-jobs';

type Store = ReturnType<typeof renderHookWithProviders>['store'];

const AT = {
	before: '2026-12-01T09:00:02.000Z',
	cached: '2026-12-01T09:00:02.500Z',
	after: '2026-12-01T09:00:03.000Z',
	later: '2026-12-01T09:00:04.000Z',
} as const;

const LIST: InvalidationTag = { type: 'Job', id: 'LIST' };

const DEAD_LETTERS: InvalidationTag = { type: 'Job', id: 'DEAD_LETTERS' };

function newStore(): Store {
	return renderHookWithProviders(() => null).store;
}

function serveList(
	route: string,
	pages: Job[][],
	filter: Record<string, string> = {},
): string[] {
	const reads: string[] = [];
	server.use(
		http.get(`${apiUrl}${route}`, ({ request }) => {
			const params = new URL(request.url).searchParams;
			const index = Number(params.get('cursor') ?? 0);
			params.delete('cursor');
			if (params.toString() !== new URLSearchParams(filter).toString()) {
				return undefined;
			}

			reads.push(request.url);
			const next = index + 1 < pages.length ? String(index + 1) : null;
			return ok(page(pages[index], next));
		}),
	);
	return reads;
}

async function loadEveryPage(
	result: { current: { jobs: Job[]; loadMore: () => void } },
	pages: Job[][],
) {
	await waitFor(() => expect(result.current.jobs).toStrictEqual(pages[0]));
	for (let loaded = 2; loaded <= pages.length; loaded += 1) {
		act(() => result.current.loadMore());
		await waitFor(() =>
			expect(result.current.jobs).toStrictEqual(pages.slice(0, loaded).flat()),
		);
	}
}

async function mountJobs(
	store: Store,
	pages: Job[][],
	filters: GetJobsFilters = {},
) {
	const reads = serveList(API_ROUTES.JOBS.LIST, pages, filters);
	const { result } = renderHookWithProviders(() => useJobs(filters), {
		store,
	});
	await loadEveryPage(result, pages);
	return { result, reads };
}

async function mountDeadLetters(
	store: Store,
	pages: Job[][],
	filter: DeadLetterFilter = {},
) {
	const reads = serveList(API_ROUTES.JOBS.DEAD_LETTERS, pages, filter);
	const { result } = renderHookWithProviders(() => useDeadLetters(filter), {
		store,
	});
	await loadEveryPage(result, pages);
	return { result, reads };
}

async function mountCounts(
	store: Store,
	byErrorCode: Partial<Record<DeadLetterErrorCode, number>>,
) {
	const reads: string[] = [];
	server.use(
		http.get(
			`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTER_COUNTS}`,
			({ request }) => {
				reads.push(request.url);
				return ok(deadLetterCounts(byErrorCode));
			},
		),
	);
	const { result } = renderHookWithProviders(() => useDeadLetterCounts(), {
		store,
	});
	await waitFor(() => expect(result.current.counts).toBeDefined());
	return { reads };
}

async function mountDetails(store: Store, cached: Job) {
	const reads: string[] = [];
	let answer = cached;
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.BY_ID(cached.id)}`, ({ request }) => {
			reads.push(request.url);
			return ok(answer);
		}),
	);
	const { result } = renderHookWithProviders(() => useJob(cached.id), {
		store,
	});
	await waitFor(() => expect(result.current.job).toStrictEqual(cached));
	const answerWith = (next: Job) => {
		answer = next;
	};
	return { result, reads, answerWith };
}

// RTK notifies subscribers of a cache patch on a timer, so the hooks re-render after it.
async function apply(
	store: Store,
	event: JobUpdatedEvent,
): Promise<InvalidationTag[]> {
	let tags: InvalidationTag[] = [];
	await act(async () => {
		tags = store.dispatch(applyJobEvent(event));
		await settle();
	});
	return tags;
}

function merged(cached: Job, event: JobUpdatedEvent): Job {
	return {
		...cached,
		status: event.status,
		attempts: event.attempts,
		updatedAt: event.updatedAt,
		result: event.result ?? null,
		error: event.error ?? null,
		progress: event.progress ?? null,
		cancelRequested: event.cancelRequested ?? false,
	} as Job;
}

describe('applyJobEvent', () => {
	describe('R1 · the newer copy wins', () => {
		it('WHEN the event is older than the cached copies THEN neither the details nor the row change and no tag is returned (RT-05)', async () => {
			const running = job({ status: 'RUNNING', updatedAt: AT.cached });
			const store = newStore();
			const details = await mountDetails(store, running);
			const list = await mountJobs(store, [[running]]);

			const tags = await apply(
				store,
				jobUpdatedEvent(running, {
					status: 'QUEUED',
					progress: undefined,
					updatedAt: AT.before,
				}),
			);

			expect(tags).toStrictEqual([]);
			expect(details.result.current.job).toStrictEqual(running);
			expect(list.result.current.jobs).toStrictEqual([running]);
		});

		it('WHEN events arrive out of order THEN the newer one stays (RT-05)', async () => {
			const running = job({ status: 'RUNNING', updatedAt: AT.cached });
			const store = newStore();
			const details = await mountDetails(store, running);
			const list = await mountJobs(store, [[running]]);
			const newer = jobUpdatedEvent(running, {
				progress: { processed: 3, total: 3 },
				updatedAt: AT.later,
			});
			const older = jobUpdatedEvent(running, {
				progress: { processed: 2, total: 3 },
				updatedAt: AT.after,
			});

			await apply(store, newer);
			const tags = await apply(store, older);

			expect(tags).toStrictEqual([]);
			expect(details.result.current.job).toStrictEqual(merged(running, newer));
			expect(list.result.current.jobs).toStrictEqual([merged(running, newer)]);
		});

		it('WHEN the event is written with an offset and is an earlier instant than the cached copy THEN it is ignored', async () => {
			const running = job({ status: 'RUNNING', updatedAt: AT.cached });
			const store = newStore();
			const details = await mountDetails(store, running);

			const tags = await apply(
				store,
				jobUpdatedEvent(running, {
					status: 'SUCCEEDED',
					updatedAt: '2026-12-01T10:00:03.000+02:00',
				}),
			);

			expect(tags).toStrictEqual([]);
			expect(details.result.current.job).toStrictEqual(running);
		});

		it.each<[JobStatus, JobStatus, boolean]>([
			['RUNNING', 'SUCCEEDED', true],
			['SUCCEEDED', 'RUNNING', false],
			['RUNNING', 'RUNNING', true],
			['CANCELLED', 'DEAD_LETTERED', true],
		])(
			'WHEN %s is cached and %s arrives with the same updatedAt THEN the event applies: %s',
			async (cachedStatus, sentStatus, applies) => {
				const cached = job({ status: cachedStatus, updatedAt: AT.cached });
				const store = newStore();
				const details = await mountDetails(store, cached);
				const event = jobUpdatedEvent(cached, {
					status: sentStatus,
					attempts: 2,
					updatedAt: AT.cached,
				});

				await apply(store, event);

				expect(details.result.current.job).toStrictEqual(
					applies ? merged(cached, event) : cached,
				);
			},
		);

		it('WHEN the details are newer than the event and a list row older THEN only the row is patched', async () => {
			const row = job({
				status: 'RUNNING',
				progress: { processed: 1, total: 3 },
				updatedAt: AT.cached,
			});
			const refetched: Job = {
				...row,
				progress: { processed: 3, total: 3 },
				updatedAt: AT.later,
			};
			const store = newStore();
			const details = await mountDetails(store, refetched);
			const list = await mountJobs(store, [[row]]);
			const event = jobUpdatedEvent(row, {
				progress: { processed: 2, total: 3 },
				updatedAt: AT.after,
			});

			const tags = await apply(store, event);

			expect(tags).toStrictEqual([]);
			expect(details.result.current.job).toStrictEqual(refetched);
			expect(list.result.current.jobs).toStrictEqual([merged(row, event)]);
		});
	});

	describe('R2 · absent means null', () => {
		it('WHEN the event leaves out error, progress and cancelRequested THEN the cached ones are cleared (RT-06)', async () => {
			const retrying = job({
				status: 'RUNNING',
				attempts: 2,
				error: jobError('ATTEMPT_FAILED', { attempt: 1 }),
				progress: { processed: 1, total: 3 },
				cancelRequested: true,
				updatedAt: AT.cached,
			});
			const store = newStore();
			const details = await mountDetails(store, retrying);
			const list = await mountJobs(store, [[retrying]]);
			const event: JobUpdatedEvent = {
				id: retrying.id,
				status: 'RUNNING',
				attempts: 2,
				updatedAt: AT.after,
			};

			await apply(store, event);

			const cleared = {
				error: null,
				progress: null,
				result: null,
				cancelRequested: false,
			};
			expect(details.result.current.job).toMatchObject(cleared);
			expect(list.result.current.jobs[0]).toMatchObject(cleared);
		});

		it('WHEN a copy is patched THEN every field the event lacks keeps its cached value, even a type or pipelineId it carries (RT-16)', async () => {
			const running = job({
				type: 'ai.enrich',
				status: 'RUNNING',
				pipelineId: crypto.randomUUID(),
				updatedAt: AT.cached,
			});
			const store = newStore();
			const details = await mountDetails(store, running);
			const list = await mountJobs(store, [[running]]);
			const event = jobUpdatedEvent(running, {
				progress: { processed: 2, total: 3 },
				updatedAt: AT.after,
			});

			await apply(store, { ...event, type: 'CHARGE', pipelineId: null });

			expect(details.result.current.job).toStrictEqual(merged(running, event));
			expect(list.result.current.jobs).toStrictEqual([merged(running, event)]);
		});
	});

	describe('R3 · getJob is patched whatever the status', () => {
		it('WHEN the status changes THEN the details show the event (RT-07, JOB-15)', async () => {
			const queued = job({ status: 'QUEUED', updatedAt: AT.cached });
			const store = newStore();
			const details = await mountDetails(store, queued);
			const event = jobUpdatedEvent(queued, {
				status: 'RUNNING',
				attempts: 1,
				progress: { processed: 0, total: 3 },
				updatedAt: AT.after,
			});

			const tags = await apply(store, event);

			expect(details.result.current.job).toStrictEqual(merged(queued, event));
			expect(tags).toStrictEqual([LIST, { type: 'Job', id: queued.id }]);
		});
	});

	describe('R4 · a list row is patched only when its status is unchanged', () => {
		it('WHEN the status is unchanged THEN the row is patched in every cached page of every list and no tag is returned (RT-08, JOBS-04)', async () => {
			const running = job({ status: 'RUNNING', updatedAt: AT.cached });
			const [other, another] = [job(), job({ status: 'SUCCEEDED' })];
			const store = newStore();
			const all = await mountJobs(store, [[other], [another, running]]);
			const filtered = await mountJobs(store, [[running]], {
				status: 'RUNNING',
			});
			const event = jobUpdatedEvent(running, {
				progress: { processed: 2, total: 3 },
				updatedAt: AT.after,
			});

			const tags = await apply(store, event);

			expect(tags).toStrictEqual([]);
			expect(all.result.current.jobs).toStrictEqual([
				other,
				another,
				merged(running, event),
			]);
			expect(filtered.result.current.jobs).toStrictEqual([
				merged(running, event),
			]);
		});

		it('WHEN the status changes THEN {Job,LIST} is returned and the rows keep the old status (RT-08, JOBS-04)', async () => {
			const running = job({ status: 'RUNNING', updatedAt: AT.cached });
			const store = newStore();
			const all = await mountJobs(store, [[running]]);
			const filtered = await mountJobs(store, [[running]], {
				status: 'RUNNING',
			});

			const tags = await apply(
				store,
				jobUpdatedEvent(job({ status: 'DEAD_LETTERED' }), {
					id: running.id,
					updatedAt: AT.after,
				}),
			);

			expect(tags).toStrictEqual([LIST, DEAD_LETTERS]);
			expect(all.result.current.jobs).toStrictEqual([running]);
			expect(filtered.result.current.jobs).toStrictEqual([running]);
		});

		it('WHEN a dead-lettered job is re-driven THEN its dead-letter row stays as it is and {Job,LIST} and the dead letters are returned (FAIL-12)', async () => {
			const dead = job({ status: 'DEAD_LETTERED', updatedAt: AT.cached });
			const store = newStore();
			const deadLetters = await mountDeadLetters(store, [[dead]], {
				type: 'MOCK',
			});

			const tags = await apply(
				store,
				jobUpdatedEvent(dead, {
					status: 'QUEUED',
					error: undefined,
					updatedAt: AT.after,
				}),
			);

			expect(tags).toStrictEqual([LIST, DEAD_LETTERS]);
			expect(deadLetters.result.current.jobs).toStrictEqual([dead]);
		});

		it('WHEN a dead-letter row gets a newer event with its own status THEN it is patched in place, and the dead letters refetch: it failed again', async () => {
			const dead = job({ status: 'DEAD_LETTERED', updatedAt: AT.cached });
			const store = newStore();
			const deadLetters = await mountDeadLetters(store, [[dead]]);
			const event = jobUpdatedEvent(dead, {
				error: jobError('DELIVERY_ABANDONED'),
				updatedAt: AT.after,
			});

			const tags = await apply(store, event);

			expect(tags).toStrictEqual([DEAD_LETTERS]);
			expect(deadLetters.result.current.jobs).toStrictEqual([
				merged(dead, event),
			]);
		});
	});

	describe('R5 · a changed status refetches the lists', () => {
		it('WHEN the details already hold the new status but a list row is behind THEN {Job,LIST} is returned', async () => {
			const dead = job({ status: 'DEAD_LETTERED', updatedAt: AT.cached });
			const retried = job({
				id: dead.id,
				status: 'QUEUED',
				createdAt: dead.createdAt,
				updatedAt: AT.after,
			});
			const store = newStore();
			const details = await mountDetails(store, retried);
			const list = await mountJobs(store, [[dead]]);

			const tags = await apply(store, jobUpdatedEvent(retried));

			expect(tags).toStrictEqual([LIST, DEAD_LETTERS]);
			expect(details.result.current.job).toStrictEqual(retried);
			expect(list.result.current.jobs).toStrictEqual([dead]);
		});
	});

	describe('R6 · a start, an end or a re-drive refetches the job', () => {
		it('WHEN the cached details were not final and the event is THEN {Job,LIST} and {Job,id} are returned (RT-09, JOB-15)', async () => {
			const running = job({ status: 'RUNNING', updatedAt: AT.cached });
			const done = job({ status: 'SUCCEEDED' });
			const store = newStore();
			const details = await mountDetails(store, running);
			const list = await mountJobs(store, [[running]]);
			const event = jobUpdatedEvent(done, {
				id: running.id,
				updatedAt: AT.after,
			});

			const tags = await apply(store, event);

			expect(tags).toStrictEqual([LIST, { type: 'Job', id: running.id }]);
			expect(details.result.current.job).toStrictEqual(merged(running, event));
			expect(details.result.current.job?.finishedAt).toBeNull();
			expect(list.result.current.jobs).toStrictEqual([running]);
		});

		it("WHEN a dead letter's newer DEAD_LETTERED event lands, its re-drive's own events lost or late THEN {Job,id} is returned", async () => {
			const dead = job({ status: 'DEAD_LETTERED', updatedAt: AT.cached });
			const store = newStore();
			await mountDetails(store, dead);

			const tags = await apply(
				store,
				jobUpdatedEvent(dead, { attempts: 1, updatedAt: AT.after }),
			);

			expect(tags).toStrictEqual([DEAD_LETTERS, { type: 'Job', id: dead.id }]);
		});

		it("WHEN a final job's event comes again THEN no {Job,id} is returned", async () => {
			const dead = job({ status: 'DEAD_LETTERED', updatedAt: AT.cached });
			const store = newStore();
			await mountDetails(store, dead);

			const tags = await apply(store, jobUpdatedEvent(dead));

			expect(tags).not.toContainEqual({ type: 'Job', id: dead.id });
		});

		it.each<[string, Partial<Job>, Partial<JobUpdatedEvent>]>([
			[
				'a worker starts a waiting job',
				{ status: 'QUEUED', attempts: 0 },
				{ status: 'RUNNING', attempts: 1 },
			],
			[
				'another worker starts a running job again',
				{ status: 'RUNNING', attempts: 1 },
				{ status: 'RUNNING', attempts: 2 },
			],
			[
				'a worker starts a job handed back without using an attempt',
				{ status: 'QUEUED', attempts: 1 },
				{ status: 'RUNNING', attempts: 1 },
			],
			[
				'a person retries a failed job',
				{ status: 'DEAD_LETTERED', attempts: 5 },
				{ status: 'QUEUED', attempts: 0, error: undefined },
			],
		])(
			'WHEN %s THEN {Job,id} is returned, as the event carries no startedAt or finishedAt',
			async (_, from, to) => {
				const cached = job({ ...from, updatedAt: AT.cached });
				const store = newStore();
				await mountDetails(store, cached);

				const tags = await apply(
					store,
					jobUpdatedEvent(cached, { ...to, updatedAt: AT.after }),
				);

				expect(tags).toContainEqual({ type: 'Job', id: cached.id });
			},
		);

		it('WHEN a running job reports progress THEN no tag is returned, however many reports come', async () => {
			const running = job({ status: 'RUNNING', updatedAt: AT.cached });
			const store = newStore();
			await mountDetails(store, running);

			for (const [processed, updatedAt] of [
				[2, AT.after],
				[3, AT.later],
			] as const) {
				const tags = await apply(
					store,
					jobUpdatedEvent(running, {
						progress: { processed, total: 3 },
						updatedAt,
					}),
				);
				expect(tags).toStrictEqual([]);
			}
		});

		it('WHEN an attempt fails and the job waits for the next one THEN only {Job,LIST} is returned: its start and finish stay as they were', async () => {
			const running = job({ status: 'RUNNING', updatedAt: AT.cached });
			const store = newStore();
			await mountDetails(store, running);

			const tags = await apply(
				store,
				jobUpdatedEvent(running, {
					status: 'QUEUED',
					error: jobError('ATTEMPT_FAILED'),
					progress: undefined,
					updatedAt: AT.after,
				}),
			);

			expect(tags).toStrictEqual([LIST]);
		});

		it('WHEN only a list holds the job THEN a start returns {Job,LIST} alone', async () => {
			const queued = job({ status: 'QUEUED', updatedAt: AT.cached });
			const store = newStore();
			await mountJobs(store, [[queued]]);

			const tags = await apply(
				store,
				jobUpdatedEvent(queued, {
					status: 'RUNNING',
					attempts: 1,
					updatedAt: AT.after,
				}),
			);

			expect(tags).toStrictEqual([LIST]);
		});

		it('WHEN only a list holds the job THEN a final event returns {Job,LIST} alone', async () => {
			const running = job({ status: 'RUNNING', updatedAt: AT.cached });
			const store = newStore();
			await mountJobs(store, [[running]]);

			const tags = await apply(
				store,
				jobUpdatedEvent(running, {
					status: 'CANCELLED',
					progress: undefined,
					updatedAt: AT.after,
				}),
			);

			expect(tags).toStrictEqual([LIST]);
		});
	});

	describe('R7 · an unknown job refetches the lists, never itself', () => {
		it('WHEN no cached copy holds the job THEN {Job,LIST} is returned and nothing is requested (RT-10, RT-14)', async () => {
			const cached = job({ status: 'RUNNING' });
			const store = newStore();
			const details = await mountDetails(store, cached);
			const list = await mountJobs(store, [[cached]]);
			const deadLetters = await mountDeadLetters(store, [[]]);
			const batch = job({ type: 'ai.enrich', status: 'RUNNING' });

			const tags = await apply(store, jobUpdatedEvent(batch));

			expect(tags).toStrictEqual([LIST]);
			expect(details.reads).toHaveLength(1);
			expect(list.reads).toHaveLength(1);
			expect(deadLetters.reads).toHaveLength(1);
			expect(details.result.current.job).toStrictEqual(cached);
			expect(list.result.current.jobs).toStrictEqual([cached]);
		});

		it('WHEN the cache is empty THEN {Job,LIST} is returned', async () => {
			const store = newStore();

			expect(await apply(store, jobUpdatedEvent(job()))).toStrictEqual([LIST]);
		});

		it('WHEN the getJob entry for the id failed and holds no job THEN {Job,LIST} is returned', async () => {
			const missing = job({ status: 'RUNNING' });
			server.use(
				http.get(`${apiUrl}${API_ROUTES.JOBS.BY_ID(missing.id)}`, () =>
					fail(404, 'JOB_NOT_FOUND', 'Job not found'),
				),
			);
			const { store, result } = renderHookWithProviders(() =>
				useJob(missing.id),
			);
			await waitFor(() => expect(result.current.error).not.toBeNull());

			expect(await apply(store, jobUpdatedEvent(missing))).toStrictEqual([
				LIST,
			]);
		});
	});

	describe('the dead letters refetch only when a job joins or leaves them', () => {
		it('WHEN a status change neither adds nor removes a dead letter THEN only {Job,LIST} is returned, and invalidating it leaves the dead letters alone', async () => {
			const running = job({ status: 'RUNNING', updatedAt: AT.cached });
			const store = newStore();
			const list = await mountJobs(store, [[running]]);
			const deadLetters = await mountDeadLetters(store, [
				[job({ status: 'DEAD_LETTERED' })],
			]);

			const tags = await apply(
				store,
				jobUpdatedEvent(running, { status: 'SUCCEEDED', updatedAt: AT.after }),
			);
			act(() => {
				store.dispatch(api.util.invalidateTags(tags));
			});

			expect(tags).toStrictEqual([LIST]);
			await waitFor(() => expect(list.reads).toHaveLength(2));
			await act(settle);
			expect(deadLetters.reads).toHaveLength(1);
		});

		it('WHEN a job no cached copy holds dead-letters THEN {Job,LIST} and the dead letters are returned, and the dead letters refetch', async () => {
			const store = newStore();
			const deadLetters = await mountDeadLetters(store, [[]]);

			const tags = await apply(
				store,
				jobUpdatedEvent(job({ type: 'ai.enrich', status: 'DEAD_LETTERED' })),
			);
			act(() => {
				store.dispatch(api.util.invalidateTags(tags));
			});

			expect(tags).toStrictEqual([LIST, DEAD_LETTERS]);
			await waitFor(() => expect(deadLetters.reads).toHaveLength(2));
		});

		it('WHEN a job list already shows the job dead-lettered as its event comes THEN the dead letters are still returned', async () => {
			const dead = job({ status: 'DEAD_LETTERED', updatedAt: AT.cached });
			const store = newStore();
			await mountJobs(store, [[dead]]);

			const tags = await apply(store, jobUpdatedEvent(dead));

			expect(tags).toStrictEqual([DEAD_LETTERS]);
		});

		it('WHEN the event is older than every copy that holds the job THEN a dead-lettered status returns nothing', async () => {
			const retried = job({ status: 'QUEUED', updatedAt: AT.cached });
			const store = newStore();
			await mountJobs(store, [[retried]]);

			const tags = await apply(
				store,
				jobUpdatedEvent(retried, {
					status: 'DEAD_LETTERED',
					updatedAt: AT.before,
				}),
			);

			expect(tags).toStrictEqual([]);
		});

		it('WHEN only the details hold a dead-lettered job and it is re-driven THEN {Job,LIST}, the dead letters and {Job,id} are returned', async () => {
			const dead = job({ status: 'DEAD_LETTERED', updatedAt: AT.cached });
			const store = newStore();
			await mountDetails(store, dead);

			const tags = await apply(
				store,
				jobUpdatedEvent(dead, {
					status: 'QUEUED',
					attempts: 0,
					error: undefined,
					updatedAt: AT.after,
				}),
			);

			expect(tags).toStrictEqual([
				LIST,
				DEAD_LETTERS,
				{ type: 'Job', id: dead.id },
			]);
		});

		it('WHEN a job no cached copy holds is queued with 0 attempts, as a dead letter re-driven elsewhere is, while the counts count dead letters THEN {Job,LIST} and the dead letters are returned, and the counts refetch', async () => {
			const store = newStore();
			const counts = await mountCounts(store, { ATTEMPTS_EXHAUSTED: 30 });

			const tags = await apply(
				store,
				jobUpdatedEvent(job({ status: 'QUEUED', attempts: 0 })),
			);
			act(() => {
				store.dispatch(api.util.invalidateTags(tags));
			});

			expect(tags).toStrictEqual([LIST, DEAD_LETTERS]);
			await waitFor(() => expect(counts.reads).toHaveLength(2));
		});

		it.each([
			[
				'the counts count no dead letter',
				{},
				{ status: 'QUEUED', attempts: 0 },
			],
			[
				'it is queued again after a failed attempt',
				{ ATTEMPTS_EXHAUSTED: 30 },
				{ status: 'QUEUED', attempts: 1 },
			],
			[
				'it is running',
				{ ATTEMPTS_EXHAUSTED: 30 },
				{ status: 'RUNNING', attempts: 0 },
			],
		] as const)(
			'WHEN a job no cached copy holds changes and %s THEN only {Job,LIST} is returned',
			async (_case, byErrorCode, change) => {
				const store = newStore();
				await mountCounts(store, byErrorCode);

				const tags = await apply(store, jobUpdatedEvent(job(change)));

				expect(tags).toStrictEqual([LIST]);
			},
		);

		it('WHEN a job no cached copy holds is queued with 0 attempts and no counts are cached THEN only {Job,LIST} is returned', async () => {
			const store = newStore();
			await mountDeadLetters(store, [[job({ status: 'DEAD_LETTERED' })]]);

			const tags = await apply(
				store,
				jobUpdatedEvent(job({ status: 'QUEUED', attempts: 0 })),
			);

			expect(tags).toStrictEqual([LIST]);
		});
	});

	it('WHEN the status is not one the client knows THEN nothing is patched and only {Job,LIST} and the dead letters are returned', async () => {
		const running = job({ status: 'RUNNING', updatedAt: AT.cached });
		const store = newStore();
		const details = await mountDetails(store, running);
		const list = await mountJobs(store, [[running]]);

		const tags = await apply(store, {
			...jobUpdatedEvent(running, { updatedAt: AT.after }),
			status: 'PAUSED' as JobStatus,
		});

		expect(tags).toStrictEqual([LIST, DEAD_LETTERS]);
		expect(details.result.current.job).toStrictEqual(running);
		expect(list.result.current.jobs).toStrictEqual([running]);
	});

	it('WHEN 200 events arrive THEN no request is sent and the cache holds the newest of each (RT-14)', async () => {
		const running = job({ status: 'RUNNING', updatedAt: AT.cached });
		const queued = job({ status: 'QUEUED', updatedAt: AT.cached });
		const dead = job({ status: 'DEAD_LETTERED', updatedAt: AT.cached });
		const store = newStore();
		const details = await mountDetails(store, running);
		const list = await mountJobs(store, [[running], [queued]]);
		const deadLetters = await mountDeadLetters(store, [[dead]]);
		const base = Date.parse(AT.later);
		const returned = new Set<string>();

		await act(async () => {
			for (let i = 0; i < 200; i += 1) {
				const updatedAt = new Date(base + i).toISOString();
				const events = [
					jobUpdatedEvent(running, {
						progress: { processed: i, total: 200 },
						updatedAt,
					}),
					jobUpdatedEvent(queued, { status: 'RUNNING', updatedAt }),
					jobUpdatedEvent(dead, { status: 'QUEUED', updatedAt }),
					jobUpdatedEvent(job({ type: 'image.process', status: 'RUNNING' })),
				];
				const tags = store.dispatch(applyJobEvent(events[i % events.length]));
				for (const tag of tags) returned.add(JSON.stringify(tag));
			}
			await settle();
		});

		expect([...returned]).toStrictEqual(
			[LIST, DEAD_LETTERS].map((tag) => JSON.stringify(tag)),
		);
		expect(details.reads).toHaveLength(1);
		expect(list.reads).toHaveLength(2);
		expect(deadLetters.reads).toHaveLength(1);
		expect(details.result.current.job?.progress).toStrictEqual({
			processed: 196,
			total: 200,
		});
		expect(list.result.current.jobs[0].progress).toStrictEqual({
			processed: 196,
			total: 200,
		});
	});

	it('WHEN a job turns final while its details are still loading THEN {Job,id} is returned, and the details refetch once the stale answer lands', async () => {
		const running = job({ status: 'RUNNING', updatedAt: AT.cached });
		const succeeded = {
			...running,
			status: 'SUCCEEDED',
			finishedAt: AT.after,
			updatedAt: AT.after,
		} as Job;
		const answers = [running, succeeded];
		let release: () => void = () => {};
		const firstAnswerHeld = new Promise<void>((resolve) => {
			release = resolve;
		});
		const reads: string[] = [];
		server.use(
			http.get(
				`${apiUrl}${API_ROUTES.JOBS.BY_ID(running.id)}`,
				async ({ request }) => {
					reads.push(request.url);
					if (reads.length === 1) await firstAnswerHeld;
					return ok(answers[reads.length - 1] ?? succeeded);
				},
			),
		);
		const store = newStore();
		const { result } = renderHookWithProviders(() => useJob(running.id), {
			store,
		});
		await waitFor(() => expect(reads).toHaveLength(1));

		const tags = await apply(
			store,
			jobUpdatedEvent(succeeded, { id: running.id, updatedAt: AT.after }),
		);
		expect(tags).toStrictEqual([LIST, { type: 'Job', id: running.id }]);

		act(() => {
			store.dispatch(api.util.invalidateTags(tags));
		});
		release();

		await waitFor(() => expect(result.current.job?.status).toBe('SUCCEEDED'));
		expect(reads).toHaveLength(2);
	});

	it('WHEN a job starts while its details are loading THEN {Job,id} is returned, and the details read again once the older answer lands', async () => {
		const queued = job({ status: 'QUEUED', updatedAt: AT.cached });
		const running = {
			...queued,
			status: 'RUNNING',
			attempts: 1,
			startedAt: AT.after,
			updatedAt: AT.after,
		} as Job;
		let release: () => void = () => {};
		const firstAnswerHeld = new Promise<void>((resolve) => {
			release = resolve;
		});
		const reads: string[] = [];
		server.use(
			http.get(
				`${apiUrl}${API_ROUTES.JOBS.BY_ID(queued.id)}`,
				async ({ request }) => {
					reads.push(request.url);
					if (reads.length > 1) return ok(running);
					await firstAnswerHeld;
					return ok(queued);
				},
			),
		);
		const store = newStore();
		const { result } = renderHookWithProviders(() => useJob(queued.id), {
			store,
		});
		await waitFor(() => expect(reads).toHaveLength(1));

		const tags = await apply(store, jobUpdatedEvent(running));
		expect(tags).toStrictEqual([LIST, { type: 'Job', id: queued.id }]);

		act(() => {
			store.dispatch(api.util.invalidateTags(tags));
		});
		release();

		await waitFor(() => expect(result.current.job).toStrictEqual(running));
		expect(reads).toHaveLength(2);
	});

	it('WHEN a job turns final THEN nothing refetches until the returned tags are invalidated, and then the mounted details and lists do', async () => {
		const running = job({ status: 'RUNNING', updatedAt: AT.cached });
		const store = newStore();
		const details = await mountDetails(store, running);
		const list = await mountJobs(store, [[running]]);
		const deadLetters = await mountDeadLetters(store, [[]]);

		const tags = await apply(
			store,
			jobUpdatedEvent(job({ status: 'DEAD_LETTERED' }), {
				id: running.id,
				updatedAt: AT.after,
			}),
		);

		expect(tags).toStrictEqual([
			LIST,
			DEAD_LETTERS,
			{ type: 'Job', id: running.id },
		]);
		expect(details.reads).toHaveLength(1);
		expect(list.reads).toHaveLength(1);
		expect(deadLetters.reads).toHaveLength(1);

		details.answerWith({
			...running,
			status: 'DEAD_LETTERED',
			finishedAt: AT.after,
			updatedAt: AT.after,
		});
		act(() => {
			store.dispatch(api.util.invalidateTags(tags));
		});

		await waitFor(() => expect(details.reads).toHaveLength(2));
		await waitFor(() => expect(list.reads).toHaveLength(2));
		await waitFor(() => expect(deadLetters.reads).toHaveLength(2));
	});
});
