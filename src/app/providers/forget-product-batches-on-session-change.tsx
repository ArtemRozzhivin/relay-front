'use client';

import { forgetProductBatches } from '@/features/process-products';

import { useOnSessionChange } from './use-on-session-change';

// The tab keeps one account's SKUs and job ids, which the next account in it must not see or reuse.
export function ForgetProductBatchesOnSessionChange(): null {
	useOnSessionChange(forgetProductBatches);

	return null;
}
