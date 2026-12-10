'use client';

import { type JSX, useRef } from 'react';

import { PipelineStatusBadge, useGetPipeline } from '@/entities/pipeline';

import { rateLimitWait } from '@/shared/api';
import { API_ERROR_CODES, rateLimitMessage } from '@/shared/config';
import { useRetryAfterWait } from '@/shared/lib/hooks';
import type { RelayError } from '@/shared/types';
import { Button, CopyButton, Skeleton, Text } from '@/shared/ui';

import { IMPORT_HISTORY_COPY } from '../config';

type PipelineLookupErrorProps = {
	error: RelayError;
	onRetry: () => void;
};

function PipelineLookupError({
	error,
	onRetry,
}: PipelineLookupErrorProps): JSX.Element {
	const referenceRef = useRef<HTMLElement>(null);
	const retryAfterSeconds = rateLimitWait(error);
	const waitLeft = useRetryAfterWait(retryAfterSeconds, error.requestId);
	const isWaiting = waitLeft > 0;

	return (
		<span className="flex max-w-xs flex-col items-start gap-1 whitespace-normal">
			<Text as="span" size="xs" className="font-medium text-destructive-text">
				{IMPORT_HISTORY_COPY.pipelineError}
			</Text>
			<Text as="span" size="xs" variant="secondary">
				{retryAfterSeconds ? rateLimitMessage(waitLeft) : error.message}
			</Text>
			{error.requestId ? (
				<span className="flex items-center gap-1">
					<Text as="span" size="xs" variant="secondary">
						{IMPORT_HISTORY_COPY.reference}{' '}
						<code ref={referenceRef} className="font-mono break-all">
							{error.requestId}
						</code>
					</Text>
					<CopyButton
						value={error.requestId}
						targetRef={referenceRef}
						label={IMPORT_HISTORY_COPY.copyReference}
					/>
				</span>
			) : null}
			{error.code === API_ERROR_CODES.PIPELINE_NOT_FOUND ? null : (
				<Button
					type="button"
					variant="outline"
					size="xs"
					// aria-disabled, not disabled, so keyboard focus stays on it through the wait.
					aria-disabled={isWaiting}
					onClick={() => {
						if (!isWaiting) onRetry();
					}}
					className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
				>
					{IMPORT_HISTORY_COPY.retry}
				</Button>
			)}
		</span>
	);
}

type ImportPipelineStatusProps = {
	pipelineId: string;
};

export function ImportPipelineStatus({
	pipelineId,
}: ImportPipelineStatusProps): JSX.Element | null {
	// TODO(M1): replace with GET /pipelines when relay-api adds it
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

	if (error) return <PipelineLookupError error={error} onRetry={refetch} />;

	return pipeline ? <PipelineStatusBadge status={pipeline.status} /> : null;
}
