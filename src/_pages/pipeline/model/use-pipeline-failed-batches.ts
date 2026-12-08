'use client';

import { useEffect } from 'react';

import { type Job, useDeadLetters } from '@/entities/job';
import type { Pipeline } from '@/entities/pipeline';

import type { RelayError } from '@/shared/types';

import {
	FAILED_BATCH_MAX_PAGES,
	FAILED_BATCH_PAGE_LIMIT,
	type FailedBatchType,
} from '../config';
import { scanFailedBatches } from '../lib';

interface UsePipelineFailedBatchesReturn {
	batches: Job[];
	expected: number;
	isLoading: boolean;
	isScanning: boolean;
	error: RelayError | null;
	refetch: () => void;
}

// TODO(M2): ask GET /jobs/dead-letters for the pipelineId once relay-api can filter by it, and drop the scan.
export function usePipelineFailedBatches(
	pipeline: Pick<Pipeline, 'id' | 'createdAt' | 'jobs'>,
	type: FailedBatchType,
): UsePipelineFailedBatchesReturn {
	// Not countBatchStage's failed: that adds CANCELLED batches, which no dead-letter list holds.
	const expected = pipeline.jobs[type]?.DEAD_LETTERED ?? 0;
	const { jobs, hasMore, loadMore, isLoading, isFetching, error, refetch } =
		useDeadLetters(
			{ type, deadLetteredFrom: pipeline.createdAt },
			{ limit: FAILED_BATCH_PAGE_LIMIT },
		);
	const { batches, needsMore } = scanFailedBatches({
		jobs,
		pipelineId: pipeline.id,
		expected,
		hasMore,
		pageLimit: FAILED_BATCH_PAGE_LIMIT,
		maxPages: FAILED_BATCH_MAX_PAGES,
	});
	const canLoadMore = needsMore && error === null;

	useEffect(() => {
		if (canLoadMore && !isFetching) loadMore();
	}, [canLoadMore, isFetching, loadMore]);

	return {
		batches,
		expected,
		isLoading,
		isScanning: canLoadMore,
		error,
		refetch,
	};
}
