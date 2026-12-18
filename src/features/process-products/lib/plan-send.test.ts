import { describe, expect, it } from 'vitest';

import type { Product } from '@/entities/product';

import { isUuid } from '@/shared/lib';

import {
	product,
	productEnrichment,
	productImage,
	readyEnrichment,
} from '@/__tests__/fixtures';

import { planSend, toBatches } from './plan-send';

const skus = (count: number, prefix = 'SKU'): string[] =>
	Array.from({ length: count }, (_, index) => `${prefix}-${index + 1}`);

const pending = (sku: string): Product =>
	product({
		sku,
		imageUrl: `https://shop.example/${sku}.jpg`,
		image: productImage('PENDING'),
		enrichment: productEnrichment('PENDING'),
	});

describe('planSend', () => {
	it('WHEN enrichment is asked for 45 products THEN all go, in list order, in 3 batches of at most 20', () => {
		const plan = planSend('enrich', skus(45).map(pending), null);

		expect(plan.skus).toStrictEqual(skus(45));
		expect(plan.batchCount).toBe(3);
		expect(plan.overAllowance).toBe(0);
		expect(plan.overBatchCap).toBe(0);
	});

	it('WHEN some are already enriched THEN they are left out and counted', () => {
		const done = product({ sku: 'DONE-1', enrichment: readyEnrichment() });

		const plan = planSend(
			'enrich',
			[pending('A-1'), done, pending('B-2')],
			null,
		);

		expect(plan.skus).toStrictEqual(['A-1', 'B-2']);
		expect(plan.alreadyDone).toStrictEqual(['DONE-1']);
	});

	it('WHEN fewer AI products are left than asked THEN only the first that fit go, and the rest are counted as over the allowance', () => {
		const plan = planSend('enrich', skus(30).map(pending), 25);

		expect(plan.skus).toStrictEqual(skus(25));
		expect(plan.batchCount).toBe(2);
		expect(plan.overAllowance).toBe(5);
	});

	it('WHEN no AI products are left THEN nothing goes', () => {
		const plan = planSend('enrich', skus(3).map(pending), 0);

		expect(plan.skus).toStrictEqual([]);
		expect(plan.overAllowance).toBe(3);
	});

	it('WHEN more than 10 batches would be needed for enrichment THEN the first 200 go and the rest wait for the cap', () => {
		const plan = planSend('enrich', skus(230).map(pending), null);

		expect(plan.skus).toStrictEqual(skus(200));
		expect(plan.batchCount).toBe(10);
		expect(plan.overBatchCap).toBe(30);
	});

	it('WHEN images are asked THEN products with no image link or a ready image are left out, in batches of at most 50', () => {
		const items = [
			...skus(120).map(pending),
			product({ sku: 'NO-LINK', imageUrl: null, image: null }),
			product({
				sku: 'HAS-IMAGE',
				imageUrl: 'https://shop.example/has.jpg',
				image: productImage('READY'),
			}),
		];

		const plan = planSend('images', items, null);

		expect(plan.skus).toStrictEqual(skus(120));
		expect(plan.batchCount).toBe(3);
		expect(plan.withoutImage).toStrictEqual(['NO-LINK']);
		expect(plan.alreadyDone).toStrictEqual(['HAS-IMAGE']);
	});

	it('WHEN images are asked for enriched products without a photo THEN they are counted as going back to not enriched', () => {
		const enriched = product({
			sku: 'ENRICHED',
			imageUrl: 'https://shop.example/e.jpg',
			image: productImage('PENDING'),
			enrichment: readyEnrichment(),
		});

		const plan = planSend('images', [enriched, pending('A-1')], null);

		expect(plan.photoResets).toBe(1);
		expect(planSend('enrich', [enriched], null).photoResets).toBe(0);
	});
});

describe('toBatches', () => {
	it.each([
		[20, 45, [20, 20, 5]],
		[50, 120, [50, 50, 20]],
	])(
		'WHEN %i per batch and %i SKUs THEN batches of %j, each with its own key',
		(size, count, sizes) => {
			const batches = toBatches(skus(count), size, []);

			expect(batches.map((batch) => batch.skus.length)).toStrictEqual(sizes);
			expect(batches.flatMap((batch) => batch.skus)).toStrictEqual(skus(count));
			const keys = batches.map((batch) => batch.key);
			expect(keys.every(isUuid)).toBe(true);
			expect(new Set(keys).size).toBe(keys.length);
		},
	);

	it('WHEN a kept batch is asked again in full THEN it goes first with its key, and the rest get new ones', () => {
		const kept = {
			skus: ['B-1', 'B-2'],
			key: '0b8e3c1a-5f7e-4a51-9a39-2f0c8f6d1e77',
		};

		const batches = toBatches(['A-1', 'B-1', 'B-2', 'C-1'], 20, [kept]);

		expect(batches[0]).toStrictEqual(kept);
		expect(batches[1].skus).toStrictEqual(['A-1', 'C-1']);
		expect(batches[1].key).not.toBe(kept.key);
	});

	it('WHEN only part of a kept batch is asked again THEN it is a new request with a new key', () => {
		const kept = {
			skus: ['B-1', 'B-2'],
			key: '0b8e3c1a-5f7e-4a51-9a39-2f0c8f6d1e77',
		};

		const batches = toBatches(['B-1'], 20, [kept]);

		expect(batches).toHaveLength(1);
		expect(batches[0].skus).toStrictEqual(['B-1']);
		expect(batches[0].key).not.toBe(kept.key);
	});
});
