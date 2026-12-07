'use client';

import { parseAsStringLiteral, useQueryStates } from 'nuqs';

import {
	type GetJobsFilters,
	JOB_STATUSES,
	JOB_TYPES,
	type JobStatus,
	type JobType,
} from '@/entities/job';

const JOBS_FILTER_PARSERS = {
	status: parseAsStringLiteral(JOB_STATUSES),
	type: parseAsStringLiteral(JOB_TYPES),
};

interface UseJobsFiltersReturn {
	filters: GetJobsFilters;
	hasFilters: boolean;
	setStatus: (status: JobStatus | null) => void;
	setType: (type: JobType | null) => void;
	clearFilters: () => void;
}

export function useJobsFilters(): UseJobsFiltersReturn {
	const [{ status, type }, setFilters] = useQueryStates(JOBS_FILTER_PARSERS);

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
