'use client';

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
	error: RelayError | null;
	refetch: () => void;
	recheck: () => void;
}

interface UseCurrentPipelineOptions {
	refetchOnMount?: boolean;
}

export function useCurrentPipeline({
	refetchOnMount = false,
}: UseCurrentPipelineOptions = {}): UseCurrentPipelineReturn {
	const imports = useJobs(IMPORTS, {
		limit: NEWEST_IMPORTS,
		refetchOnMountOrArgChange: refetchOnMount,
	});
	// TODO(M1): replace with GET /pipelines when relay-api adds it
	const importJob = imports.jobs.find((job) => job.pipelineId !== null) ?? null;
	const current = useGetPipeline(importJob?.pipelineId, {
		refetchOnMountOrArgChange: refetchOnMount,
	});
	const pipeline = current.pipeline ?? null;

	return {
		pipeline,
		importJob,
		// The API refuses a second start only while one is RUNNING, so a status this build doesn't know isn't.
		isRunning: pipeline?.status === 'RUNNING',
		isLoading: imports.isLoading || current.isLoading,
		error: imports.error ?? current.error,
		refetch: () => {
			imports.refetch();
			// A list answer naming the same pipeline reuses its cached (failed) entry.
			if (current.error) current.refetch();
		},
		recheck: () => {
			imports.refetch();
			current.refetch();
		},
	};
}
