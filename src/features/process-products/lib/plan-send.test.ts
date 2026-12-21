import { describe, expect, it } from 'vitest';

import type { Product } from '@/entities/product';

import { isUuid } from '@/shared/lib';

import {
	product,
	productEnrichment,
	productImage,
	readyEnrichment,
} from '@/__tests__/fixtures';

import { type Batch, planSend, type SendContext } from './plan-send';

const skus = (count: number, prefix = 'SKU'): string[] =>
	Array.from({ length: count }, (_, index) => `${prefix}-${index + 1}`);

const pending = (sku: string): Product =>
	product({
		sku,
		imageUrl: `https://shop.example/${sku}.jpg`,
		image: productImage('PENDING'),
		enrichment: productEnrichment('PENDING'),
	});

const context = (overrides: Partial<SendContext> = {}): SendContext => ({
	aiProductsLeft: null,
	kept: [],
	onTheirWay: new Set(),
	unfinishedJobs: 0,
	...overrides,
});

const keptBatch = (batchSkus: string[]): Batch => ({
	skus: batchSkus,
	key: '0b8e3c1a-5f7e-4a51-9a39-2f0c8f6d1e77',
});

const sizes = (plan: ReturnType<typeof planSend>): number[] =>
	plan.batches.map((batch) => batch.skus.length);

const sentSkus = (plan: ReturnType<typeof planSend>): string[] =>
	plan.batches.flatMap((batch) => batch.skus);

