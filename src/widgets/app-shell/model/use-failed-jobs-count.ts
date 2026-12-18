'use client';

import { useDeadLetters } from '@/entities/job';

import { API_MAX_PAGE_LIMIT } from '@/shared/config';

import { failedCountLabel } from '../lib';

// The same page the overview's failed-jobs card asks for, so the two share one cached request.
export function useFailedJobsCount(): string | null {
	const { jobs, hasMore } = useDeadLetters({}, { limit: API_MAX_PAGE_LIMIT });

	return failedCountLabel(jobs.length, hasMore);
}
