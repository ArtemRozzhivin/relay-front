import { act, waitFor } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import type { Product } from '@/entities/product';

import { fail, ok } from '@/shared/api/msw';
import { isUuid } from '@/shared/lib';

import { deferred, settle } from '@/__tests__/async';
import {
	product,
	productImage,
	readyEnrichment,
	submittedJob,
} from '@/__tests__/fixtures';
import { acceptJob, serveJobs, skus, todo } from '@/__tests__/product-batches';
import { renderHookWithProviders } from '@/__tests__/test-utils';

import type { ProductAction } from '../config';
import { planSend, type SendPlan } from '../lib';
import {
	claimProductBatches,
	forgetProductBatches,
	getProductBatches,
	noteProductJobEvent,
	sendContextFor,
} from './product-batches';
import { useProcessProducts } from './use-process-products';

function planFor(action: ProductAction, items: Product[]): SendPlan {
	return planSend(
		action,
		items,
		sendContextFor(getProductBatches(), action, null),
	);
}

function renderProcess() {
	const onSettled = vi.fn();
	const rendered = renderHookWithProviders(() =>
		useProcessProducts({ onSettled }),
	);
	const send = async (action: ProductAction, items: Product[]) => {
		await act(async () => {
			await rendered.result.current.send(action, () => planFor(action, items));
		});
	};
	return { ...rendered, onSettled, send };
}

