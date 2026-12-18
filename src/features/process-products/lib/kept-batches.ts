import { isRecord, isUuid } from '@/shared/lib';

import type { ProductJobType } from '../config';
import type { Batch } from './plan-send';

// Per tab and per job type: a reload after an unanswered batch must still send that batch's key.
const storageKey = (type: ProductJobType): string =>
	`relay.product-batches.${type}`;

const isBatch = (value: unknown): value is Batch =>
	isRecord(value) &&
	typeof value.key === 'string' &&
	isUuid(value.key) &&
	Array.isArray(value.skus) &&
	value.skus.length > 0 &&
	value.skus.every((sku) => typeof sku === 'string');

export function readKeptBatches(type: ProductJobType): Batch[] {
	try {
		const stored: unknown = JSON.parse(
			window.sessionStorage.getItem(storageKey(type)) ?? '[]',
		);
		return Array.isArray(stored) ? stored.filter(isBatch) : [];
	} catch {
		return [];
	}
}

export function keepBatches(
	type: ProductJobType,
	batches: readonly Batch[],
): void {
	try {
		if (batches.length === 0) {
			window.sessionStorage.removeItem(storageKey(type));
		} else {
			window.sessionStorage.setItem(storageKey(type), JSON.stringify(batches));
		}
	} catch {
		// Private mode or a full quota: the keys then live in this page's memory alone.
	}
}
