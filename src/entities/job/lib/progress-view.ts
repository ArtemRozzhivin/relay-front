import { formatCount, nounFor } from '@/shared/lib';

import { JOB_PROGRESS_COPY, ROWS_READ_NOUN } from '../config/job-labels';
import type { Job } from '../model/job';
import { isJobFinal, type JobStatus } from '../model/job-status';
import type { JobType } from '../model/job-type';

export type ProgressView =
	| { kind: 'none' }
	| {
			kind: 'determinate';
			processed: number;
			total: number;
			value: number;
			label: string;
			message: string | null;
	  }
	| {
			kind: 'indeterminate' | 'count';
			processed: number;
			label: string;
			message: string | null;
	  };

const REPORTS_PROGRESS: ReadonlySet<JobType> = new Set([
	'import.csv',
	'ai.enrich',
	'image.process',
	'MOCK',
]);

export function reportsProgress(type: JobType): boolean {
	return REPORTS_PROGRESS.has(type);
}

const STOPPED_STATUSES: ReadonlySet<JobStatus> = new Set([
	'CANCELLED',
	'DEAD_LETTERED',
]);

export function progressView(
	job: Pick<Job, 'type' | 'status' | 'progress'>,
): ProgressView {
	const { progress } = job;
	if (progress === null) return { kind: 'none' };

	const labelled = (amount: string): string =>
		STOPPED_STATUSES.has(job.status)
			? JOB_PROGRESS_COPY.stoppedAt(amount)
			: amount;
	const message = progress.message ?? null;
	const { processed, total } = progress;

	if (total !== undefined) {
		const value =
			total > 0
				? Math.floor(Math.min(100, Math.max(0, (processed / total) * 100)))
				: 0;

		return {
			kind: 'determinate',
			processed,
			total,
			value,
			label: labelled(`${formatCount(processed)} of ${formatCount(total)}`),
			message,
		};
	}

	const unit =
		job.type === 'import.csv'
			? nounFor(processed, ROWS_READ_NOUN)
			: JOB_PROGRESS_COPY.processed;

	return {
		kind: isJobFinal(job.status) ? 'count' : 'indeterminate',
		processed,
		label: labelled(`${formatCount(processed)} ${unit}`),
		message,
	};
}
