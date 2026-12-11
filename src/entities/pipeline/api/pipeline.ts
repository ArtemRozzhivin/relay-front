import {
	QueryStatus,
	type TypedQueryOnQueryStarted,
} from '@reduxjs/toolkit/query';

import {
	api,
	type baseQuery,
	LIST_TAG_ID,
	type RealtimeCounts,
	realtimeCounts,
	realtimeMovedSince,
} from '@/shared/api';
import { API_ROUTES, HTTP_METHODS } from '@/shared/config';

import { isPipelineUnfinished } from '../lib/is-pipeline-unfinished';
import type { GetPipelineResponse } from '../model/get-pipeline';
import type { Pipeline } from '../model/pipeline';
import type {
	StartedPipeline,
	StartPipelineArgs,
	StartPipelineResponse,
} from '../model/start-pipeline';

type CacheAccess = Pick<
	Parameters<
		NonNullable<
			TypedQueryOnQueryStarted<Pipeline, string, typeof baseQuery, 'api'>
		>
	>[1],
	'dispatch' | 'getState'
>;

// Bounds the reads a busy account can cause; after them, events refresh the copy as usual.
const MAX_REREADS = 3;

// Events name no pipeline, so the ones that land while a read is out refresh no copy of it.
async function rereadWhileOvertaken(
	{ dispatch, getState }: CacheAccess,
	id: string,
	landed: Pipeline,
	sentAt: RealtimeCounts,
): Promise<void> {
	let latest = landed;
	let since = sentAt;
	for (let rereads = 0; rereads < MAX_REREADS; rereads += 1) {
		if (!isPipelineUnfinished(latest) || !realtimeMovedSince(since)) return;
		const { status } = pipelineApi.endpoints.getPipeline.select(id)(getState());
		// A read already out began after those events, and RTK miscounts an initiate it skips.
		if (status === QueryStatus.pending) return;

		since = realtimeCounts();
		const reread = await dispatch(
			pipelineApi.endpoints.getPipeline.initiate(id, {
				subscribe: false,
				forceRefetch: true,
			}),
		);
		if (!reread.isSuccess) return;
		latest = reread.data;
	}
}

export const pipelineApi = api.injectEndpoints({
	endpoints: (build) => ({
		getPipeline: build.query<Pipeline, string>({
			query: (id) => ({
				url: API_ROUTES.PIPELINES.BY_ID(id),
				method: HTTP_METHODS.GET,
			}),
			transformResponse: (response: GetPipelineResponse) => response.data,
			providesTags: (_result, _error, id) => [{ type: 'Pipeline', id }],
			async onQueryStarted(id, lifecycle) {
				const { getState, queryFulfilled } = lifecycle;
				// Once the entry holds a copy, every job event refreshes it while it is unfinished.
				if (pipelineApi.endpoints.getPipeline.select(id)(getState()).data)
					return;

				const sentAt = realtimeCounts();
				try {
					const { data } = await queryFulfilled;
					await rereadWhileOvertaken(lifecycle, id, data, sentAt);
				} catch {
					// A failed read stays failed: events never retry it.
				}
			},
		}),
		startPipeline: build.mutation<StartedPipeline, StartPipelineArgs>({
			query: ({ idempotencyKey, ...body }) => ({
				url: API_ROUTES.PIPELINES.CREATE,
				method: HTTP_METHODS.POST,
				headers: { 'Idempotency-Key': idempotencyKey },
				body,
			}),
			transformResponse: (response: StartPipelineResponse) => response.data,
			invalidatesTags: [{ type: 'Job', id: LIST_TAG_ID }],
			async onQueryStarted(_args, lifecycle) {
				const { dispatch, queryFulfilled } = lifecycle;
				const sentAt = realtimeCounts();
				try {
					const {
						data: { replayed: _replayed, ...pipeline },
					} = await queryFulfilled;
					await dispatch(
						pipelineApi.util.upsertQueryData(
							'getPipeline',
							pipeline.id,
							pipeline,
						),
					);
					await rereadWhileOvertaken(lifecycle, pipeline.id, pipeline, sentAt);
				} catch {
					// The caller gets the failure from the mutation's own result.
				}
			},
		}),
		// plop:endpoint
	}),
});

export const { useGetPipelineQuery } = pipelineApi;
export const { useStartPipelineMutation } = pipelineApi;
// plop:hook
