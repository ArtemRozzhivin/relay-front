import type { ThunkAction, UnknownAction } from '@reduxjs/toolkit';

import type { JobUpdatedEvent } from '@/entities/job/@x/pipeline';

import type { InvalidationTag } from '@/shared/api';

import { pipelineApi } from '../api/pipeline';
import { isPipelineUnfinished } from '../lib/is-pipeline-unfinished';

type PipelineCacheState = Parameters<
	typeof pipelineApi.util.selectCachedArgsForQuery
>[0];

export type RefreshUnfinishedPipelinesThunk = ThunkAction<
	InvalidationTag[],
	PipelineCacheState,
	unknown,
	UnknownAction
>;

// Every event refreshes each unfinished one in the cache, as an API without pipelineId names none.
export const refreshUnfinishedPipelines =
	(_event: JobUpdatedEvent): RefreshUnfinishedPipelinesThunk =>
	(_dispatch, getState) => {
		const state = getState();

		return pipelineApi.util
			.selectCachedArgsForQuery(state, 'getPipeline')
			.flatMap((id): InvalidationTag[] => {
				const { data } = pipelineApi.endpoints.getPipeline.select(id)(state);

				return data !== undefined && isPipelineUnfinished(data)
					? [{ type: 'Pipeline', id }]
					: [];
			});
	};
