import { http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { makeStore } from '@/app/store';

import type { Job, JobStatus } from '@/entities/job';

import { apiUrl, fail, ok, page, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { deferred } from '@/__tests__/async';
import { fakeUuid, job } from '@/__tests__/fixtures';

import {
	claimProductBatches,
	forgetProductBatches,
	getProductBatches,
	recordSentJob,
	startSending,
	stopSending,
} from './product-batches';
import {
	forgetSettleTimingForTests,
	settleProductBatches,
} from './settle-product-batches';

const MINUTE = 60_000;
const VIEWER = '2a8d5e1f-7b3c-4d9e-8f0a-1b2c3d4e5f60';
const NOW = Date.parse('2026-12-18T10:00:00.000Z');

const settle = () => settleProductBatches(makeStore().dispatch);

function keepLost(
	type: Job['type'] & ('ai.enrich' | 'image.process'),
	skus: string[],
): string {
	const key = fakeUuid();
	startSending(type, { skus, key });
	stopSending(type, key, { keep: true });
	return key;
}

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

function serveJobList(pages: Job[][]) {
	const reads: URLSearchParams[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
			const params = new URL(request.url).searchParams;
			reads.push(params);
			const at = Number(params.get('cursor') ?? '0');
			return ok(
				page(pages[at] ?? [], at + 1 < pages.length ? String(at + 1) : null),
			);
		}),
	);
	return reads;
}

const created = (msAgo: number) => new Date(NOW - msAgo).toISOString();

beforeEach(() => {
	forgetProductBatches();
	forgetSettleTimingForTests();
	vi.useFakeTimers({ toFake: ['Date'], now: NOW });
});

afterEach(() => {
	vi.useRealTimers();
});

describe('settleProductBatches · the jobs this tab sent', () => {
	it('WHEN they are read again THEN one that ended is let go, an unknown one forgotten, and a running one kept as started', async () => {
		const [ended, unknown, running] = [fakeUuid(), fakeUuid(), fakeUuid()];
		for (const id of [ended, unknown, running]) {
			recordSentJob('image.process', { id, status: 'QUEUED' }, ['SKU-1']);
		}
		serveJobReads((id) =>
			id === ended ? 'SUCCEEDED' : id === unknown ? 'missing' : 'RUNNING',
		);

		await settle();

		expect(getProductBatches().sent).toStrictEqual([
			expect.objectContaining({ id: running, startedAt: NOW }),
		]);
	});

	it('WHEN there are many THEN at most 5 are read at once, and none again within 30 seconds', async () => {
		for (let at = 0; at < 12; at += 1) {
			recordSentJob('image.process', { id: fakeUuid(), status: 'QUEUED' }, [
				`SKU-${at}`,
			]);
		}
		const served = serveJobReads(() => 'QUEUED');

		await settle();
		await settle();

		expect(served.reads).toHaveLength(12);
		expect(served.mostAtOnce()).toBeLessThanOrEqual(5);
	});

	it('WHEN a read is rate-limited THEN the rest are left for the next connect', async () => {
		for (let at = 0; at < 12; at += 1) {
			recordSentJob('image.process', { id: fakeUuid(), status: 'QUEUED' }, [
				`SKU-${at}`,
			]);
		}
		const served = serveJobReads(() => 'limited');

		await settle();

		expect(served.reads).toHaveLength(5);
		expect(getProductBatches().sent).toHaveLength(12);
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
		serveJobReads(() => 'QUEUED');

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

		forgetSettleTimingForTests();
		vi.setSystemTime(NOW + 3 * MINUTE);
		await settle();

		expect(reads).toHaveLength(2);
		expect(getProductBatches().kept['ai.enrich']).toStrictEqual([]);
	});

	it('WHEN the pages read don’t reach back to the batch THEN it is kept: it may be further down', async () => {
		vi.setSystemTime(NOW - 30 * MINUTE);
		keepLost('ai.enrich', ['SKU-1']);
		vi.setSystemTime(NOW);
		const newer = () => job({ type: 'ai.enrich', createdAt: created(MINUTE) });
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

		forgetSettleTimingForTests();
		vi.setSystemTime(NOW + 3 * MINUTE);
		await settle();
		expect(getProductBatches().kept['ai.enrich']).toStrictEqual([]);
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
		serveJobReads(() => 'QUEUED');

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
