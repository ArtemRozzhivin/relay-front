import type { JobStatus } from '@/entities/job';

import type { ProductJobType } from '../config';
import type { ProductBatches } from './product-batches';

export type Reading = 'read' | 'unread' | 'rate-limited';

export const STORAGE_PREFIX = 'relay.product-batches.';

// Apart from the code that uses it, which loads entities and copy: a test setup can reset it
// without loading those before a test's vi.mock replaces them.
export const batchState = {
	record: null as ProductBatches | null,
	// Out right now: the answer, not a reading of Relay's jobs, settles these.
	sending: new Set<string>(),
	// A job's events can land before the answer that names it, while no recorded job has its id yet.
	earlyStatuses: new Map<string, { status: JobStatus; at: number }>(),
	settling: new Map<ProductJobType, Promise<Reading>>(),
	settledAt: new Map<ProductJobType, number>(),
};

export function resetSettleTimingForTests(): void {
	batchState.settling.clear();
	batchState.settledAt.clear();
}

export function resetProductBatchesForTests(): void {
	resetSettleTimingForTests();
	batchState.record = null;
	batchState.sending.clear();
	batchState.earlyStatuses.clear();
	if (typeof window === 'undefined') return;
	for (const key of Object.keys(window.sessionStorage)) {
		if (key.startsWith(STORAGE_PREFIX)) window.sessionStorage.removeItem(key);
	}
}
