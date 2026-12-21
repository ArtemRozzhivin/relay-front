import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { JobStatus } from '@/entities/job';

import {
	aiProductsOnHold,
	claimProductBatches,
	forgetBatch,
	forgetProductBatches,
	forgetSettledJobs,
	getProductBatches,
	noteProductJobEvent,
	recordSentJob,
	sendContextFor,
	startSending,
	stopSending,
} from './product-batches';

const KEY = '0b8e3c1a-5f7e-4a51-9a39-2f0c8f6d1e77';
const OTHER_KEY = '1c9f4d2b-6e8a-4b3c-8d7e-5f6a7b8c9d0e';
const AI_JOB = '6f1c2b9e-3a4d-4e8f-9b1a-2c3d4e5f6a7b';
const IMAGE_JOB = '7a2d3c0f-4b5e-4f90-8c2b-3d4e5f6a7b8c';
const VIEWER = '2a8d5e1f-7b3c-4d9e-8f0a-1b2c3d4e5f60';

const event = (id: string, status: JobStatus) => ({
	id,
	status,
	attempts: 1,
	updatedAt: '2026-12-18T10:00:00.000Z',
});

const queued = (id: string) => ({ id, status: 'QUEUED' as const });

const onTheirWay = (action: 'enrich' | 'images') =>
	sendContextFor(getProductBatches(), action, null).onTheirWay;

const storedKeys = () =>
	Object.keys(window.sessionStorage).filter((key) =>
		key.startsWith('relay.product-batches.'),
	);

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: 1_000 });
});

afterEach(() => {
	vi.useRealTimers();
});

