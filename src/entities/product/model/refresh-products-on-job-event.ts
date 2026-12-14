import type { JobType, JobUpdatedEvent } from '@/entities/job/@x/product';

import { type InvalidationTag, LIST_TAG_ID } from '@/shared/api';

// pipeline.finalize updates only its pipeline: the batches before it already refreshed the list.
const TYPES_THAT_WRITE_NO_PRODUCT: readonly JobType[] = [
	'MOCK',
	'CHARGE',
	'pipeline.finalize',
];

// The event carries no type today, so a type the cache doesn't know counts as one that writes products.
export function refreshProductsOnJobEvent(
	event: JobUpdatedEvent,
	cachedType: JobType | undefined,
): InvalidationTag[] {
	if (event.status !== 'SUCCEEDED') return [];

	const type = event.type ?? cachedType;
	if (type !== undefined && TYPES_THAT_WRITE_NO_PRODUCT.includes(type)) {
		return [];
	}

	return [{ type: 'Product', id: LIST_TAG_ID }];
}
