import { formatCount } from '@/shared/lib';

import type { Job } from '../model/job';
import { isJobFinal } from '../model/job-status';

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

export function progressView(
	job: Pick<Job, 'type' | 'status' | 'progress'>,
): ProgressView {
	const { progress } = job;
	if (progress === null) return { kind: 'none' };

	const stopped = job.status === 'CANCELLED' ? 'Stopped at ' : '';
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
			label: `${stopped}${formatCount(processed)} of ${formatCount(total)}`,
			message,
		};
	}

	const rows = processed === 1 ? 'row read' : 'rows read';
	const unit = job.type === 'import.csv' ? rows : 'processed';

	return {
		kind: isJobFinal(job.status) ? 'count' : 'indeterminate',
		processed,
		label: `${stopped}${formatCount(processed)} ${unit}`,
		message,
	};
}
