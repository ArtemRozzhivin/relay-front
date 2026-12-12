import { isJobFinal, type Job } from '@/entities/job';

export function tookMs(
	job: Pick<Job, 'status' | 'startedAt' | 'finishedAt'>,
): number | null {
	if (!isJobFinal(job.status)) return null;
	if (job.startedAt === null || job.finishedAt === null) return null;

	const ms = Date.parse(job.finishedAt) - Date.parse(job.startedAt);
	return Number.isFinite(ms) && ms >= 0 ? ms : null;
}
