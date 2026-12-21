'use client';

import { useState } from 'react';

import { type GetJobsFilters, type Job, useJobs } from '@/entities/job';
import { type Pipeline, useGetPipeline } from '@/entities/pipeline';

import type { RelayError } from '@/shared/types';

const IMPORTS: GetJobsFilters = { type: 'import.csv' };
// Import only jobs can push the running pipeline's import down; one missed is refused at start.
const NEWEST_IMPORTS = 5;

interface UseCurrentPipelineReturn {
	pipeline: Pipeline | null;
	importJob: Job | null;
	isRunning: boolean;
	isLoading: boolean;
	isRefreshing: boolean;
	error: RelayError | null;
	retry: () => void;
	refresh: () => Promise<void>;
}

interface UseCurrentPipelineOptions {
	refetchOnMountOrArgChange?: boolean;
}

export function useCurrentPipeline({
	refetchOnMountOrArgChange = false,
}: UseCurrentPipelineOptions = {}): UseCurrentPipelineReturn {
	const imports = useJobs(IMPORTS, {
		limit: NEWEST_IMPORTS,
		refetchOnMountOrArgChange,
	});
	// TODO(M1): replace with GET /pipelines when relay-api adds it
	const importJob = imports.jobs.find((job) => job.pipelineId !== null) ?? null;
	const current = useGetPipeline(importJob?.pipelineId, {
		refetchOnMountOrArgChange,
	});
	const pipeline = current.pipeline ?? null;
	const [refreshes, setRefreshes] = useState(0);

	return {
		pipeline,
		importJob,
		// The API refuses a second start only while one is RUNNING, so a status this build doesn't know isn't.
		isRunning: pipeline?.status === 'RUNNING',
		isLoading: imports.isLoading || current.isLoading,
		isRefreshing: refreshes > 0,
		error: imports.error ?? current.error,
		retry: () => {
			void imports.refetch();
			// A list answer naming the same pipeline reuses its cached (failed) entry.
			if (current.error) void current.refetch();
		},
		// A newer import the list names then loads as a new pipeline, which isLoading covers.
		refresh: async () => {
			setRefreshes((count) => count + 1);
			try {
				await Promise.all([imports.refetch(), current.refetch()]);
			} finally {
				setRefreshes((count) => count - 1);
			}
		},
	};
}