describe('useProcessProducts', () => {
	it.each([
		['enrich', 'ai.enrich', 45, [20, 20, 5]],
		['images', 'image.process', 120, [50, 50, 20]],
	] as const)(
		'WHEN %s is sent for its products THEN %s jobs go out in batches of %j, each with its own key',
		async (action, type, count, sizes) => {
			const sent = serveJobs();
			const { result, send, onSettled } = renderProcess();

			await send(action, skus(count).map(todo));

			expect(sent.map((entry) => entry.type)).toStrictEqual(
				sizes.map(() => type),
			);
			expect(sent.map((entry) => entry.skus.length)).toStrictEqual(sizes);
			expect(sent.flatMap((entry) => entry.skus)).toStrictEqual(skus(count));
			const keys = sent.map((entry) => entry.key);
			expect(keys.every(isUuid)).toBe(true);
			expect(new Set(keys).size).toBe(sizes.length);
			expect(result.current.outcome).toMatchObject({
				action,
				sentProducts: count,
				jobs: sizes.length,
				failure: null,
				unsent: 0,
			});
			expect(onSettled).toHaveBeenCalledWith(skus(count));
		},
	);

	it('WHEN the account signs out while a batch is out THEN its answer is recorded for no one, and nothing more goes', async () => {
		claimProductBatches('2a8d5e1f-7b3c-4d9e-8f0a-1b2c3d4e5f60');
		const first = deferred();
		const sent = serveJobs(async (entry, index) => {
			if (index === 0) await first.promise;
			return acceptJob(entry, index);
		});
		const { result } = renderProcess();

		let run: Promise<void> | undefined;
		act(() => {
			run = result.current.send('enrich', () =>
				planFor('enrich', skus(30).map(todo)),
			);
		});
		await waitFor(() => expect(sent).toHaveLength(1));
		forgetProductBatches();
		await act(async () => {
			first.resolve();
			await run;
		});

		expect(sent).toHaveLength(1);
		expect(getProductBatches()).toStrictEqual({
			owner: null,
			kept: { 'ai.enrich': [], 'image.process': [] },
			sent: [],
		});
	});

	it('WHEN a batch is out THEN the next waits for its answer', async () => {
		const first = deferred();
		const sent = serveJobs(async (entry, index) => {
			if (index === 0) await first.promise;
			return acceptJob(entry, index);
		});
		const { result } = renderProcess();

		let run: Promise<void> | undefined;
		act(() => {
			run = result.current.send('enrich', () =>
				planFor('enrich', skus(30).map(todo)),
			);
		});
		await waitFor(() => expect(sent).toHaveLength(1));
		await settle();
		expect(sent).toHaveLength(1);
		expect(result.current.sending).toBe('enrich');
		expect(result.current.progress).toStrictEqual({
			action: 'enrich',
			sent: 0,
			total: 2,
		});

		first.resolve();
		await act(async () => {
			await run;
		});
		expect(sent).toHaveLength(2);
		expect(result.current.sending).toBeNull();
	});

	it('WHEN Relay refuses a batch for its cap THEN nothing after it goes, and only what was sent or skipped settles', async () => {
		const sent = serveJobs((entry, index) =>
			index === 1
				? fail(
						429,
						'TOO_MANY_UNFINISHED_JOBS',
						'At most 10 ai.enrich jobs can be unfinished at once; send this one when one of them finishes',
					)
				: acceptJob(entry, index),
		);
		const { result, send, onSettled } = renderProcess();
		const done = product({ sku: 'DONE-1' });

		await send('enrich', [...skus(45).map(todo), done]);

		expect(sent).toHaveLength(2);
		expect(result.current.outcome).toMatchObject({
			sentProducts: 20,
			jobs: 1,
			failure: { kind: 'cap' },
			unsent: 25,
			alreadyDone: 1,
		});
		expect(onSettled).toHaveBeenCalledWith([...skus(20), 'DONE-1']);
		expect(result.current.isBlocked).toBe(false);
	});

	it('WHEN Relay rate-limits a batch THEN the run stops, the wait counts down, and a press during it sends nothing', async () => {
		const sent = serveJobs((entry, index) =>
			index === 0
				? fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
						headers: { 'Retry-After': '30' },
					})
				: acceptJob(entry, index),
		);
		const { result, send } = renderProcess();

		await send('images', skus(60).map(todo));

		expect(sent).toHaveLength(1);
		expect(result.current.outcome).toMatchObject({
			jobs: 0,
			failure: { kind: 'rate-limit' },
			unsent: 60,
		});
		expect(result.current.waitSeconds).toBe(30);
		expect(result.current.isBlocked).toBe(true);

		await send('images', skus(60).map(todo));
		expect(sent).toHaveLength(1);
	});

	it('WHEN a batch gets no answer and the rest is sent again THEN that batch goes first with the same key and its replay counts as started', async () => {
		let lost = true;
		const sent = serveJobs((entry, index) => {
			if (index === 1 && lost) {
				lost = false;
				return HttpResponse.error();
			}
			return index === 2
				? ok(submittedJob({ type: 'ai.enrich', replayed: true }), {
						status: 202,
					})
				: acceptJob(entry, index);
		});
		const { result, send, onSettled } = renderProcess();

		await send('enrich', skus(45).map(todo));

		expect(result.current.outcome).toMatchObject({
			jobs: 1,
			unsent: 25,
			failure: { kind: 'error', mayHaveStarted: true },
		});
		expect(onSettled).toHaveBeenLastCalledWith(skus(20));

		await send('enrich', skus(45).slice(20).map(todo));

		expect(sent.map((entry) => entry.skus.length)).toStrictEqual([
			20, 20, 20, 5,
		]);
		expect(sent[2].key).toBe(sent[1].key);
		expect(sent[2].skus).toStrictEqual(sent[1].skus);
		expect(sent[3].key).not.toBe(sent[1].key);
		expect(result.current.outcome).toMatchObject({
			sentProducts: 25,
			jobs: 2,
			failure: null,
		});
	});

	it('WHEN the page is opened again after a batch got no answer THEN sending the rest still carries that batch’s key', async () => {
		const sent = serveJobs((entry, index) =>
			index === 0 ? HttpResponse.error() : acceptJob(entry, index),
		);
		const first = renderProcess();
		await first.send('images', skus(10).map(todo));
		first.unmount();

		const second = renderProcess();
		await second.send('images', skus(10).map(todo));

		expect(sent).toHaveLength(2);
		expect(sent[1].key).toBe(sent[0].key);
	});

	it('WHEN Relay says the key was used for another request THEN the next send gives that batch a new key', async () => {
		const sent = serveJobs((entry, index) =>
			index === 0
				? fail(
						422,
						'IDEMPOTENCY_KEY_REUSED',
						'This Idempotency-Key was used with a different request',
					)
				: acceptJob(entry, index),
		);
		const { send } = renderProcess();

		await send('enrich', skus(5).map(todo));
		await send('enrich', skus(5).map(todo));

		expect(sent).toHaveLength(2);
		expect(sent[1].key).not.toBe(sent[0].key);
	});

	it('WHEN products this tab sent are pressed again before their job ends THEN they are skipped as on their way, and go again once it has ended', async () => {
		const sent = serveJobs();
		const { result, send, onSettled } = renderProcess();

		await send('enrich', skus(5).map(todo));
		await send('enrich', skus(5).map(todo));

		expect(sent).toHaveLength(1);
		expect(result.current.outcome).toMatchObject({ jobs: 0, onTheirWay: 5 });
		expect(onSettled).toHaveBeenLastCalledWith(skus(5));

		const [{ id }] = getProductBatches().sent;
		noteProductJobEvent({
			id,
			status: 'DEAD_LETTERED',
			attempts: 5,
			updatedAt: '2026-12-18T10:00:00.000Z',
		});
		await send('enrich', skus(5).map(todo));

		expect(sent).toHaveLength(2);
		expect(sent[1].key).not.toBe(sent[0].key);
	});

	it('WHEN a batch got no answer THEN its key outlives an unrelated press and an empty one, its products wait for the whole batch, and then it replays with that key', async () => {
		const sent = serveJobs((entry, index) =>
			index === 0 ? HttpResponse.error() : acceptJob(entry, index),
		);
		const { result, send, onSettled } = renderProcess();
		const other = ['OTHER-1', 'OTHER-2'].map(todo);
		const done = product({
			sku: 'DONE-1',
			imageUrl: 'https://shop.example/done.jpg',
			image: productImage('READY'),
		});

		await send('images', skus(10).map(todo));
		await send('images', other);
		await send('images', [done]);
		await send('images', skus(10).slice(0, 4).map(todo));

		expect(sent.map((entry) => entry.skus)).toStrictEqual([
			skus(10),
			['OTHER-1', 'OTHER-2'],
		]);
		expect(result.current.outcome).toMatchObject({ jobs: 0, unsettled: 4 });
		expect(onSettled).toHaveBeenLastCalledWith([]);

		await send('images', skus(10).map(todo));

		expect(sent).toHaveLength(3);
		expect(sent[2]).toStrictEqual(sent[0]);
		expect(getProductBatches().kept['image.process']).toStrictEqual([]);
	});

	it('WHEN a kept batch replays a job that has already ended THEN it goes once more under a new key, and counts as started', async () => {
		const sent = serveJobs((entry, index) => {
			if (index === 0) return HttpResponse.error();
			if (index === 1) {
				return ok(
					submittedJob({
						type: 'ai.enrich',
						status: 'SUCCEEDED',
						replayed: true,
					}),
					{ status: 202 },
				);
			}
			return acceptJob(entry, index);
		});
		const { result, send } = renderProcess();

		await send('enrich', skus(5).map(todo));
		await send('enrich', skus(5).map(todo));

		expect(sent).toHaveLength(3);
		expect(sent[1].key).toBe(sent[0].key);
		expect(sent[2].key).not.toBe(sent[0].key);
		expect(sent[2].skus).toStrictEqual(skus(5));
		expect(result.current.outcome).toMatchObject({
			sentProducts: 5,
			jobs: 1,
			failure: null,
		});
		expect(getProductBatches().kept['ai.enrich']).toStrictEqual([]);
	});

	it('WHEN a run stops after some batches THEN the photo warning counts the enriched products that were sent', async () => {
		serveJobs((entry, index) =>
			index === 1
				? fail(
						429,
						'TOO_MANY_UNFINISHED_JOBS',
						'At most 50 image.process jobs can be unfinished at once; send this one when one of them finishes',
					)
				: acceptJob(entry, index),
		);
		const { result, send } = renderProcess();
		const enriched = (sku: string): Product =>
			product({
				sku,
				imageUrl: `https://shop.example/${sku}.jpg`,
				image: productImage('PENDING'),
				enrichment: readyEnrichment(),
			});

		await send('images', [
			...skus(30).map(enriched),
			...['A', 'B'].flatMap((prefix) =>
				Array.from({ length: 35 }, (_, at) => todo(`${prefix}-${at + 1}`)),
			),
		]);

		expect(result.current.outcome).toMatchObject({
			jobs: 1,
			failure: { kind: 'cap' },
			photoResets: 30,
		});
	});

	it('WHEN every selected product is already done THEN nothing is sent, and they settle', async () => {
		const sent = serveJobs();
		const { result, send, onSettled } = renderProcess();

		await send('enrich', [product({ sku: 'DONE-1' })]);

		expect(sent).toHaveLength(0);
		expect(result.current.outcome).toMatchObject({ jobs: 0, alreadyDone: 1 });
		expect(onSettled).toHaveBeenCalledWith(['DONE-1']);
	});
});
