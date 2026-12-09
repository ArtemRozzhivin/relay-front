import type { ThunkAction, UnknownAction } from '@reduxjs/toolkit';

import type { JobStatus, JobUpdatedEvent } from '@/entities/job/@x/pipeline';

import type { InvalidationTag } from '@/shared/api';

import { pipelineApi } from '../api/pipeline';
import { countJobEvent } from './job-event-count';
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

// The event names no pipeline, so every event refreshes each cached one unfinished or loading.
export const refreshUnfinishedPipelines =
	(_event: JobUpdatedEvent): RefreshUnfinishedPipelinesThunk =>
	(_dispatch, getState) => {
		countJobEvent();
		const state = getState();

		return pipelineApi.util
			.selectCachedArgsForQuery(state, 'getPipeline')
			.flatMap((id): InvalidationTag[] => {
				const { data, isLoading } =
					pipelineApi.endpoints.getPipeline.select(id)(state);
				// A first read still on its way may predate this event, and the event may be the last.
				const due = data === undefined ? isLoading : isUnfinished(data);

				return due ? [{ type: 'Pipeline', id }] : [];
			});
	};