describe('product batches', () => {
	it('WHEN the page loads again THEN the owner, the kept keys and the jobs still on their way come back from the tab’s storage', async () => {
		claimProductBatches(VIEWER);
		startSending('ai.enrich', { skus: ['A-1'], key: KEY });
		recordSentJob('image.process', queued(IMAGE_JOB), ['B-1']);

		vi.resetModules();
		const reloaded = await import('./product-batches');

		expect(reloaded.getProductBatches()).toStrictEqual({
			owner: VIEWER,
			kept: {
				'ai.enrich': [
					{ skus: ['A-1'], key: KEY, keptAt: 1_000, lastSentAt: 1_000 },
				],
				'image.process': [],
			},
			sent: [
				{
					id: IMAGE_JOB,
					type: 'image.process',
					skus: ['B-1'],
					startedAt: null,
					finishedAt: null,
				},
			],
		});
	});

	it('WHEN a batch goes again or is let go THEN only that key changes, and a replay keeps the time it was first kept and notes when it last went', () => {
		startSending('ai.enrich', { skus: ['A-1'], key: KEY });
		stopSending('ai.enrich', KEY, { keep: true });
		startSending('ai.enrich', { skus: ['C-1'], key: OTHER_KEY });
		stopSending('ai.enrich', OTHER_KEY, { keep: true });
		vi.setSystemTime(5_000);
		startSending('ai.enrich', { skus: ['A-1'], key: KEY });

		expect(getProductBatches().kept['ai.enrich']).toStrictEqual([
			{ skus: ['C-1'], key: OTHER_KEY, keptAt: 1_000, lastSentAt: 1_000 },
			{ skus: ['A-1'], key: KEY, keptAt: 1_000, lastSentAt: 5_000 },
		]);

		stopSending('ai.enrich', KEY, { keep: false });
		forgetBatch('ai.enrich', OTHER_KEY);

		expect(getProductBatches().kept['ai.enrich']).toStrictEqual([]);
	});

	it('WHEN an image job ends THEN its products are no longer on their way', () => {
		recordSentJob('image.process', queued(IMAGE_JOB), ['B-1', 'B-2']);
		expect(onTheirWay('images')).toStrictEqual(new Set(['B-1', 'B-2']));

		noteProductJobEvent(event(IMAGE_JOB, 'RUNNING'));
		expect(getProductBatches().sent).toHaveLength(1);

		noteProductJobEvent(event(IMAGE_JOB, 'DEAD_LETTERED'));
		expect(getProductBatches().sent).toStrictEqual([]);
	});

	it('WHEN a job’s events land before the answer that names it THEN the job is recorded as far along as they say', () => {
		noteProductJobEvent({
			...event(IMAGE_JOB, 'SUCCEEDED'),
			type: 'image.process',
		});
		noteProductJobEvent(event(AI_JOB, 'RUNNING'));

		recordSentJob('image.process', queued(IMAGE_JOB), ['B-1']);
		recordSentJob('ai.enrich', queued(AI_JOB), ['A-1']);

		expect(onTheirWay('images').size).toBe(0);
		expect(getProductBatches().sent).toStrictEqual([
			expect.objectContaining({ id: AI_JOB, startedAt: 1_000 }),
		]);
	});

	it('WHEN another type’s job ends before any answer THEN it isn’t kept for one', () => {
		noteProductJobEvent({ ...event(IMAGE_JOB, 'SUCCEEDED'), type: 'MOCK' });

		recordSentJob('image.process', queued(IMAGE_JOB), ['B-1']);

		expect(onTheirWay('images')).toStrictEqual(new Set(['B-1']));
	});

	it('WHEN this tab’s own jobs of a type haven’t finished THEN the send context counts them', () => {
		recordSentJob('ai.enrich', queued(AI_JOB), ['A-1']);
		recordSentJob('ai.enrich', queued(OTHER_KEY), ['A-2']);
		noteProductJobEvent(event(OTHER_KEY, 'SUCCEEDED'));
		recordSentJob('image.process', queued(IMAGE_JOB), ['B-1']);

		expect(
			sendContextFor(getProductBatches(), 'enrich', null).unfinishedJobs,
		).toBe(1);
	});

	it('WHEN an AI job starts THEN it holds the allowance only until billing is read some seconds after, the worker having taken it by then', () => {
		recordSentJob('ai.enrich', queued(AI_JOB), ['A-1', 'A-2', 'A-3']);
		expect(aiProductsOnHold(getProductBatches(), 900_000)).toBe(3);

		vi.setSystemTime(2_000);
		noteProductJobEvent(event(AI_JOB, 'RUNNING'));

		const batches = getProductBatches();
		expect(onTheirWay('enrich').size).toBe(3);
		expect(aiProductsOnHold(batches, undefined)).toBe(3);
		expect(aiProductsOnHold(batches, 3_000)).toBe(3);
		expect(aiProductsOnHold(batches, 12_000)).toBe(0);

		forgetSettledJobs(12_000);
		expect(getProductBatches().sent).toHaveLength(1);
	});

	it('WHEN an AI job ends THEN its products are free at once, and it holds the allowance until billing is read after it', () => {
		recordSentJob('ai.enrich', queued(AI_JOB), ['A-1', 'A-2', 'A-3']);

		vi.setSystemTime(2_000);
		noteProductJobEvent(event(AI_JOB, 'SUCCEEDED'));

		const batches = getProductBatches();
		expect(onTheirWay('enrich').size).toBe(0);
		expect(aiProductsOnHold(batches, 1_500)).toBe(3);
		expect(aiProductsOnHold(batches, 2_500)).toBe(0);

		forgetSettledJobs(1_500);
		expect(getProductBatches().sent).toHaveLength(1);
		forgetSettledJobs(2_500);
		expect(getProductBatches().sent).toStrictEqual([]);
	});

	it('WHEN everything is forgotten THEN every kept key and recorded job is gone, from memory and the tab’s storage', () => {
		claimProductBatches(VIEWER);
		startSending('image.process', { skus: ['B-1'], key: KEY });
		recordSentJob('ai.enrich', queued(AI_JOB), ['A-1']);
		expect(storedKeys()).toHaveLength(3);

		forgetProductBatches();

		expect(getProductBatches()).toStrictEqual({
			owner: null,
			kept: { 'ai.enrich': [], 'image.process': [] },
			sent: [],
		});
		expect(storedKeys()).toStrictEqual([]);
	});

	it('WHEN another account claims the tab THEN the last one’s batches are forgotten, and the same account keeps its own', () => {
		claimProductBatches(VIEWER);
		recordSentJob('ai.enrich', queued(AI_JOB), ['A-1']);

		claimProductBatches(VIEWER);
		expect(getProductBatches().sent).toHaveLength(1);

		claimProductBatches('3b9e7c51-0d2a-4f68-9c14-6a8e2f0b7d35');
		expect(getProductBatches()).toStrictEqual({
			owner: '3b9e7c51-0d2a-4f68-9c14-6a8e2f0b7d35',
			kept: { 'ai.enrich': [], 'image.process': [] },
			sent: [],
		});
	});
});
