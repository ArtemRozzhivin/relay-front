import { isJobFinal, type Job, JOB_TYPE_LABELS } from '@/entities/job';

export function isKnownJobType(type: Job['type']): boolean {
	return Object.hasOwn(JOB_TYPE_LABELS, type);
}

export function jobTitle(type: Job['type']): string {
	// A type the API adds after this build has no label yet, so it shows as the API names it.
	return isKnownJobType(type) ? JOB_TYPE_LABELS[type] : String(type);
}

export function isPipelineImport(
	job: Pick<Job, 'type' | 'pipelineId'>,
): boolean {
	return job.type === 'import.csv' && job.pipelineId !== null;
}

export function tookMs(
	job: Pick<Job, 'status' | 'startedAt' | 'finishedAt'>,
): number | null {
	if (!isJobFinal(job.status)) return null;
	if (job.startedAt === null || job.finishedAt === null) return null;

	const ms = Date.parse(job.finishedAt) - Date.parse(job.startedAt);
	return Number.isFinite(ms) && ms >= 0 ? ms : null;
}
