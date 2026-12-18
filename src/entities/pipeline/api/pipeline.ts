import {
	QueryStatus,
	type TypedQueryOnQueryStarted,
} from '@reduxjs/toolkit/query';

import {
	api,
	type baseQuery,
	getRelayError,
	LIST_TAG_ID,
	type RealtimeCounts,
	realtimeCounts,
	realtimeMovedSince,
} from '@/shared/api';
import { API_ERROR_CODES, API_ROUTES, HTTP_METHODS } from '@/shared/config';
import { compactParams } from '@/shared/lib';
import type { Page } from '@/shared/types';

import { isPipelineUnfinished } from '../lib/is-pipeline-unfinished';
import type { GetPipelineResponse } from '../model/get-pipeline';
import type {
	GetPipelinesArgs,
	GetPipelinesResponse,
} from '../model/get-pipelines';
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

const JOB_LIST_TAG = { type: 'Job', id: LIST_TAG_ID } as const;

const PIPELINE_LIST_TAG = { type: 'Pipeline', id: LIST_TAG_ID } as const;

// A reread can be overtaken too: RTK counts an initiate it skips as a finished request, so a
// delayed invalidation can run, and its refetch be skipped, while one is out. 3 bounds the reads.
const MAX_REREADS = 3;

type Landed = {
	pipeline: Pipeline;
	sentAt: RealtimeCounts;
	// Out as the copy was written: the upsert keeps its requestId, so its answer would replace it.
	readOut: boolean;
};

// Events name no pipeline, so the ones that land while a read is out refresh no copy of it.
async function rereadWhileOvertaken(
	{ dispatch, getState }: CacheAccess,
	id: string,
	{ pipeline, sentAt, readOut }: Landed,
): Promise<void> {
	let latest = pipeline;
	let since = sentAt;
	// A forced read's new requestId makes RTK drop that older read's answer.
	let supersede = readOut;
	for (let rereads = 0; rereads < MAX_REREADS; rereads += 1) {
		const overtaken = isPipelineUnfinished(latest) && realtimeMovedSince(since);
		if (!overtaken && !supersede) return;
		supersede = false;
		const { status } = pipelineApi.endpoints.getPipeline.select(id)(getState());
		// A read out now began after the copy landed, and RTK miscounts an initiate it skips.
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
				const cached =
					pipelineApi.endpoints.getPipeline.select(id)(getState()).data;
				// Job events refresh an unfinished copy but leave a final one alone.
				if (cached !== undefined && isPipelineUnfinished(cached)) return;

				const sentAt = realtimeCounts();
				try {
					const { data } = await queryFulfilled;
					await rereadWhileOvertaken(lifecycle, id, {
						pipeline: data,
						sentAt,
						readOut: false,
					});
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
			// Start is offered only while this tab's lists show no running pipeline: their refetch finds the one refused for.
			invalidatesTags: (result, error) =>
				result !== undefined ||
				getRelayError(error).code === API_ERROR_CODES.TOO_MANY_RUNNING_PIPELINES
					? [JOB_LIST_TAG, PIPELINE_LIST_TAG]
					: [],
			async onQueryStarted(_args, lifecycle) {
				const { dispatch, getState, queryFulfilled } = lifecycle;
				const sentAt = realtimeCounts();
				try {
					const {
						data: { replayed: _replayed, ...pipeline },
					} = await queryFulfilled;
					const { status } = pipelineApi.endpoints.getPipeline.select(
						pipeline.id,
					)(getState());
					await dispatch(
						pipelineApi.util.upsertQueryData(
							'getPipeline',
							pipeline.id,
							pipeline,
						),
					);
					await rereadWhileOvertaken(lifecycle, pipeline.id, {
						pipeline,
						sentAt,
						readOut: status === QueryStatus.pending,
					});
				} catch {
					// The caller gets the failure from the mutation's own result.
				}
			},
		}),
		getPipelines: build.infiniteQuery<
			Page<Pipeline>,
			GetPipelinesArgs,
			string | null
		>({
			infiniteQueryOptions: {
				initialPageParam: null,
				getNextPageParam: (lastPage) => lastPage.nextCursor,
			},
			query: ({ queryArg, pageParam }) => ({
				url: API_ROUTES.PIPELINES.LIST,
				method: HTTP_METHODS.GET,
				// compactParams drops the first page's null cursor, which fetchBaseQuery would send as `cursor=null`.
				params: compactParams({ ...queryArg, cursor: pageParam }),
			}),
			transformResponse: (response: GetPipelinesResponse) => response.data,
			providesTags: [PIPELINE_LIST_TAG],
		}),
		// plop:endpoint
	}),
});

export const { useGetPipelineQuery } = pipelineApi;
export const { useStartPipelineMutation } = pipelineApi;
export const { useGetPipelinesInfiniteQuery } = pipelineApi;
// plop:hook
