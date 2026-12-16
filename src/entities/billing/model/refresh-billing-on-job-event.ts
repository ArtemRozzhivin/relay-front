import {
	isJobFinal,
	type JobType,
	type JobUpdatedEvent,
} from '@/entities/job/@x/billing';

import type { InvalidationTag } from '@/shared/api';

// The store's product count and the month's AI allowance move only through these.
const TYPES_THAT_MOVE_USAGE: readonly JobType[] = ['import.csv', 'ai.enrich'];

// The event carries no type today, and a pipeline's batches are rarely cached: an unknown type counts.
export function refreshBillingOnJobEvent(
	event: JobUpdatedEvent,
	cachedType: JobType | undefined,
): InvalidationTag[] {
	// A cancelled or dead-lettered job may have committed rows or spent allowance before it stopped.
	if (!isJobFinal(event.status)) return [];

	const type = event.type ?? cachedType;
	if (type !== undefined && !TYPES_THAT_MOVE_USAGE.includes(type)) return [];

	return ['Billing'];
}
