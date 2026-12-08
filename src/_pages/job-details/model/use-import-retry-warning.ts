'use client';

import type { Job } from '@/entities/job';
import { useGetPipeline } from '@/entities/pipeline';

import { isPipelineImport } from '../lib';

export type ImportRetryWarning = 'pipeline-failed' | 'pipeline-may-have-failed';

interface UseImportRetryWarningReturn {
	warning: ImportRetryWarning | null;
	isKnown: boolean;
}

const known = (
	warning: ImportRetryWarning | null,
): UseImportRetryWarningReturn => ({ warning, isKnown: true });

export function useImportRetryWarning(job: Job): UseImportRetryWarningReturn {
	// The job alone can't tell a FAILED pipeline from one that finished with errors.
	const asksPipeline = job.status === 'DEAD_LETTERED' && isPipelineImport(job);
	const { pipeline, error } = useGetPipeline(
		asksPipeline ? job.pipelineId : null,
	);

	if (!asksPipeline) return known(null);
	if (error) return known('pipeline-may-have-failed');
	if (pipeline === undefined) return { warning: null, isKnown: false };

	switch (pipeline.status) {
		case 'FAILED':
			return known('pipeline-failed');
		case 'COMPLETED':
		case 'COMPLETED_WITH_ERRORS':
			return known(null);
		case 'RUNNING':
			return known('pipeline-may-have-failed');
	}

	// Reachable when the API adds a pipeline status after this build.
	return known('pipeline-may-have-failed');
}
