'use client';

import { type GetJobsFilters, useJobs } from '@/entities/job';
import {
	isPipelineFinal,
	type Pipeline,
	useGetPipeline,
} from '@/entities/pipeline';

import type { RelayError } from '@/shared/types';

const IMPORTS: GetJobsFilters = { type: 'import.csv' };
// U10: an account runs one pipeline at a time, and TOO_MANY_RUNNING_PIPELINES at submit backs this up.
const NEWEST_IMPORTS = 5;

interface UseCurrentPipelineReturn {
	pipeline: Pipeline | null;
	isRunning: boolean;
	isLoading: boolean;
	error: RelayError | null;
	refetch: () => void;
}

export function useCurrentPipeline(): UseCurrentPipelineReturn {
	const imports = useJobs(IMPORTS, { limit: NEWEST_IMPORTS });
	// TODO(M1): replace with GET /pipelines when relay-api adds it
	const pipelineId =
		imports.jobs.find((job) => job.pipelineId !== null)?.pipelineId ?? null;
	const current = useGetPipeline(pipelineId);
	const pipeline = current.pipeline ?? null;

	return {
		pipeline,
		isRunning: pipeline !== null && !isPipelineFinal(pipeline.status),
		isLoading: imports.isLoading || current.isLoading,
		error: imports.error ?? current.error,
		refetch: () => {
			imports.refetch();
			// A list answer naming the same pipeline reuses its cached (failed) entry.
			if (current.error) current.refetch();
		},
	};
}
