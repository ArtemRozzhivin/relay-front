import type { Product } from '@/entities/product';

import { randomUuid } from '@/shared/lib';

import { PRODUCT_ACTION_LIMITS, type ProductAction } from '../config';

export type Batch = { skus: string[]; key: string };

export type PlannedBatch = Batch & {
	replay: boolean;
	products: number;
	photoResets: number;
};

export type SendPlan = {
	action: ProductAction;
	batches: PlannedBatch[];
	products: number;
	alreadyDone: string[];
	withoutImage: string[];
	onTheirWay: string[];
	unsettled: string[];
	settledKeys: string[];
	overAllowance: number;
	overBatchCap: number;
	keptOnHold: number;
	aiProductsLeft: number | null;
};

export type SendContext = {
	aiProductsLeft: number | null;
	kept: readonly Batch[];
	onTheirWay: ReadonlySet<string>;
	// This tab's own jobs of the type that haven't finished: each holds one of Relay's places.
	unfinishedJobs: number;
};

const hasNothingToDo = (action: ProductAction, product: Product): boolean =>
	action === 'enrich'
		? product.enrichment.status === 'READY'
		: product.image?.status === 'READY';

const countIn = (skus: readonly string[], set: ReadonlySet<string>): number =>
	skus.filter((sku) => set.has(sku)).length;

/**
 * Decides what one press sends: the batches, each with its Idempotency-Key, and every product
 * held back or skipped. A kept batch, whose answer was lost, goes again whole and under its key,
 * and only once all its products are selected; until then they go in no other batch, and for AI
 * they hold their place in the allowance. Until it goes again it may hold a place under Relay's
 * cap, as this tab's unfinished jobs do.
 */
export function planSend(
	action: ProductAction,
	selected: readonly Product[],
	context: SendContext,
): SendPlan {
	const { batchSize } = PRODUCT_ACTION_LIMITS[action];
	const alreadyDone: string[] = [];
	const withoutImage: string[] = [];
	const onTheirWay: string[] = [];
	const todo = new Set<string>();
	// A photo made after the enrichment changes what the AI reads, so Relay shows it as not enriched.
	const photoResetting = new Set<string>();

	for (const product of selected) {
		if (action === 'images' && product.imageUrl === null) {
			withoutImage.push(product.sku);
		} else if (hasNothingToDo(action, product)) {
			alreadyDone.push(product.sku);
		} else if (context.onTheirWay.has(product.sku)) {
			onTheirWay.push(product.sku);
		} else {
			todo.add(product.sku);
			if (action === 'images' && product.enrichment.status === 'READY') {
				photoResetting.add(product.sku);
			}
		}
	}

	const selectedSkus = new Set(selected.map((product) => product.sku));
	const inKept = new Set<string>();
	const replays: Batch[] = [];
	const settledKeys: string[] = [];
	const unsettled: string[] = [];
	let keptOnHold = 0;
	for (const batch of context.kept) {
		for (const sku of batch.skus) inKept.add(sku);
		const isCovered = batch.skus.every((sku) => selectedSkus.has(sku));
		const left = batch.skus.filter((sku) => todo.has(sku));
		if (isCovered && left.length === 0) settledKeys.push(batch.key);
		else if (isCovered) replays.push(batch);
		else {
			unsettled.push(...left);
			keptOnHold += batch.skus.length;
		}
	}

	// Relay may have committed a kept batch: unless this press sends it again, it holds a place too.
	const maxBatches = Math.max(
		0,
		PRODUCT_ACTION_LIMITS[action].maxBatches -
			context.unfinishedJobs -
			(context.kept.length - replays.length),
	);

	const aiProductsLeft =
		context.aiProductsLeft === null
			? null
			: Math.max(0, context.aiProductsLeft - keptOnHold);
	// A batch past the allowance fails whole, so only what fits is sent.
	let room = aiProductsLeft ?? Number.POSITIVE_INFINITY;
	const batches: PlannedBatch[] = [];
	let overAllowance = 0;
	let overBatchCap = 0;

	for (const batch of replays) {
		const products = countIn(batch.skus, todo);
		const fits = products <= room;
		if (fits && batches.length < maxBatches) {
			batches.push({
				...batch,
				replay: true,
				products,
				photoResets: countIn(batch.skus, photoResetting),
			});
			room -= products;
			continue;
		}
		if (fits) overBatchCap += products;
		else overAllowance += products;
		// Still unanswered, so it may yet take its products from the allowance.
		room = Math.max(0, room - batch.skus.length);
	}

	const fresh = [...todo].filter((sku) => !inKept.has(sku));
	const allowed = Math.min(fresh.length, room);
	const sending = fresh.slice(
		0,
		Math.min(allowed, (maxBatches - batches.length) * batchSize),
	);
	overAllowance += fresh.length - allowed;
	overBatchCap += allowed - sending.length;
	for (let start = 0; start < sending.length; start += batchSize) {
		const skus = sending.slice(start, start + batchSize);
		batches.push({
			skus,
			key: randomUuid(),
			replay: false,
			products: skus.length,
			photoResets: countIn(skus, photoResetting),
		});
	}

	return {
		action,
		batches,
		products: batches.reduce((sum, batch) => sum + batch.products, 0),
		alreadyDone,
		withoutImage,
		onTheirWay,
		unsettled,
		settledKeys,
		overAllowance,
		overBatchCap,
		keptOnHold,
		aiProductsLeft,
	};
}
