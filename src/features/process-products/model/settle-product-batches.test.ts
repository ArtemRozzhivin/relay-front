import { http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { makeStore } from '@/app/store';

import type { Job, JobStatus } from '@/entities/job';

import { apiUrl, fail, ok, page, server } from '@/shared/api/msw';
import { API_MAX_PAGE_LIMIT, API_ROUTES } from '@/shared/config';

import { deferred } from '@/__tests__/async';
import { fakeUuid, job } from '@/__tests__/fixtures';
import { keepLost } from '@/__tests__/product-batches';

import type { ProductJobType } from '../config';
import { resetSettleTimingForTests } from './batch-state';
import {
	claimProductBatches,
	forgetProductBatches,
	getProductBatches,
	recordSentJob,
	startSending,
	stopSending,
} from './product-batches';
import { settleProductBatches } from './settle-product-batches';

const MINUTE = 60_000;
const VIEWER = '2a8d5e1f-7b3c-4d9e-8f0a-1b2c3d4e5f60';
const NOW = Date.parse('2026-12-18T10:00:00.000Z');

const settle = (types?: readonly ProductJobType[]) =>
	settleProductBatches(makeStore().dispatch, types);

function serveJobReads(
	statusOf: (id: string) => JobStatus | 'missing' | 'limited',
) {
	const reads: string[] = [];
	let out = 0;
	let mostAtOnce = 0;
	server.use(
		http.get(`${apiUrl}/jobs/:id`, async ({ params }) => {
			const id = String(params.id);
			reads.push(id);
			out += 1;
			mostAtOnce = Math.max(mostAtOnce, out);
			await new Promise((done) => setTimeout(done, 5));
			out -= 1;
			const status = statusOf(id);
			if (status === 'missing')
				return fail(404, 'JOB_NOT_FOUND', 'Job not found');
			if (status === 'limited')
				return fail(429, 'TOO_MANY_REQUESTS', 'Too many requests');
			return ok(job({ id, type: 'image.process', status }));
		}),
	);
	return { reads, mostAtOnce: () => mostAtOnce };
}

// Each type's list, page by page; `hasMore` leaves the last page's cursor on, as a longer list would.
function serveJobList(
	pages: Job[][],
	{ hasMore = false }: { hasMore?: boolean } = {},
) {
	const reads: URLSearchParams[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
			const params = new URL(request.url).searchParams;
			reads.push(params);
			const at = Number(params.get('cursor') ?? '0');
			const isLast = at + 1 >= pages.length;
			return ok(
				page(pages[at] ?? [], isLast && !hasMore ? null : String(at + 1)),
			);
		}),
	);
	return reads;
}

const older = (type: ProductJobType, msAgo: number) =>
	job({ type, createdAt: created(msAgo) });

function created(msAgo: number): string {
	return new Date(NOW - msAgo).toISOString();
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: NOW });
});

afterEach(() => {
	vi.useRealTimers();
});

describe('settleProductBatches · the jobs this tab sent', () => {
	it('WHEN the type’s list shows them THEN one that ended is let go, a running one kept as started, one missing from the whole list forgotten, and none is read one by one', async () => {
		const [ended, unknown, running] = [fakeUuid(), fakeUuid(), fakeUuid()];
		for (const id of [ended, unknown, running]) {
			recordSentJob('image.process', { id, status: 'QUEUED' }, ['SKU-1']);
		}
		const lists = serveJobList([
			[
				job({ id: running, type: 'image.process', status: 'RUNNING' }),
				job({ id: ended, type: 'image.process', status: 'SUCCEEDED' }),
			],
		]);
		const single = serveJobReads(() => 'QUEUED');

		await settle();

		expect(lists).toHaveLength(1);
		expect(lists[0].get('type')).toBe('image.process');
		expect(lists[0].get('limit')).toBe(String(API_MAX_PAGE_LIMIT));
		expect(single.reads).toStrictEqual([]);
		expect(getProductBatches().sent).toStrictEqual([
			expect.objectContaining({ id: running, startedAt: NOW }),
		]);
	});

	it('WHEN the list pages read show them all THEN no further page is read', async () => {
		const id = fakeUuid();
		recordSentJob('image.process', { id, status: 'QUEUED' }, ['SKU-1']);
		const lists = serveJobList(
			[[job({ id, type: 'image.process', status: 'RUNNING' })], []],
			{ hasMore: true },
		);

		await settle();

		expect(lists).toHaveLength(1);
	});

	it('WHEN the pages read don’t show some THEN only those are read one by one, at most 5 at once, and none again within 30 seconds', async () => {
		for (let at = 0; at < 12; at += 1) {
			recordSentJob('image.process', { id: fakeUuid(), status: 'QUEUED' }, [
				`SKU-${at}`,
			]);
		}
		const lists = serveJobList(
			[
				[older('image.process', 0)],
				[older('image.process', 0)],
				[older('image.process', 0)],
			],
			{ hasMore: true },
		);
		const served = serveJobReads(() => 'QUEUED');

		await settle();
		await settle();

		expect(lists).toHaveLength(3);
		expect(served.reads).toHaveLength(12);
		expect(served.mostAtOnce()).toBeLessThanOrEqual(5);
	});

	it('WHEN a read one by one is rate-limited THEN the rest are left for the next connect', async () => {
		for (let at = 0; at < 12; at += 1) {
			recordSentJob('image.process', { id: fakeUuid(), status: 'QUEUED' }, [
				`SKU-${at}`,
			]);
		}
		serveJobList([[older('image.process', 0)]], { hasMore: true });
		const served = serveJobReads(() => 'limited');

		await settle();

		expect(served.reads).toHaveLength(5);
		expect(getProductBatches().sent).toHaveLength(12);
	});

	it('WHEN the list is rate-limited THEN nothing is read one by one, and the next type waits too', async () => {
		recordSentJob('ai.enrich', { id: fakeUuid(), status: 'QUEUED' }, ['A']);
		recordSentJob('image.process', { id: fakeUuid(), status: 'QUEUED' }, ['B']);
		const lists: string[] = [];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
				lists.push(new URL(request.url).searchParams.get('type') ?? '');
				return fail(429, 'TOO_MANY_REQUESTS', 'Too many requests');
			}),
		);
		const single = serveJobReads(() => 'QUEUED');

		await settle();

		expect(lists).toStrictEqual(['ai.enrich']);
		expect(single.reads).toStrictEqual([]);
		expect(getProductBatches().sent).toHaveLength(2);
	});

	it('WHEN only one type is asked for THEN only its jobs are read', async () => {
		recordSentJob('ai.enrich', { id: fakeUuid(), status: 'QUEUED' }, ['A']);
		recordSentJob('image.process', { id: fakeUuid(), status: 'QUEUED' }, ['B']);
		const lists = serveJobList([[]]);

		await settle(['ai.enrich']);

		expect(lists.map((params) => params.get('type'))).toStrictEqual([
			'ai.enrich',
		]);
	});
});

