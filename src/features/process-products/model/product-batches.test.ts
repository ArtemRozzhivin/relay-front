import { http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { makeStore } from '@/app/store';

import type { JobStatus } from '@/entities/job';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';

import { job } from '@/__tests__/fixtures';

import {
	aiProductsOnHold,
	forgetBatch,
	forgetProductBatches,
	forgetSettledJobs,
	getProductBatches,
	keepBatch,
	noteProductJobEvent,
	recheckSentProductJobs,
	recordSentJob,
	skusOnTheirWay,
} from './product-batches';

const KEY = '0b8e3c1a-5f7e-4a51-9a39-2f0c8f6d1e77';
const AI_JOB = '6f1c2b9e-3a4d-4e8f-9b1a-2c3d4e5f6a7b';
const IMAGE_JOB = '7a2d3c0f-4b5e-4f90-8c2b-3d4e5f6a7b8c';

const finalEvent = (id: string, status: JobStatus = 'SUCCEEDED') => ({
	id,
	status,
	attempts: 1,
	updatedAt: '2026-12-18T10:00:00.000Z',
});

beforeEach(() => {
	forgetProductBatches();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('product batches', () => {
	it('WHEN the page loads again THEN the kept keys and the jobs still on their way come back from the tab’s storage', async () => {
		keepBatch('ai.enrich', { skus: ['A-1'], key: KEY });
		recordSentJob('image.process', IMAGE_JOB, ['B-1']);

		vi.resetModules();
		const reloaded = await import('./product-batches');

		expect(reloaded.getProductBatches()).toStrictEqual({
			kept: { 'ai.enrich': [{ skus: ['A-1'], key: KEY }], 'image.process': [] },
			sent: [
				{
					id: IMAGE_JOB,
					type: 'image.process',
					skus: ['B-1'],
					finishedAt: null,
				},
			],
		});
	});

	it('WHEN a batch is kept again or let go THEN only that key changes, and the others stay', () => {
		const other = {
			skus: ['C-1'],
			key: '1c9f4d2b-6e8a-4b3c-8d7e-5f6a7b8c9d0e',
		};
		keepBatch('ai.enrich', { skus: ['A-1'], key: KEY });
		keepBatch('ai.enrich', other);
		keepBatch('ai.enrich', { skus: ['A-1'], key: KEY });

		expect(getProductBatches().kept['ai.enrich']).toStrictEqual([
			other,
			{ skus: ['A-1'], key: KEY },
		]);

		forgetBatch('ai.enrich', KEY);

		expect(getProductBatches().kept['ai.enrich']).toStrictEqual([other]);
	});

	it('WHEN an image job ends THEN its products are no longer on their way', () => {
		recordSentJob('image.process', IMAGE_JOB, ['B-1', 'B-2']);
		expect(skusOnTheirWay(getProductBatches(), 'image.process')).toStrictEqual(
			new Set(['B-1', 'B-2']),
		);

		noteProductJobEvent({ ...finalEvent(IMAGE_JOB), status: 'RUNNING' });
		expect(getProductBatches().sent).toHaveLength(1);

		noteProductJobEvent(finalEvent(IMAGE_JOB, 'DEAD_LETTERED'));
		expect(getProductBatches().sent).toStrictEqual([]);
	});

	it('WHEN an AI job ends THEN its products are free at once, but hold the allowance until billing is read after it', () => {
		vi.useFakeTimers({ now: 1_000 });
		recordSentJob('ai.enrich', AI_JOB, ['A-1', 'A-2', 'A-3']);
		expect(aiProductsOnHold(getProductBatches(), 500)).toBe(3);

		vi.setSystemTime(2_000);
		noteProductJobEvent(finalEvent(AI_JOB));

		const batches = getProductBatches();
		expect(skusOnTheirWay(batches, 'ai.enrich').size).toBe(0);
		expect(aiProductsOnHold(batches, undefined)).toBe(3);
		expect(aiProductsOnHold(batches, 1_500)).toBe(3);
		expect(aiProductsOnHold(batches, 2_500)).toBe(0);

		forgetSettledJobs(1_500);
		expect(getProductBatches().sent).toHaveLength(1);
		forgetSettledJobs(2_500);
		expect(getProductBatches().sent).toStrictEqual([]);
	});

	it('WHEN the session ends THEN every kept key and recorded job is gone, from memory and the tab’s storage', () => {
		keepBatch('image.process', { skus: ['B-1'], key: KEY });
		recordSentJob('ai.enrich', AI_JOB, ['A-1']);

		forgetProductBatches();

		expect(getProductBatches()).toStrictEqual({
			kept: { 'ai.enrich': [], 'image.process': [] },
			sent: [],
		});
		const keys = Array.from({ length: window.sessionStorage.length }, (_, at) =>
			window.sessionStorage.key(at),
		);
		expect(
			keys.filter((key) => key?.startsWith('relay.product-batches.')),
		).toStrictEqual([]);
	});

	it('WHEN the socket connects again THEN each job still on its way is read: an ended one is let go, an unknown one forgotten, a running one kept', async () => {
		const running = '8b3e4d1a-5c6f-4a01-9d3c-4e5f6a7b8c9d';
		recordSentJob('image.process', IMAGE_JOB, ['B-1']);
		recordSentJob('image.process', AI_JOB, ['B-2']);
		recordSentJob('image.process', running, ['B-3']);
		server.use(
			http.get(`${apiUrl}/jobs/:id`, ({ params }) => {
				if (params.id === IMAGE_JOB) {
					return ok(
						job({ id: IMAGE_JOB, type: 'image.process', status: 'SUCCEEDED' }),
					);
				}
				if (params.id === running) {
					return ok(
						job({ id: running, type: 'image.process', status: 'RUNNING' }),
					);
				}
				return fail(404, 'JOB_NOT_FOUND', 'Job not found');
			}),
		);

		await recheckSentProductJobs(makeStore().dispatch);

		expect(getProductBatches().sent.map((sent) => sent.id)).toStrictEqual([
			running,
		]);
	});
});
