import type { Product } from '@/entities/product';

import { randomUuid } from '@/shared/lib';

import { PRODUCT_ACTION_LIMITS, type ProductAction } from '../config';

export type Batch = { skus: string[]; key: string };

export type SendPlan = {
	action: ProductAction;
	skus: string[];
	batchCount: number;
	alreadyDone: string[];
	withoutImage: string[];
	overAllowance: number;
	overBatchCap: number;
	photoResets: number;
};

const hasNothingToDo = (action: ProductAction, product: Product): boolean =>
	action === 'enrich'
		? product.enrichment.status === 'READY'
		: product.image?.status === 'READY';

const batchCountOf = (count: number, size: number): number =>
	Math.ceil(count / size);

// Relay skips what is already done or has no image link, but each would still take a batch's place.
export function planSend(
	action: ProductAction,
	selected: readonly Product[],
	aiProductsLeft: number | null,
): SendPlan {
	const { batchSize, maxBatches } = PRODUCT_ACTION_LIMITS[action];
	const alreadyDone: string[] = [];
	const withoutImage: string[] = [];
	const todo: string[] = [];

	for (const product of selected) {
		if (action === 'images' && product.imageUrl === null) {
			withoutImage.push(product.sku);
		} else if (hasNothingToDo(action, product)) {
			alreadyDone.push(product.sku);
		} else {
			todo.push(product.sku);
		}
	}

	// A batch past the allowance fails whole, so only what fits is sent.
	const allowed =
		aiProductsLeft === null
			? todo.length
			: Math.min(todo.length, Math.max(0, aiProductsLeft));
	const skus = todo.slice(0, Math.min(allowed, batchSize * maxBatches));
	const sent = new Set(skus);
	// A photo made after the enrichment changes what the AI reads, so Relay shows it as not enriched.
	const photoResets =
		action === 'images'
			? selected.filter(
					(product) =>
						sent.has(product.sku) && product.enrichment.status === 'READY',
				).length
			: 0;

	return {
		action,
		skus,
		batchCount: batchCountOf(skus.length, batchSize),
		alreadyDone,
		withoutImage,
		overAllowance: todo.length - allowed,
		overBatchCap: allowed - skus.length,
		photoResets,
	};
}

/**
 * Splits `skus` into batches of at most `size`, each with its own Idempotency-Key. A `kept`
 * batch whose SKUs are all asked again goes first with its key, so a batch whose answer was lost
 * replays instead of starting twice.
 */
export function toBatches(
	skus: readonly string[],
	size: number,
	kept: readonly Batch[],
): Batch[] {
	const asked = new Set(skus);
	const reused = kept.filter((batch) =>
		batch.skus.every((sku) => asked.has(sku)),
	);
	const taken = new Set(reused.flatMap((batch) => batch.skus));
	const rest = skus.filter((sku) => !taken.has(sku));
	const fresh: Batch[] = [];
	for (let start = 0; start < rest.length; start += size) {
		fresh.push({ skus: rest.slice(start, start + size), key: randomUuid() });
	}
	return [...reused, ...fresh];
}
