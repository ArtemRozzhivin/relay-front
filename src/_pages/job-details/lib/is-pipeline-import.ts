import type { Job } from '@/entities/job';

export function isPipelineImport(
	job: Pick<Job, 'type' | 'pipelineId'>,
): boolean {
	return job.type === 'import.csv' && job.pipelineId !== null;
}
