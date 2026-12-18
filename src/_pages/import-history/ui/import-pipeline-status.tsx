'use client';

import type { JSX } from 'react';

import { PipelineStatusBadge, useGetPipeline } from '@/entities/pipeline';

import { rateLimitWait } from '@/shared/api';
import { API_ERROR_CODES } from '@/shared/config';
import { ErrorState, Skeleton, Text } from '@/shared/ui';

import { IMPORT_HISTORY_COPY } from '../config';

type ImportPipelineStatusProps = {
	pipelineId: string;
};

export function ImportPipelineStatus({
	pipelineId,
}: ImportPipelineStatusProps): JSX.Element | null {
	// TODO(M1): page through GET /pipelines instead of one GET per row; not yet, as its pages don't line up with the imports'.
	const { pipeline, isLoading, error, refetch } = useGetPipeline(pipelineId);
	const isNotFound = error?.code === API_ERROR_CODES.PIPELINE_NOT_FOUND;

	if (isLoading && !isNotFound) {
		return (
			<span className="inline-flex" aria-busy="true">
				<Skeleton className="h-5 w-24" />
				<Text as="span" className="sr-only">
					{IMPORT_HISTORY_COPY.loadingPipeline}
				</Text>
			</span>
		);
	}

	if (isNotFound) {
		return (
			<ErrorState
				size="compact"
				variant="not-found"
				title={IMPORT_HISTORY_COPY.pipelineError}
				message={error.message}
				requestId={error.requestId}
			/>
		);
	}

	if (error) {
		return (
			<ErrorState
				size="compact"
				title={IMPORT_HISTORY_COPY.pipelineError}
				message={error.message}
				requestId={error.requestId}
				retryAfterSeconds={rateLimitWait(error)}
				onRetry={refetch}
			/>
		);
	}

	return pipeline ? <PipelineStatusBadge status={pipeline.status} /> : null;
}
