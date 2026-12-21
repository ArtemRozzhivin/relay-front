import {
	isJobFinal,
	type Job,
	jobErrorKind,
	progressView,
	reportsProgress,
	resultSummary,
} from '@/entities/job';

export type ProgressPlacement = 'section' | 'fact' | null;

// The section mounts before the first report, so the report fills it instead of pushing Input down.
export function progressPlacement(job: Job): ProgressPlacement {
	const hasReport = progressView(job).kind !== 'none';

	if (!isJobFinal(job.status)) {
		const isRetrying = jobErrorKind(job) === 'retrying';
		return hasReport || isRetrying || reportsProgress(job.type)
			? 'section'
			: null;
	}

	if (!hasReport) return null;
	// A Done job's Result counts what it got through, when it counts anything at all.
	const resultCounts =
		resultSummary(job)?.facts.some(({ kind }) => kind === 'count') ?? false;
	return job.status === 'SUCCEEDED' && resultCounts ? null : 'fact';
}
