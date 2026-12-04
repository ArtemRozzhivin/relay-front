import type { JobType } from '@/entities/job/@x/pipeline';

import type { PipelineJobCounts } from '../model/pipeline';

/** A stage's batches, counted by status. Progress is per batch, not per product. */
export type BatchStageCounts = {
	/**
	 * Whether `pipeline.jobs` has the type's key at all. Absent: before the
	 * import fans out, or, once the import succeeded, a stage with nothing to do.
	 */
	present: boolean;
	/** Every batch: the sum of the counts. */
	total: number;
	/** `SUCCEEDED + DEAD_LETTERED + CANCELLED`. */
	done: number;
	/** `DEAD_LETTERED + CANCELLED`. */
	failed: number;
	/** `RUNNING`. */
	running: number;
	/** `QUEUED`: not started yet, or handed back to the queue for another try. */
	waiting: number;
};

/**
 * Counts one stage of a pipeline from `pipeline.jobs` (PIPE-04;
 * `docs/relay/domain.md:250-254`): total = the sum, done = SUCCEEDED +
 * DEAD_LETTERED + CANCELLED, failed = DEAD_LETTERED + CANCELLED, running =
 * RUNNING. A missing key, or a missing status under it, counts as 0.
 *
 * @param jobs - The pipeline's `jobs` counts.
 * @param type - The stage's job type: `ai.enrich` or `image.process` (or
 *   `pipeline.finalize`, to see whether the summary step dead-lettered).
 * @returns The counts; all 0 with `present: false` when the key is absent.
 */
export function countBatchStage(
	jobs: PipelineJobCounts,
	type: JobType,
): BatchStageCounts {
	const byStatus = jobs[type];
	const n = (value: number | undefined) => value ?? 0;

	const succeeded = n(byStatus?.SUCCEEDED);
	const failed = n(byStatus?.DEAD_LETTERED) + n(byStatus?.CANCELLED);
	const running = n(byStatus?.RUNNING);
	const waiting = n(byStatus?.QUEUED);

	return {
		present: byStatus !== undefined,
		total: succeeded + failed + running + waiting,
		done: succeeded + failed,
		failed,
		running,
		waiting,
	};
}