describe('settleProductBatches · batches whose answer was lost', () => {
	it('WHEN Relay committed the batch THEN it joins the jobs on their way under that job, and is let go when the job ends', async () => {
		const key = keepLost('image.process', ['SKU-1', 'SKU-2']);
		const committed = job({
			type: 'image.process',
			status: 'QUEUED',
			idempotencyKey: key,
			createdAt: created(0),
		});
		const reads = serveJobList([[committed]]);

		await settle();

		expect(reads[0].get('type')).toBe('image.process');
		const batches = getProductBatches();
		expect(batches.kept['image.process']).toStrictEqual([]);
		expect(batches.sent).toStrictEqual([
			expect.objectContaining({ id: committed.id, skus: ['SKU-1', 'SKU-2'] }),
		]);
	});

	it('WHEN Relay committed an AI batch whose job has ended THEN its key goes, and it holds the allowance only until billing is read again', async () => {
		const key = keepLost('ai.enrich', ['SKU-1']);
		serveJobList([
			[
				job({
					type: 'ai.enrich',
					status: 'SUCCEEDED',
					idempotencyKey: key,
					createdAt: created(0),
				}),
			],
		]);

		await settle();

		const batches = getProductBatches();
		expect(batches.kept['ai.enrich']).toStrictEqual([]);
		expect(batches.sent).toStrictEqual([
			expect.objectContaining({ skus: ['SKU-1'], finishedAt: NOW }),
		]);
	});

	it('WHEN Relay never committed the batch THEN, once a request could no longer be committing, its key is forgotten', async () => {
		keepLost('ai.enrich', ['SKU-1']);
		const reads = serveJobList([
			[job({ type: 'ai.enrich', createdAt: created(10 * MINUTE) })],
		]);

		await settle();
		expect(getProductBatches().kept['ai.enrich']).toHaveLength(1);

		resetSettleTimingForTests();
		vi.setSystemTime(NOW + 3 * MINUTE);
		await settle();

		expect(reads).toHaveLength(2);
		expect(getProductBatches().kept['ai.enrich']).toStrictEqual([]);
	});

	it('WHEN the pages read don’t reach back to the batch THEN it is kept: it may be further down', async () => {
		vi.setSystemTime(NOW - 30 * MINUTE);
		keepLost('ai.enrich', ['SKU-1']);
		vi.setSystemTime(NOW);
		const newer = () => older('ai.enrich', MINUTE);
		const reads = serveJobList([[newer()], [newer()], [newer()], [newer()]]);

		await settle();

		expect(reads).toHaveLength(3);
		expect(getProductBatches().kept['ai.enrich']).toHaveLength(1);
	});

	it('WHEN an old batch is sent again and that answer is lost too THEN it isn’t forgotten until a request could no longer be committing, counted from that send', async () => {
		vi.setSystemTime(NOW - 10 * MINUTE);
		const key = keepLost('ai.enrich', ['SKU-1']);
		vi.setSystemTime(NOW);
		startSending('ai.enrich', { skus: ['SKU-1'], key });
		stopSending('ai.enrich', key, { keep: true });
		vi.setSystemTime(NOW + 5_000);
		serveJobList([
			[job({ type: 'ai.enrich', createdAt: created(20 * MINUTE) })],
		]);

		await settle();
		expect(getProductBatches().kept['ai.enrich']).toHaveLength(1);

		resetSettleTimingForTests();
		vi.setSystemTime(NOW + 3 * MINUTE);
		await settle();
		expect(getProductBatches().kept['ai.enrich']).toStrictEqual([]);
	});

	it('WHEN a kept batch is sent again while the job list is out, and that answer is lost too THEN it stays kept: the list was read before that send', async () => {
		vi.setSystemTime(NOW - 10 * MINUTE);
		const key = keepLost('ai.enrich', ['SKU-1']);
		vi.setSystemTime(NOW);
		const listed = deferred();
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, async () => {
				await listed.promise;
				return ok(page([older('ai.enrich', 20 * MINUTE)]));
			}),
		);

		const settling = settle();
		startSending('ai.enrich', { skus: ['SKU-1'], key });
		stopSending('ai.enrich', key, { keep: true });
		listed.resolve();
		await settling;

		expect(
			getProductBatches().kept['ai.enrich'].map((batch) => batch.key),
		).toStrictEqual([key]);
	});

	it('WHEN a kept batch is settled by its own answer while the job list is out THEN the reading leaves it gone', async () => {
		vi.setSystemTime(NOW - 10 * MINUTE);
		const key = keepLost('ai.enrich', ['SKU-1']);
		vi.setSystemTime(NOW);
		const listed = deferred();
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, async () => {
				await listed.promise;
				return ok(page([]));
			}),
		);

		const settling = settle();
		startSending('ai.enrich', { skus: ['SKU-1'], key });
		stopSending('ai.enrich', key, { keep: false });
		listed.resolve();
		await settling;

		expect(getProductBatches().kept['ai.enrich']).toStrictEqual([]);
		expect(getProductBatches().sent).toStrictEqual([]);
	});

	it('WHEN one batch is further back than the pages read THEN a newer one the pages do cover is still forgotten', async () => {
		vi.setSystemTime(NOW - 60 * MINUTE);
		const old = keepLost('ai.enrich', ['OLD-1']);
		vi.setSystemTime(NOW - 10 * MINUTE);
		keepLost('ai.enrich', ['NEW-1']);
		vi.setSystemTime(NOW);
		const reads = serveJobList([
			[job({ type: 'ai.enrich', createdAt: created(5 * MINUTE) })],
			[job({ type: 'ai.enrich', createdAt: created(20 * MINUTE) })],
			[job({ type: 'ai.enrich', createdAt: created(30 * MINUTE) })],
			[job({ type: 'ai.enrich', createdAt: created(40 * MINUTE) })],
		]);

		await settle();

		expect(reads).toHaveLength(3);
		expect(
			getProductBatches().kept['ai.enrich'].map((batch) => batch.key),
		).toStrictEqual([old]);
	});

	it('WHEN Relay’s clock is a few minutes behind this one THEN its job made just before the batch was kept is still found', async () => {
		vi.setSystemTime(NOW - 10 * MINUTE);
		const key = keepLost('ai.enrich', ['SKU-1']);
		vi.setSystemTime(NOW);
		const committed = job({
			type: 'ai.enrich',
			status: 'QUEUED',
			idempotencyKey: key,
			createdAt: created(14 * MINUTE),
		});
		serveJobList([
			[job({ type: 'ai.enrich', createdAt: created(12 * MINUTE) })],
			[committed],
		]);

		await settle();

		expect(getProductBatches().kept['ai.enrich']).toStrictEqual([]);
		expect(getProductBatches().sent).toStrictEqual([
			expect.objectContaining({ id: committed.id, skus: ['SKU-1'] }),
		]);
	});

	it('WHEN the batches are cleared by a sign-out while the job list is out THEN what it finds is not recorded', async () => {
		claimProductBatches(VIEWER);
		vi.setSystemTime(NOW - 10 * MINUTE);
		const key = keepLost('ai.enrich', ['SKU-1']);
		vi.setSystemTime(NOW);
		const listed = deferred();
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, async () => {
				await listed.promise;
				return ok(
					page([
						job({
							type: 'ai.enrich',
							idempotencyKey: key,
							createdAt: created(MINUTE),
						}),
					]),
				);
			}),
		);

		const settling = settle();
		forgetProductBatches();
		listed.resolve();
		await settling;

		expect(getProductBatches()).toStrictEqual({
			owner: null,
			kept: { 'ai.enrich': [], 'image.process': [] },
			sent: [],
		});
	});

	it('WHEN its request is still out THEN the reading leaves it to the answer', async () => {
		const key = fakeUuid();
		startSending('ai.enrich', { skus: ['SKU-1'], key });
		vi.setSystemTime(NOW + 10 * MINUTE);
		const reads = serveJobList([[]]);

		await settle();

		expect(reads).toHaveLength(0);
		expect(getProductBatches().kept['ai.enrich']).toHaveLength(1);
		stopSending('ai.enrich', key, { keep: false });
	});
});
