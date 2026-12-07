import type { Job } from '@/entities/job';

export function isPipelineBatch(
	job: Pick<Job, 'type' | 'pipelineId'>,
): boolean {
	return (
		job.pipelineId !== null &&
		(job.type === 'ai.enrich' || job.type === 'image.process')
	);
}
