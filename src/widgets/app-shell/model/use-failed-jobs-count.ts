'use client';

import { useDeadLetterCounts } from '@/entities/job';

import { failedCountLabel } from '../lib';

// Unfiltered, as the overview's failed figure and an unfiltered Failed jobs page ask: one cached request.
export function useFailedJobsCount(): string | null {
	const { counts } = useDeadLetterCounts();

	return failedCountLabel(counts?.total);
}
