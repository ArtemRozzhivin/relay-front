'use client';

import { useEffect } from 'react';

import { useJobs } from '@/entities/job';
import type { Pipeline } from '@/entities/pipeline';

import type { RelayError } from '@/shared/types';

import { AI_COST_MAX_PAGES, AI_COST_PAGE_LIMIT } from '../config';
import { scanAiCost } from '../lib';

interface UsePipelineAiCostReturn {
	costUsd: number | null;
	complete: boolean;
	isScanning: boolean;
	error: RelayError | null;
}

// TODO(M2): ask GET /jobs for the pipelineId once relay-api can filter by it, and drop the scan.
export function usePipelineAiCost(
	pipeline: Pick<Pipeline, 'id' | 'createdAt'>,
): UsePipelineAiCostReturn {
	const { jobs, hasMore, loadMore, isLoading, isLoadingMore, error } = useJobs(
		{ type: 'ai.enrich' },
		{ limit: AI_COST_PAGE_LIMIT },
	);
	// A first page that failed leaves no rows and no next page, which would read as "nothing to add".
	const hasData = !isLoading && (error === null || jobs.length > 0);
	const scan = hasData
		? scanAiCost({
				jobs,
				pipeline,
				hasMore,
				pageLimit: AI_COST_PAGE_LIMIT,
				maxPages: AI_COST_MAX_PAGES,
			})
		: null;
	const canLoadMore = scan !== null && scan.needsMore && error === null;

	useEffect(() => {
		if (canLoadMore && !isLoadingMore) loadMore();
	}, [canLoadMore, isLoadingMore, loadMore]);

	return {
		costUsd: scan?.costUsd ?? null,
		complete: scan?.complete ?? false,
		isScanning: isLoading || canLoadMore,
		error: scan?.complete ? null : error,
	};
}
