'use client';

import { type GetJobsFilters, type Job, useJobs } from '@/entities/job';
import type { Pipeline } from '@/entities/pipeline';

// The same arguments as find-current-pipeline's lookup: one cache entry, so no second request.
const IMPORTS: GetJobsFilters = { type: 'import.csv' };
const NEWEST_IMPORTS = 5;

export function useCurrentImportJob(pipeline: Pipeline): Job | null {
	const { jobs } = useJobs(IMPORTS, { limit: NEWEST_IMPORTS });

	return jobs.find((job) => job.id === pipeline.importJobId) ?? null;
}