describe('planSend', () => {
	it.each([
		['enrich', 45, [20, 20, 5]],
		['images', 120, [50, 50, 20]],
	] as const)(
		'WHEN %s is asked for %i products THEN all go, in list order, in batches of %j, each with its own key',
		(action, count, expected) => {
			const plan = planSend(action, skus(count).map(pending), context());

			expect(sizes(plan)).toStrictEqual(expected);
			expect(sentSkus(plan)).toStrictEqual(skus(count));
			expect(plan.products).toBe(count);
			const keys = plan.batches.map((batch) => batch.key);
			expect(keys.every(isUuid)).toBe(true);
			expect(new Set(keys).size).toBe(keys.length);
			expect(plan.overAllowance).toBe(0);
			expect(plan.overBatchCap).toBe(0);
		},
	);

	it('WHEN some are already enriched THEN they are left out and counted', () => {
		const done = product({ sku: 'DONE-1', enrichment: readyEnrichment() });

		const plan = planSend(
			'enrich',
			[pending('A-1'), done, pending('B-2')],
			context(),
		);

		expect(sentSkus(plan)).toStrictEqual(['A-1', 'B-2']);
		expect(plan.alreadyDone).toStrictEqual(['DONE-1']);
	});

	it('WHEN fewer AI products are left than asked THEN only the first that fit go, and the rest are counted as over the allowance', () => {
		const plan = planSend(
			'enrich',
			skus(30).map(pending),
			context({ aiProductsLeft: 25 }),
		);

		expect(sentSkus(plan)).toStrictEqual(skus(25));
		expect(sizes(plan)).toStrictEqual([20, 5]);
		expect(plan.overAllowance).toBe(5);
	});

	it('WHEN no AI products are left THEN nothing goes', () => {
		const plan = planSend(
			'enrich',
			skus(3).map(pending),
			context({ aiProductsLeft: 0 }),
		);

		expect(plan.batches).toStrictEqual([]);
		expect(plan.overAllowance).toBe(3);
	});

	it('WHEN more than 10 batches would be needed for enrichment THEN the first 200 go and the rest wait for the cap', () => {
		const plan = planSend('enrich', skus(230).map(pending), context());

		expect(sentSkus(plan)).toStrictEqual(skus(200));
		expect(plan.batches).toHaveLength(10);
		expect(plan.overBatchCap).toBe(30);
	});

	it.each([
		['enrich', 8, 2, 40],
		['enrich', 10, 0, 0],
		['images', 49, 1, 50],
	] as const)(
		'WHEN %s is asked while this tab has %i of its jobs unfinished THEN only %i batches go, so the press never plans past Relay’s cap',
		(action, unfinishedJobs, batches, products) => {
			const plan = planSend(
				action,
				skus(200).map(pending),
				context({ unfinishedJobs }),
			);

			expect(plan.batches).toHaveLength(batches);
			expect(plan.products).toBe(products);
			expect(plan.overBatchCap).toBe(200 - products);
		},
	);

	it('WHEN this tab has more unfinished jobs than the cap THEN nothing goes, and nothing is counted as past the allowance', () => {
		const plan = planSend(
			'enrich',
			skus(5).map(pending),
			context({ unfinishedJobs: 12, aiProductsLeft: 100 }),
		);

		expect(plan.batches).toStrictEqual([]);
		expect(plan.overBatchCap).toBe(5);
		expect(plan.overAllowance).toBe(0);
	});

	it('WHEN both the allowance and the cap hold products back THEN each is counted for its own', () => {
		const plan = planSend(
			'enrich',
			skus(400).map(pending),
			context({ aiProductsLeft: 300 }),
		);

		expect(plan.products).toBe(200);
		expect(plan.overAllowance).toBe(100);
		expect(plan.overBatchCap).toBe(100);
	});

	it('WHEN images are asked THEN products with no image link or a ready image are left out', () => {
		const items = [
			...skus(3).map(pending),
			product({ sku: 'NO-LINK', imageUrl: null, image: null }),
			product({
				sku: 'HAS-IMAGE',
				imageUrl: 'https://shop.example/has.jpg',
				image: productImage('READY'),
			}),
		];

		const plan = planSend('images', items, context());

		expect(sentSkus(plan)).toStrictEqual(skus(3));
		expect(plan.withoutImage).toStrictEqual(['NO-LINK']);
		expect(plan.alreadyDone).toStrictEqual(['HAS-IMAGE']);
	});

	it('WHEN images are asked for enriched products without a photo THEN each batch counts those that will read as not enriched', () => {
		const enriched = (sku: string): Product =>
			product({
				sku,
				imageUrl: `https://shop.example/${sku}.jpg`,
				image: productImage('PENDING'),
				enrichment: readyEnrichment(),
			});
		const items = [
			...skus(30, 'E').map(enriched),
			...skus(70).map(pending),
			...skus(5, 'F').map(enriched),
		];

		const plan = planSend('images', items, context());

		expect(plan.batches.map((batch) => batch.photoResets)).toStrictEqual([
			30, 0, 5,
		]);
		expect(
			planSend('enrich', [enriched('E-1')], context()).batches,
		).toStrictEqual([]);
	});

	it('WHEN products are on their way from this tab’s earlier send THEN they are left out and counted as such', () => {
		const plan = planSend(
			'enrich',
			skus(5).map(pending),
			context({ onTheirWay: new Set(['SKU-2', 'SKU-4']) }),
		);

		expect(sentSkus(plan)).toStrictEqual(['SKU-1', 'SKU-3', 'SKU-5']);
		expect(plan.onTheirWay).toStrictEqual(['SKU-2', 'SKU-4']);
	});

	it('WHEN a kept batch is selected in full THEN it goes first, whole and with its key, and the rest get new keys', () => {
		const kept = keptBatch(['B-1', 'B-2']);

		const plan = planSend(
			'enrich',
			['A-1', 'B-1', 'B-2', 'C-1'].map(pending),
			context({ kept: [kept] }),
		);

		expect(plan.batches[0]).toMatchObject({ ...kept, replay: true });
		expect(plan.batches[1].skus).toStrictEqual(['A-1', 'C-1']);
		expect(plan.batches[1].key).not.toBe(kept.key);
		expect(plan.products).toBe(4);
	});

	it('WHEN only part of a kept batch is selected THEN those products go in no batch, wait for the rest of it, and hold their place in the allowance', () => {
		const kept = keptBatch(['B-1', 'B-2', 'B-3']);

		const plan = planSend(
			'enrich',
			['A-1', 'B-1', 'A-2'].map(pending),
			context({ kept: [kept], aiProductsLeft: 4 }),
		);

		expect(sentSkus(plan)).toStrictEqual(['A-1']);
		expect(plan.unsettled).toStrictEqual(['B-1']);
		expect(plan.keptOnHold).toBe(3);
		expect(plan.aiProductsLeft).toBe(1);
		expect(plan.overAllowance).toBe(1);
	});

	it('WHEN a kept batch is selected in full with nothing left to do THEN it is not sent and its key is let go', () => {
		const kept = keptBatch(['DONE-1']);

		const plan = planSend(
			'enrich',
			[product({ sku: 'DONE-1', enrichment: readyEnrichment() })],
			context({ kept: [kept] }),
		);

		expect(plan.batches).toStrictEqual([]);
		expect(plan.settledKeys).toStrictEqual([kept.key]);
	});

	it('WHEN a short kept batch goes with new products THEN the batches still stop at the cap, and the rest wait for it', () => {
		const kept = keptBatch(skus(10, 'K'));

		const plan = planSend(
			'enrich',
			[...skus(10, 'K'), ...skus(190)].map(pending),
			context({ kept: [kept] }),
		);

		expect(sizes(plan)).toStrictEqual([10, 20, 20, 20, 20, 20, 20, 20, 20, 20]);
		expect(plan.products).toBe(190);
		expect(plan.overBatchCap).toBe(10);
	});

	it('WHEN a kept batch this press doesn’t send again may hold one of Relay’s places THEN the cap counts it with the unfinished jobs', () => {
		const kept = keptBatch(['B-1', 'B-2']);

		const plan = planSend(
			'enrich',
			['B-1', ...skus(20)].map(pending),
			context({ kept: [kept], unfinishedJobs: 9 }),
		);

		expect(plan.batches).toStrictEqual([]);
		expect(plan.unsettled).toStrictEqual(['B-1']);
		expect(plan.overBatchCap).toBe(20);
	});
});
