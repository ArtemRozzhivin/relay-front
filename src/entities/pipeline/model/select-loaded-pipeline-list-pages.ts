import { pipelineApi } from '../api/pipeline';

type PipelineCacheState = Parameters<
	typeof pipelineApi.util.selectCachedArgsForQuery
>[0];

export function selectLoadedPipelineListPages(
	state: PipelineCacheState,
): number {
	return pipelineApi.util
		.selectCachedArgsForQuery(state, 'getPipelines')
		.reduce(
			(pages, args) =>
				pages +
				(pipelineApi.endpoints.getPipelines.select(args)(state).data?.pages
					.length ?? 0),
			0,
		);
}
