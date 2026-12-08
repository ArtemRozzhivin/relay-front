import type { Job } from '@/entities/job';
import type { Pipeline } from '@/entities/pipeline';

type PageLimits = {
	pageLimit: number;
	maxPages: number;
};

// Every page but the last is full: the API reads limit + 1 rows to know a next page exists.
export function loadedPageCount(itemCount: number, pageLimit: number): number {
	return Math.max(1, Math.ceil(itemCount / pageLimit));
}

export type FailedBatchScan = {
	batches: Job[];
	needsMore: boolean;
};

export function scanFailedBatches({
	jobs,
	pipelineId,
	expected,
	hasMore,
	pageLimit,
	maxPages,
}: PageLimits & {
	jobs: readonly Job[];
	pipelineId: string;
	expected: number;
	hasMore: boolean;
}): FailedBatchScan {
	const batches = jobs.filter((job) => job.pipelineId === pipelineId);

	return {
		batches,
		needsMore:
			batches.length < expected &&
			hasMore &&
			loadedPageCount(jobs.length, pageLimit) < maxPages,
	};
}

export type AiCostScan = {
	costUsd: number | null;
	complete: boolean;
	needsMore: boolean;
};

export function scanAiCost({
	jobs,
	pipeline,
	hasMore,
	pageLimit,
	maxPages,
}: PageLimits & {
	jobs: readonly Job[];
	pipeline: Pick<Pipeline, 'id' | 'createdAt'>;
	hasMore: boolean;
}): AiCostScan {
	const startedAt = Date.parse(pipeline.createdAt);
	// Newest first: once a job older than the pipeline shows, every one of its batches is loaded.
	const reachedStart = jobs.some(
		(job) => Date.parse(job.createdAt) < startedAt,
	);

	if (!reachedStart && hasMore) {
		return {
			costUsd: null,
			complete: false,
			needsMore: loadedPageCount(jobs.length, pageLimit) < maxPages,
		};
	}

	const costUsd = jobs.reduce(
		(sum, job) =>
			job.pipelineId === pipeline.id
				? sum + job.modelUsage.estimatedCostUsd
				: sum,
		0,
	);

	return { costUsd, complete: true, needsMore: false };
}
