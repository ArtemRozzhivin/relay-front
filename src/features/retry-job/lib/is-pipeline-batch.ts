import { type Job, PIPELINE_BATCH_TYPES } from '@/entities/job';

export function isPipelineBatch(
	job: Pick<Job, 'type' | 'pipelineId'>,
): boolean {
	return (
		job.pipelineId !== null &&
		PIPELINE_BATCH_TYPES.some((type) => type === job.type)
	);
}
