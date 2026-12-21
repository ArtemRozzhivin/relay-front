'use client';

import { useMemo } from 'react';
import { parseAsStringLiteral, useQueryStates } from 'nuqs';

import {
	type GetJobsFilters,
	JOB_STATUSES,
	type JobStatus,
	type JobType,
	pickableJobTypes,
} from '@/entities/job';

import { JOBS_FILTER_PARAMS } from '@/shared/config';

interface UseJobsFiltersReturn {
	filters: GetJobsFilters;
	hasFilters: boolean;
	setStatus: (status: JobStatus | null) => void;
	setType: (type: JobType | null) => void;
	clearFilters: () => void;
}

export function useJobsFilters(): UseJobsFiltersReturn {
	const types = pickableJobTypes();
	const parsers = useMemo(
		() => ({
			status: parseAsStringLiteral(JOB_STATUSES),
			type: parseAsStringLiteral(types),
		}),
		[types],
	);
	const [{ status, type }, setFilters] = useQueryStates(parsers, {
		urlKeys: JOBS_FILTER_PARAMS,
	});

	return {
		filters: { status: status ?? undefined, type: type ?? undefined },
		hasFilters: status !== null || type !== null,
		setStatus: (next) => {
			void setFilters({ status: next });
		},
		setType: (next) => {
			void setFilters({ type: next });
		},
		clearFilters: () => {
			void setFilters(null);
		},
	};
}
