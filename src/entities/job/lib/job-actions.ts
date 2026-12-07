import type { Job } from '../model/job';

export function canCancel(
	job: Pick<Job, 'type' | 'status' | 'cancelRequested' | 'effectCommitted'>,
): boolean {
	return (
		(job.status === 'QUEUED' || job.status === 'RUNNING') &&
		!job.cancelRequested &&
		!job.effectCommitted &&
		job.type !== 'pipeline.finalize'
	);
}

export function canRetry(job: Pick<Job, 'status'>): boolean {
	return job.status === 'DEAD_LETTERED';
}

export function canStartOver(job: Pick<Job, 'type' | 'status'>): boolean {
	return canRetry(job) && job.type === 'import.csv';
}

export function canDownloadErrorReport(job: Job): boolean {
	return (
		job.type === 'import.csv' &&
		job.status === 'SUCCEEDED' &&
		job.result !== null &&
		job.result.invalid > 0
	);
}
