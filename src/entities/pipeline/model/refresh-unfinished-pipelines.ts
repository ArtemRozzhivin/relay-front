import type { ThunkAction, UnknownAction } from '@reduxjs/toolkit';

import type { JobStatus, JobUpdatedEvent } from '@/entities/job/@x/pipeline';

import type { InvalidationTag } from '@/shared/api';

import { pipelineApi } from '../api/pipeline';
import type { Pipeline } from './pipeline';

type PipelineCacheState = Parameters<
	typeof pipelineApi.util.selectCachedArgsForQuery
>[0];

export type RefreshUnfinishedPipelinesThunk = ThunkAction<
	InvalidationTag[],
	PipelineCacheState,
	unknown,
	UnknownAction
>;

const UNFINISHED_JOB_STATUSES: readonly JobStatus[] = ['QUEUED', 'RUNNING'];

// A batch retried after its pipeline went final moves the counts, never the status.
function isUnfinished({ status, jobs }: Pipeline): boolean {
	return (
		status === 'RUNNING' ||
		Object.values(jobs).some((byStatus) =>
			UNFINISHED_JOB_STATUSES.some(
				(jobStatus) => (byStatus?.[jobStatus] ?? 0) > 0,
			),
		)
	);
}

// The event names no pipeline, so every event refreshes each unfinished one in the cache.
export const refreshUnfinishedPipelines =
	(_event: JobUpdatedEvent): RefreshUnfinishedPipelinesThunk =>
	(_dispatch, getState) => {
		const state = getState();

		return pipelineApi.util
			.selectCachedArgsForQuery(state, 'getPipeline')
			.flatMap((id): InvalidationTag[] => {
				const { data } = pipelineApi.endpoints.getPipeline.select(id)(state);

				return data !== undefined && isUnfinished(data)
					? [{ type: 'Pipeline', id }]
					: [];
			});
	};
