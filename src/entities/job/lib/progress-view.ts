import type { Job } from '../model/job';
import { formatCount } from './format-count';
import { isJobFinal } from './job-status-view';

/**
 * How to draw a job's progress (X-PROG-01):
 * - `none`: no report yet (`progress: null`): no bar. An `ai.enrich` stays here
 *   until the model answers, then jumps;
 * - `determinate`: `total` is known: a bar of `processed / total`;
 * - `indeterminate`: no `total` (an `import.csv` reads its file as a stream)
 *   and the job isn't final: a moving bar and "{processed} rows read";
 * - `count`: no `total` and the job is final: the count alone, since a moving
 *   bar would claim work still going.
 */
export type ProgressView =
	| { kind: 'none' }
	| {
			kind: 'determinate';
			processed: number;
			total: number;
			/** 0–100, rounded down so it reads 100 only once `processed` reaches `total`. */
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

/**
 * A job's progress, for a bar and its caption (`docs/relay/domain.md:167-178`).
 * Determinate whenever `total` is present. A `CANCELLED` job keeps its last
 * progress, captioned "Stopped at …" (JOB-16).
 *
 * @param job - The job's `type`, `status` and `progress`.
 * @returns The view; `{ kind: 'none' }` before the first report.
 */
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

	// Only an import reports without a total today; its unit is a row read,
	// bad rows included, moving once per saved batch of 500.
	const unit = job.type === 'import.csv' ? 'rows read' : 'processed';

	return {
		kind: isJobFinal(job.status) ? 'count' : 'indeterminate',
		processed,
		label: `${stopped}${formatCount(processed)} ${unit}`,
		message,
	};
}
