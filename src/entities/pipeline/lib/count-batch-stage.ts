import type { JobType } from '@/entities/job/@x/pipeline';

import type { PipelineJobCounts } from '../model/pipeline';

export type BatchStageCounts = {
	present: boolean;
	total: number;
	done: number;
	failed: number;
	running: number;
	waiting: number;
};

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

export function isUnfinished({ running, waiting }: BatchStageCounts): boolean {
	return running + waiting > 0;
}

// Not countBatchStage's failed: that adds CANCELLED jobs, which no dead-letter list holds.
export function deadLetteredCount(
	jobs: PipelineJobCounts,
	type: JobType,
): number {
	return jobs[type]?.DEAD_LETTERED ?? 0;
}
