import { api } from '@/shared/api';
import { API_ROUTES, HTTP_METHODS } from '@/shared/config';

import type { GetPipelineResponse } from '../model/get-pipeline';
import { countedJobEvents } from '../model/job-event-count';
import type { Pipeline } from '../model/pipeline';
import type {
	StartedPipeline,
	StartPipelineArgs,
	StartPipelineResponse,
} from '../model/start-pipeline';

export const pipelineApi = api.injectEndpoints({
	endpoints: (build) => ({
		getPipeline: build.query<Pipeline, string>({
			query: (id) => ({
				url: API_ROUTES.PIPELINES.BY_ID(id),
				method: HTTP_METHODS.GET,
			}),
			transformResponse: (response: GetPipelineResponse) => response.data,
			providesTags: (_result, _error, id) => [{ type: 'Pipeline', id }],
		}),
		startPipeline: build.mutation<StartedPipeline, StartPipelineArgs>({
			query: ({ idempotencyKey, ...body }) => ({
				url: API_ROUTES.PIPELINES.CREATE,
				method: HTTP_METHODS.POST,
				headers: { 'Idempotency-Key': idempotencyKey },
				body,
			}),
			transformResponse: (response: StartPipelineResponse) => response.data,
			invalidatesTags: [{ type: 'Job', id: 'LIST' }],
			async onQueryStarted(_args, { dispatch, queryFulfilled }) {
				const eventsBefore = countedJobEvents();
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
					// Events name no pipeline, so one that beat the answer found nothing to refresh.
					if (countedJobEvents() !== eventsBefore) {
						dispatch(
							pipelineApi.endpoints.getPipeline.initiate(pipeline.id, {
								subscribe: false,
								forceRefetch: true,
							}),
						);
					}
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
