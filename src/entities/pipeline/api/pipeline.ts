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

const JOB_LIST_TAG = { type: 'Job', id: LIST_TAG_ID } as const;

type Read = {
	pipeline: Pipeline;
	sentAt: RealtimeCounts;
};

type Landed = Read & {
	// Out as the copy was written: the upsert keeps its requestId, so its answer would replace it.
	readOut: boolean;
};

async function readAgain(
	{ dispatch, getState }: CacheAccess,
	id: string,
): Promise<Read | null> {
	const { status } = pipelineApi.endpoints.getPipeline.select(id)(getState());
	// A read out now began after the copy landed, and RTK miscounts an initiate it skips.
	if (status === QueryStatus.pending) return null;

	const sentAt = realtimeCounts();
	const reread = await dispatch(
		pipelineApi.endpoints.getPipeline.initiate(id, {
			subscribe: false,
			forceRefetch: true,
		}),
	);
	return reread.isSuccess ? { pipeline: reread.data, sentAt } : null;
}

// Events name no pipeline, so those that land while no unfinished copy is cached refresh nothing.
async function rereadWhileOvertaken(
	cache: CacheAccess,
	id: string,
	{ pipeline, sentAt, readOut }: Landed,
): Promise<void> {
	let landed: Read = { pipeline, sentAt };
	if (readOut) {
		// A forced read's new requestId makes RTK drop that older read's answer.
		const forced = await readAgain(cache, id);
		// An unfinished answer was cached while it was out, so events refreshed it.
		if (forced === null || isPipelineUnfinished(pipeline)) return;
		landed = forced;
	}
	// Once an unfinished copy is cached, events refresh it, so one read covers the ones it missed.
	if (
		isPipelineUnfinished(landed.pipeline) &&
		realtimeMovedSince(landed.sentAt)
	) {
		await readAgain(cache, id);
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
				// Job events refresh an unfinished copy, during this read too, but leave a final one alone.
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
					? [JOB_LIST_TAG]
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
		// plop:endpoint
	}),
});

export const { useGetPipelineQuery } = pipelineApi;
export const { useStartPipelineMutation } = pipelineApi;
// plop:hook
